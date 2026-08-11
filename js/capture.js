/* =========================================================
   capture.js — Photo & Video Export
   Composites the video feed + flower canvas into
   downloadable PNG photos or WebM video recordings.
   ========================================================= */

export class CaptureManager {
  constructor() {
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.isRecording = false;
    this.compositeCanvas = document.createElement('canvas');
    this.compositeCtx = this.compositeCanvas.getContext('2d');
  }

  /**
   * Capture a single photo by compositing video + flowers.
   * @param {HTMLVideoElement} video
   * @param {HTMLCanvasElement} flowerCanvas
   * @returns {string} download URL
   */
  capturePhoto(video, flowerCanvas) {
    const w = flowerCanvas.width;
    const h = flowerCanvas.height;

    this.compositeCanvas.width = w;
    this.compositeCanvas.height = h;

    const ctx = this.compositeCtx;

    // Draw mirrored video
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();

    // Draw flower overlay
    ctx.drawImage(flowerCanvas, 0, 0);

    // Download
    const dataUrl = this.compositeCanvas.toDataURL('image/png');
    this._download(dataUrl, `flower-garden-${Date.now()}.png`);
    return dataUrl;
  }

  /**
   * Start recording a video.
   * @param {HTMLVideoElement} video
   * @param {HTMLCanvasElement} flowerCanvas
   * @param {function} onStop — called when recording stops with blob URL
   */
  startRecording(video, flowerCanvas, onStop) {
    if (this.isRecording) return;

    const w = flowerCanvas.width;
    const h = flowerCanvas.height;

    this.compositeCanvas.width = w;
    this.compositeCanvas.height = h;

    // Composite stream: draw video + flowers onto composite canvas each frame
    const ctx = this.compositeCtx;
    let animFrameId;

    const drawFrame = () => {
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, w, h);
      ctx.restore();
      ctx.drawImage(flowerCanvas, 0, 0);
      animFrameId = requestAnimationFrame(drawFrame);
    };
    drawFrame();

    // Get stream from composite canvas
    const stream = this.compositeCanvas.captureStream(30);

    // Try to get audio from video (usually none for webcam-only)
    try {
      const audioTracks = video.srcObject?.getAudioTracks?.() || [];
      audioTracks.forEach(track => stream.addTrack(track));
    } catch (e) { /* No audio, that's fine */ }

    // Setup MediaRecorder
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

    this.recordedChunks = [];
    this.mediaRecorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 4000000
    });

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.recordedChunks.push(e.data);
    };

    this.mediaRecorder.onstop = () => {
      cancelAnimationFrame(animFrameId);
      const blob = new Blob(this.recordedChunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      this._download(url, `flower-garden-${Date.now()}.webm`);
      if (onStop) onStop(url);
    };

    this.mediaRecorder.start(100); // Collect data every 100ms
    this.isRecording = true;
  }

  /**
   * Stop the current recording.
   */
  stopRecording() {
    if (this.mediaRecorder && this.isRecording) {
      this.mediaRecorder.stop();
      this.isRecording = false;
    }
  }

  /**
   * Download helper.
   */
  _download(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}
