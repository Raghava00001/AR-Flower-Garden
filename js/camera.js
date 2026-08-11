/* =========================================================
   camera.js — Webcam Manager
   Handles camera initialization, stream management, and
   mirror/flip for selfie mode.
   ========================================================= */

export class Camera {
  constructor() {
    this.video = document.getElementById('webcam');
    this.stream = null;
    this.isRunning = false;
  }

  /**
   * Initialize the webcam with optimal constraints.
   * Prefers 720p, falls back gracefully.
   */
  async init() {
    const constraints = {
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: 'user',
        frameRate: { ideal: 30 }
      },
      audio: false
    };

    try {
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.video.srcObject = this.stream;

      return new Promise((resolve, reject) => {
        this.video.onloadedmetadata = () => {
          this.video.play().then(() => {
            this.isRunning = true;
            resolve({
              width: this.video.videoWidth,
              height: this.video.videoHeight
            });
          }).catch(reject);
        };
        this.video.onerror = reject;
      });
    } catch (err) {
      if (err.name === 'NotAllowedError') {
        throw new Error('Camera permission denied. Please allow camera access and try again.');
      } else if (err.name === 'NotFoundError') {
        throw new Error('No camera found. Please connect a webcam and try again.');
      } else {
        throw new Error(`Camera error: ${err.message}`);
      }
    }
  }

  /** Get the video element for MediaPipe processing. */
  getVideoElement() {
    return this.video;
  }

  /** Get the active MediaStream (for recording). */
  getStream() {
    return this.stream;
  }

  /** Get current video dimensions. */
  getDimensions() {
    return {
      width: this.video.videoWidth,
      height: this.video.videoHeight
    };
  }

  /** Stop the camera and release resources. */
  stop() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    this.isRunning = false;
  }
}
