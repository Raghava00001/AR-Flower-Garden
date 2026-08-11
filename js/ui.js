/* =========================================================
   ui.js — UI Controller
   Manages landing page, HUD, mode selector, status
   indicators, and transitions.
   ========================================================= */

export class UI {
  constructor() {
    // Landing
    this.landing = document.getElementById('landing');
    this.startBtn = document.getElementById('start-btn');

    // Camera view
    this.cameraView = document.getElementById('camera-view');
    this.loadingOverlay = document.getElementById('loading-overlay');
    this.errorOverlay = document.getElementById('error-overlay');
    this.errorMessage = document.getElementById('error-message');
    this.errorRetry = document.getElementById('error-retry');

    // Mode selector
    this.modeButtons = document.querySelectorAll('.mode-btn');

    // Instructions
    this.instructionsText = document.getElementById('instructions-text');

    // Status
    this.statusDot = document.querySelector('.status-dot');
    this.flowerCounter = document.getElementById('counter-value');

    // Capture
    this.tabPhoto = document.getElementById('tab-photo');
    this.tabVideo = document.getElementById('tab-video');
    this.shutterBtn = document.getElementById('shutter-btn');
    this.flashOverlay = document.getElementById('flash-overlay');
    this.recordingIndicator = document.getElementById('recording-indicator');
    this.recTimer = document.getElementById('rec-timer');

    // Particle backdrop canvas
    this.backdropCanvas = document.getElementById('particle-backdrop');
    this.backdropCtx = this.backdropCanvas.getContext('2d');
    this.backdropParticles = [];

    // State
    this.captureMode = 'photo'; // 'photo' or 'video'
    this.isRecording = false;
    this.recordStartTime = 0;
    this.timerInterval = null;

    // Callbacks
    this.onStart = null;
    this.onCapture = null;
    this.onRetry = null;

    this._initBackdrop();
    this._bindEvents();
  }

  /**
   * Initialize the particle backdrop on the landing page.
   */
  _initBackdrop() {
    const resize = () => {
      this.backdropCanvas.width = window.innerWidth;
      this.backdropCanvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    // Create forest spores & fireflies
    const forestColors = ['#fde047', '#fb7185', '#34d399', '#a7f3d0', '#f472b6'];
    for (let i = 0; i < 70; i++) {
      this.backdropParticles.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        size: 0.8 + Math.random() * 2.5,
        speedX: (Math.random() - 0.5) * 0.35,
        speedY: -0.15 - Math.random() * 0.45,
        color: forestColors[Math.floor(Math.random() * forestColors.length)],
        opacity: 0.15 + Math.random() * 0.55,
        twinkleSpeed: 0.8 + Math.random() * 2,
        twinkleOffset: Math.random() * Math.PI * 2
      });
    }

    this._animateBackdrop();
  }

  _animateBackdrop() {
    const ctx = this.backdropCtx;
    const w = this.backdropCanvas.width;
    const h = this.backdropCanvas.height;

    const animate = (time) => {
      ctx.clearRect(0, 0, w, h);

      for (const p of this.backdropParticles) {
        p.x += p.speedX;
        p.y += p.speedY;

        // Wrap around
        if (p.y < -10) p.y = h + 10;
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;

        const twinkle = 0.5 + 0.5 * Math.sin(time * 0.0015 * p.twinkleSpeed + p.twinkleOffset);
        ctx.globalAlpha = p.opacity * twinkle;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.shadowBlur = 0;
      requestAnimationFrame(animate);
    };

    requestAnimationFrame(animate);
  }

  /**
   * Bind UI events.
   */
  _bindEvents() {
    // Start button with ripple
    this.startBtn.addEventListener('click', (e) => {
      const rect = this.startBtn.getBoundingClientRect();
      this.startBtn.style.setProperty('--ripple-x', `${((e.clientX - rect.left) / rect.width) * 100}%`);
      this.startBtn.style.setProperty('--ripple-y', `${((e.clientY - rect.top) / rect.height) * 100}%`);
      if (this.onStart) this.onStart();
    });

    // Capture tabs
    this.tabPhoto.addEventListener('click', () => this._setCaptureMode('photo'));
    this.tabVideo.addEventListener('click', () => this._setCaptureMode('video'));

    // Shutter button
    this.shutterBtn.addEventListener('click', () => {
      if (this.onCapture) this.onCapture(this.captureMode);
    });

    // Landmark toggle button
    this.toggleLandmarksBtn = document.getElementById('toggle-landmarks-btn');
    if (this.toggleLandmarksBtn) {
      this.toggleLandmarksBtn.addEventListener('click', () => {
        if (this.onToggleLandmarks) this.onToggleLandmarks();
      });
    }

    // Error retry
    this.errorRetry.addEventListener('click', () => {
      this.hideError();
      if (this.onRetry) this.onRetry();
    });
  }

  updateLandmarkToggle(active) {
    if (!this.toggleLandmarksBtn) return;
    this.toggleLandmarksBtn.classList.toggle('active', active);
    const label = this.toggleLandmarksBtn.querySelector('.btn-label');
    if (label) {
      label.textContent = active ? 'Landmarks ON' : 'Landmarks OFF';
    }
  }

  _setCaptureMode(mode) {
    this.captureMode = mode;
    this.tabPhoto.classList.toggle('active', mode === 'photo');
    this.tabVideo.classList.toggle('active', mode === 'video');

    // Update shutter button appearance for video mode
    if (mode === 'video' && this.isRecording) {
      this.shutterBtn.classList.add('recording');
    } else {
      this.shutterBtn.classList.remove('recording');
    }
  }

  // ---- Transitions ----

  showCameraView() {
    this.landing.classList.add('fade-out');
    setTimeout(() => {
      this.landing.classList.add('hidden');
      this.cameraView.classList.remove('hidden');
    }, 600);
  }

  hideLoading() {
    this.loadingOverlay.classList.add('fade-out');
    setTimeout(() => {
      this.loadingOverlay.classList.add('hidden');
    }, 500);
  }

  showError(message) {
    this.errorMessage.textContent = message;
    this.errorOverlay.classList.remove('hidden');
  }

  hideError() {
    this.errorOverlay.classList.add('hidden');
  }

  // ---- Status Updates ----

  updateHandStatus(detected, confidence) {
    if (!detected) {
      this.statusDot.className = 'status-dot';
    } else if (confidence > 0.7) {
      this.statusDot.className = 'status-dot detected';
    } else {
      this.statusDot.className = 'status-dot low-confidence';
    }
  }

  updateFlowerCount(count) {
    this.flowerCounter.textContent = count;
  }

  updateInstructions(text) {
    this.instructionsText.textContent = text;
  }

  // ---- Capture UI ----

  triggerFlash() {
    this.flashOverlay.classList.add('flash');
    setTimeout(() => this.flashOverlay.classList.remove('flash'), 150);
  }

  startRecordingUI() {
    this.isRecording = true;
    this.shutterBtn.classList.add('recording');
    this.recordingIndicator.classList.remove('hidden');
    this.recordStartTime = Date.now();

    this.timerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - this.recordStartTime) / 1000);
      const min = String(Math.floor(elapsed / 60)).padStart(2, '0');
      const sec = String(elapsed % 60).padStart(2, '0');
      this.recTimer.textContent = `${min}:${sec}`;
    }, 1000);
  }

  stopRecordingUI() {
    this.isRecording = false;
    this.shutterBtn.classList.remove('recording');
    this.recordingIndicator.classList.add('hidden');
    clearInterval(this.timerInterval);
    this.recTimer.textContent = '00:00';
  }
}
