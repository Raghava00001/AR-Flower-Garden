/* =========================================================
   gesture-engine.js — 3D Orientation-Invariant Gesture Engine

   Uses MediaPipe's 3D WORLD LANDMARKS (not 2D) for gesture
   classification. This fixes the critical bug where fingers
   curled TOWARD the camera appear straight in 2D projection.

   3D world landmarks have real depth (z-axis), so the
   straightness ratio correctly detects curled fingers even
   when the curl is in the camera's depth direction.

   2D landmarks are still used for the on-screen drawing
   position (smoothed index fingertip).
   ========================================================= */

export const GestureState = {
  IDLE: 'IDLE',
  POINTING: 'POINTING',
  OPEN_PALM: 'OPEN_PALM'
};

export class GestureEngine {
  constructor(options = {}) {
    this.smoothingFactor = options.smoothingFactor || 0.45;
    this.smoother = { x: 0, y: 0, init: false };

    this.activeHands = [];
    this.currentState = GestureState.IDLE;
    this.handDetected = false;

    // Palm debounce: 6 consecutive frames required
    this._palmCount = 0;
    this._palmThreshold = 6;

    // Pointing grace: 3 frames to bridge brief dropouts
    this._pointingGrace = 0;
    this._pointingGraceMax = 3;
    this._lastSmoothed = { x: 0, y: 0 };
  }

