# 🌸 AR Flower Garden

Bloom real flowers in mid-air using your hands with AR hand tracking.

### 🌐 👉 [**Try Me Live!**](https://raghava00001.github.io/AR-Flower-Garden/)

**Point your index finger** to paint photo-realistic botanical flowers along your fingertip's path. **Open your hand** to gently disperse them with a dreamy floating animation.

## ✨ Features

- **Real-time hand tracking** — MediaPipe-powered 21-point hand landmark detection
- **Orientation-invariant gestures** — Works at any hand angle (vertical, horizontal, diagonal) using 3D world landmarks
- **30 photo-realistic flower sprites** — Dahlia, peony, rose, sunflower, orchid, cherry blossom, and more
- **Smooth finger trail** — Flowers bloom along your index finger path with spring animations
- **Gentle dispersion** — Open your palm to scatter flowers with a slow, dreamy floating effect
- **Photo & video capture** — Save your creations as PNG photos or WebM video recordings
- **GPU-accelerated** — WebGL delegate with automatic CPU fallback

## 🚀 Getting Started

### Run Locally

```bash
# Any static file server works. For example:
npx serve .

# Or with Python:
python -m http.server 8000
```

Then open `http://localhost:8000` in **Chrome** (required for MediaPipe WebGPU support).

### Deploy

This is a fully static site — deploy to any static hosting:

- **GitHub Pages** — Push to a repo, enable Pages in Settings
- **Netlify** — Drag the folder to [app.netlify.com/drop](https://app.netlify.com/drop)
- **Vercel** — `npx vercel --prod`

## 🏗️ Project Structure

```
├── index.html              # Entry point & landing page
├── css/
│   └── style.css           # Full design system (dark forest theme)
├── js/
│   ├── app.js              # Main orchestrator
│   ├── hand-tracker.js     # MediaPipe GestureRecognizer wrapper
│   ├── gesture-engine.js   # 3D orientation-invariant gesture classifier
│   ├── flower-renderer.js  # Flower sprite renderer with bloom animations
│   ├── ui.js               # HUD, instructions, status overlays
│   └── capture.js          # Photo/video export system
└── assets/
    └── flower-sprites/     # 30 photo-realistic flower PNG cutouts
```

## 🎯 How It Works

1. **Hand Tracking** — MediaPipe GestureRecognizer detects 21 hand landmarks in real-time
2. **3D Gesture Classification** — Uses `worldLandmarks` (3D coordinates with depth) to compute per-finger straightness ratios, making gesture detection work at any hand orientation
3. **Flower Rendering** — Flowers are placed along the smoothed index fingertip trail with path interpolation and spring-based bloom animations
4. **Dispersion** — Opening your palm triggers a physics-based scatter with gentle gravity, spin, and fade

## 📋 Requirements

- **Browser**: Chrome 90+ (WebGPU/WebGL required for MediaPipe)
- **Camera**: Any webcam
- **Connection**: Internet required on first load (MediaPipe model download)

## 📄 License

MIT
