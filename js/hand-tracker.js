/* =========================================================
   hand-tracker.js — MediaPipe GestureRecognizer Wrapper
   Uses the modern @mediapipe/tasks-vision API for
   hand landmark detection + built-in gesture classification.
   Supports GPU with automatic CPU fallback.
   ========================================================= */

const VISION_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';

export class HandTracker {
  constructor() {
    this.gestureRecognizer = null;
    this.isReady = false;
    this.lastResults = null;
    this.lastTimestamp = -1;
  }

  async init() {
    try {
      const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs');
      const { FilesetResolver, GestureRecognizer } = vision;

      const filesetResolver = await FilesetResolver.forVisionTasks(VISION_CDN);

      // Attempt GPU initialization first
      try {
        this.gestureRecognizer = await GestureRecognizer.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'GPU'
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.35,
          minHandPresenceConfidence: 0.35,
          minTrackingConfidence: 0.35
        });
        console.log('[HandTracker] Initialized with GPU delegate');
      } catch (gpuErr) {
        console.warn('[HandTracker] GPU delegate unavailable, falling back to CPU:', gpuErr);
        this.gestureRecognizer = await GestureRecognizer.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'CPU'
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.35,
          minHandPresenceConfidence: 0.35,
          minTrackingConfidence: 0.35
        });
        console.log('[HandTracker] Initialized with CPU delegate');
      }

      this.isReady = true;
      return true;
    } catch (err) {
      console.error('[HandTracker] Failed to initialize:', err);
      throw new Error(`Hand tracking model failed to load: ${err.message}`);
    }
  }

  recognizeForVideo(video, timestamp) {
    if (!this.isReady || !this.gestureRecognizer) return null;

    const ts = Math.round(timestamp);
    if (ts <= this.lastTimestamp) return this.lastResults;
    this.lastTimestamp = ts;

    try {
      const results = this.gestureRecognizer.recognizeForVideo(video, ts);
      this.lastResults = results;
      return results;
    } catch (err) {
      console.warn('[HandTracker] Frame processing warning:', err);
      return this.lastResults;
    }
  }

  getLastResults() {
    return this.lastResults;
  }

  ready() {
    return this.isReady;
  }

  close() {
    if (this.gestureRecognizer) {
      this.gestureRecognizer.close();
      this.gestureRecognizer = null;
    }
    this.isReady = false;
  }
}
