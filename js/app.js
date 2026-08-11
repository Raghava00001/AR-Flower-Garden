/* =========================================================
   app.js — Main Application Entry Point
   Orchestrates camera, hand tracking, gesture engine,
   flower renderer, UI, and capture systems.
   Multi-hand support: tracks BOTH hands simultaneously.
   ========================================================= */

import { Camera } from './camera.js?v=24';
import { HandTracker } from './hand-tracker.js?v=24';
import { GestureEngine, GestureState } from './gesture-engine.js?v=24';
import { FlowerRenderer } from './flower-renderer.js?v=24';
import { UI } from './ui.js?v=24';
import { CaptureManager } from './capture.js?v=24';

class FlowerGardenApp {
  constructor() {
    this.camera = new Camera();
    this.tracker = new HandTracker();
    this.gestureEngine = new GestureEngine({ smoothingFactor: 0.45 });
    this.flowerRenderer = null;
    this.ui = new UI();
    this.capture = new CaptureManager();

    // Canvas references
    this.videoCanvas = document.getElementById('video-canvas');
    this.videoCtx = this.videoCanvas.getContext('2d');
    this.flowerCanvas = document.getElementById('flower-canvas');
    this.landmarkCanvas = document.getElementById('landmark-canvas');
    this.landmarkCtx = this.landmarkCanvas.getContext('2d');

    // State
    this.isRunning = false;
    this.lastScatterTime = 0;
    this.scatterCooldown = 600;

    // Detection throttle
    this.detectionInterval = 33; // ~30fps detection
    this.lastDetectionTime = 0;

    // Bind callbacks
    this.ui.onStart = () => this._start();
    this.ui.onRetry = () => this._start();
    this.ui.onCapture = (mode) => this._handleCapture(mode);

    console.log('[App] AR Flower Garden initialized');
  }

  /**
   * Start the camera and hand tracker.
   */
  async _start() {
    try {
      this.ui.showCameraView();
      await this._sleep(600);

      // Initialize camera
      const dims = await this.camera.init();
      console.log(`[App] Camera ready: ${dims.width}x${dims.height}`);

      // Resize all canvases
      this._resizeCanvases();
      window.addEventListener('resize', () => this._resizeCanvases());

      // Initialize flower renderer
      this.flowerRenderer = new FlowerRenderer(this.flowerCanvas);
      this.flowerRenderer.resize(this.videoCanvas.width, this.videoCanvas.height);

      // Initialize hand tracker (loads model)
      await this.tracker.init();
      console.log('[App] Hand tracker ready');

      // Hide loading, start the loop
      this.ui.hideLoading();
      this.isRunning = true;
      this._loop();

    } catch (err) {
      console.error('[App] Startup failed:', err);
      this.ui.showError(err.message);
    }
  }

  _resizeCanvases() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    [this.videoCanvas, this.flowerCanvas, this.landmarkCanvas].forEach(c => {
      c.width = w;
      c.height = h;
    });
    if (this.flowerRenderer) {
      this.flowerRenderer.resize(w, h);
    }
  }

  /**
   * Main render loop.
   */
  _loop() {
    if (!this.isRunning) return;

    const now = performance.now();
    const video = this.camera.getVideoElement();

    // Draw video feed (mirrored)
    this._drawVideo(video);

    // Run detection
    if (now - this.lastDetectionTime > this.detectionInterval) {
      this.lastDetectionTime = now;
      if (video.readyState >= 2) {
        const results = this.tracker.recognizeForVideo(video, now);
        this.gestureEngine.update(results, this.videoCanvas.width, this.videoCanvas.height);
      }
    }

    // Process gestures (flower placement & collapse)
    this._processGestures(now);

    // Update and draw flowers
    this.flowerRenderer.update(now);
    this.flowerRenderer.draw(now);

    // Update UI
    this.ui.updateHandStatus(
      this.gestureEngine.isHandDetected(),
      this.gestureEngine.getConfidence()
    );
    this.ui.updateFlowerCount(this.flowerRenderer.getTotalPlanted());

    // ALWAYS draw landmarks
    this._drawLandmarks();

    requestAnimationFrame(() => this._loop());
  }

  _drawVideo(video) {
    const ctx = this.videoCtx;
    const w = this.videoCanvas.width;
    const h = this.videoCanvas.height;
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();
  }

  /**
   * Process gestures for single hand.
   */
  _processGestures(now) {
    const state = this.gestureEngine.getState();

    // 1. Collapse all flowers if any hand is full open palm
    if (state === GestureState.OPEN_PALM) {
      if (now - this.lastScatterTime > this.scatterCooldown) {
        this.flowerRenderer.collapseAll();
        this.lastScatterTime = now;
      }
      this.flowerRenderer.resetTrail();
      this.ui.updateInstructions('✋ Hand open · Flowers collapsed');
      return;
    }

    // 2. Place flowers from ALL pointing hands simultaneously
    const pointingHands = this.gestureEngine.getPointingHands();
    if (pointingHands.length > 0) {
      for (const hand of pointingHands) {
        this.flowerRenderer.placeFlower(hand.smoothedX, hand.smoothedY, hand.handIndex || 0);
      }
      this.ui.updateInstructions('☝ Drawing flowers');
    } else {
      this.flowerRenderer.resetTrail();
      this.ui.updateInstructions('☝ Point index finger to plant · ✋ Open hand to collapse');
    }
  }

  /**
   * Draw hand skeleton landmarks for ALL detected hands.
   * Clean flat white lines — no glow, no shadow.
   */
  _drawLandmarks() {
    const ctx = this.landmarkCtx;
    const w = this.landmarkCanvas.width;
    const h = this.landmarkCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const activeHands = this.gestureEngine.getActiveHands();
    if (!activeHands || activeHands.length === 0) return;

    const connections = [
      [0,1],[1,2],[2,3],[3,4],        // Thumb
      [0,5],[5,6],[6,7],[7,8],        // Index
      [5,9],[9,10],[10,11],[11,12],   // Middle
      [9,13],[13,14],[14,15],[15,16], // Ring
      [13,17],[17,18],[18,19],[19,20],// Pinky
      [0,17],[5,9],[9,13],[13,17]     // Palm base
    ];

    for (const hand of activeHands) {
      const landmarks = hand.landmarks;
      if (!landmarks || landmarks.length < 21) continue;

      const getXY = (idx) => ({
        x: (1 - landmarks[idx].x) * w,
        y: landmarks[idx].y * h
      });

      // 1. Plain white skeleton lines — no glow
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (const [a, b] of connections) {
        const pa = getXY(a);
        const pb = getXY(b);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      // 2. Small flat white dots at joints
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < landmarks.length; i++) {
        if (i === 8) continue;
        const { x, y } = getXY(i);
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Index tip — pink when pointing, white when not
      const tip = getXY(8);
      if (hand.isPointing) {
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _handleCapture(mode) {
    if (mode === 'photo') {
      this.ui.triggerFlash();
      this.capture.capturePhoto(
        this.camera.getVideoElement(),
        this.flowerCanvas
      );
    } else if (mode === 'video') {
      if (!this.capture.isRecording) {
        this.capture.startRecording(
          this.camera.getVideoElement(),
          this.flowerCanvas,
          () => this.ui.stopRecordingUI()
        );
        this.ui.startRecordingUI();
      } else {
        this.capture.stopRecording();
        this.ui.stopRecordingUI();
      }
    }
  }

  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Bootstrap
document.addEventListener('DOMContentLoaded', () => {
  window.app = new FlowerGardenApp();
});