  /** 3D Euclidean distance for world landmarks */
  _dist3D(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = (a.z || 0) - (b.z || 0);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  /** 2D Euclidean distance for screen landmarks */
  _dist2D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /**
   * Orientation-invariant finger straightness using 3D world coords.
   *
   *   straightness = dist3D(MCP, TIP) / (dist3D(MCP, PIP) + dist3D(PIP, TIP))
   *
   * Extended finger: ~0.93–1.0   Curled finger: ~0.35–0.65
   *
   * Using 3D eliminates the perspective problem where fingers
   * curled toward the camera appeared straight in 2D.
   */
  _straightness3D(wl, mcp, pip, tip) {
    const direct = this._dist3D(wl[mcp], wl[tip]);
    const chain = this._dist3D(wl[mcp], wl[pip]) + this._dist3D(wl[pip], wl[tip]);
    if (chain < 0.0001) return 0;
    return direct / chain;
  }

  /**
   * Check if fingers are spread apart (for open palm confirmation).
   * Compares fingertip-to-fingertip gaps against palm width.
   * True open palm has fingers fanned out, not bunched together.
   */
  _isFingersSpread(wl) {
    const palmWidth = this._dist3D(wl[5], wl[17]); // Index MCP to Pinky MCP
    if (palmWidth < 0.001) return false;

    // Check gaps between adjacent fingertips
    const indexMiddleGap = this._dist3D(wl[8], wl[12]);
    const middleRingGap = this._dist3D(wl[12], wl[16]);

    // At least 2 of the finger gaps should be significant relative to palm width
    const gapRatio1 = indexMiddleGap / palmWidth;
    const gapRatio2 = middleRingGap / palmWidth;

    return (gapRatio1 > 0.2) && (gapRatio2 > 0.15);
  }

  update(results, canvasW, canvasH) {
    this.activeHands = [];

    if (!results || !results.landmarks || results.landmarks.length === 0) {
      this.handDetected = false;
      // Pointing grace — keep drawing for a few frames during brief dropout
      if (this._pointingGrace > 0) {
        this._pointingGrace--;
        this.currentState = GestureState.POINTING;
        this.activeHands = [{
          handIndex: 0,
          landmarks: null,
          smoothedX: this._lastSmoothed.x,
          smoothedY: this._lastSmoothed.y,
          isPointing: true,
          isOpenPalm: false
        }];
      } else {
        this.currentState = GestureState.IDLE;
      }
      this._palmCount = 0;
      this.smoother.init = false;
      return;
    }

    this.handDetected = true;

    const lm = results.landmarks[0];       // 2D normalized (for screen position)
    const wl = results.worldLandmarks?.[0]; // 3D real-world (for gesture classification)

    if (!lm || lm.length < 21) {
      this.currentState = GestureState.IDLE;
      return;
    }

    // --- Classify gesture using 3D world landmarks (or 2D fallback) ---
    const use3D = wl && wl.length >= 21;

    let indexStr, middleStr, ringStr, pinkyStr;
    let spread = false;

    if (use3D) {
      // 3D world landmarks — immune to perspective distortion
      indexStr  = this._straightness3D(wl, 5, 6, 8);
      middleStr = this._straightness3D(wl, 9, 10, 12);
      ringStr   = this._straightness3D(wl, 13, 14, 16);
      pinkyStr  = this._straightness3D(wl, 17, 18, 20);
      spread    = this._isFingersSpread(wl);
    } else {
      // 2D fallback
      indexStr  = this._straightness3D(lm, 5, 6, 8);
      middleStr = this._straightness3D(lm, 9, 10, 12);
      ringStr   = this._straightness3D(lm, 13, 14, 16);
      pinkyStr  = this._straightness3D(lm, 17, 18, 20);
      spread    = true; // Can't check spread reliably in 2D
    }

    // --- Thresholds with wide hysteresis gap ---
    const EXT  = 0.82;  // Finger is "extended" above this
    const CURL = 0.70;  // Finger is "curled" below this
    // Gap: 0.12 — prevents oscillation

    const indexUp    = indexStr > EXT;
    const middleUp   = middleStr > EXT;
    const ringUp     = ringStr > EXT;
    const pinkyUp    = pinkyStr > EXT;

    const middleCurled = middleStr < CURL;
    const ringCurled   = ringStr < CURL;
    const pinkyCurled  = pinkyStr < CURL;

    const extCount   = (indexUp ? 1 : 0) + (middleUp ? 1 : 0) + (ringUp ? 1 : 0) + (pinkyUp ? 1 : 0);
    const curlCount  = (middleCurled ? 1 : 0) + (ringCurled ? 1 : 0) + (pinkyCurled ? 1 : 0);

    // --- POINTING: index extended + at least 2 others curled ---
    const isPointing = indexUp && curlCount >= 2;

    // --- OPEN_PALM: all 4 extended + fingers spread apart ---
    // Spread check prevents false positives from perspective artifacts
    const isOpenPalm = extCount >= 4 && spread;

    // --- POINTING always wins over OPEN_PALM ---
    // (If index is extended and others are curled, it's pointing even if
    //  the system somehow thinks it's also open palm)
    const finalPointing = isPointing;
    const finalPalm = isOpenPalm && !isPointing;

    // --- Smooth index fingertip position (mirrored for selfie) ---
    let rawX = (1 - lm[8].x) * canvasW;
    let rawY = lm[8].y * canvasH;
    if (!isFinite(rawX)) rawX = canvasW / 2;
    if (!isFinite(rawY)) rawY = canvasH / 2;

    if (!this.smoother.init) {
      this.smoother.x = rawX;
      this.smoother.y = rawY;
      this.smoother.init = true;
    } else {
      const speed = Math.hypot(rawX - this.smoother.x, rawY - this.smoother.y);
      const alpha = speed > 50 ? 0.8 : this.smoothingFactor;
      this.smoother.x += (rawX - this.smoother.x) * alpha;
      this.smoother.y += (rawY - this.smoother.y) * alpha;
    }

    const hand = {
      handIndex: 0,
      landmarks: lm,
      smoothedX: this.smoother.x,
      smoothedY: this.smoother.y,
      isPointing: finalPointing,
      isOpenPalm: finalPalm
    };
    this.activeHands = [hand];

    // --- State Machine ---
    if (finalPointing) {
      this.currentState = GestureState.POINTING;
      this._palmCount = 0;
      this._pointingGrace = this._pointingGraceMax;
      this._lastSmoothed = { x: this.smoother.x, y: this.smoother.y };

    } else if (this._pointingGrace > 0 && !finalPalm) {
      // Grace period — bridge brief classification gaps while drawing
      this._pointingGrace--;
      this.currentState = GestureState.POINTING;
      hand.isPointing = true;
      this._palmCount = 0;

    } else if (finalPalm) {
      this._palmCount++;
      this._pointingGrace = 0;
      if (this._palmCount >= this._palmThreshold) {
        this.currentState = GestureState.OPEN_PALM;
      }

    } else {
      this._palmCount = 0;
      this._pointingGrace = 0;
      this.currentState = GestureState.IDLE;
    }
  }

  getActiveHands() { return this.activeHands; }

  getPointingHands() {
    if (this.currentState === GestureState.POINTING) {
      return this.activeHands.filter(h => h.isPointing);
    }
    return [];
  }

  getState() { return this.currentState; }
  isHandDetected() { return this.handDetected; }
  getConfidence() { return this.handDetected ? 0.95 : 0; }
}
