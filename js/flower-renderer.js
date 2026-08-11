/* =========================================================
   flower-renderer.js — Real Flower PNG & Procedural Fallback Engine
   
   Bulletproof rendering:
   1. Synchronously pre-generates 8 gorgeous procedural botanical flower
      canvases so flowers ALWAYS render instantly on frame 1.
   2. Asynchronously loads and chroma-keys 30 real flower PNG sprites with
      try...catch CORS protection.
   3. Path interpolation capped at 6 steps per frame to guarantee 60 FPS
      with zero main-thread freezing.
   4. Per-hand trail tracking prevents multi-hand coordinate poisoning.
   ========================================================= */

const FLOWER_SPRITE_FILES = [
  'blue_hydrangea.png',
  'blue_morning_glory.png',
  'bluebell.png',
  'cherry_blossom.png',
  'coral_zinnia.png',
  'cosmos.png',
  'dahlia.png',
  'daisy.png',
  'hibiscus.png',
  'lavender.png',
  'lily.png',
  'magnolia.png',
  'marigold.png',
  'orchid.png',
  'peony.png',
  'pink.png',
  'pink_camellia.png',
  'plumeria.png',
  'poppy.png',
  'purple_anemone.png',
  'purple_iris.png',
  'red.png',
  'sunflower.png',
  'tulip.png',
  'violet_pansy.png',
  'white.png',
  'white_gardenia.png',
  'yellow.png',
  'yellow_daffodil.png'
];

const SPRITE_BASE_PATH = 'assets/flower-sprites/';
const MAX_FLOWERS = 500;
const STEP_SPACING = 18;

export class FlowerRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.flowers = [];
    this.particles = [];
    
    // Per-hand trail tracking: { [handId]: { x, y } }
    this.lastPlace = {};
    this.totalPlanted = 0;

    // Loaded Canvases (starts with 8 procedural fallbacks so rendering never fails!)
    this.loadedCanvases = [];
    this._createProceduralFallbacks();
    this.spritesReady = true;

    // Load real flower PNGs in background
    this._loadRealFlowerSprites();
  }

  /**
   * Create 8 vibrant procedural flower canvases synchronously on frame 1
   * guarantees zero latency, zero rendering dropouts, zero CORS dependency!
   */
  _createProceduralFallbacks() {
    const configs = [
      { petal: '#fb7185', center: '#fde047', count: 6 },
      { petal: '#38bdf8', center: '#ffffff', count: 8 },
      { petal: '#fde047', center: '#78350f', count: 12 },
      { petal: '#a7f3d0', center: '#065f46', count: 5 },
      { petal: '#c084fc', center: '#fef08a', count: 7 },
      { petal: '#f472b6', center: '#facc15', count: 6 },
      { petal: '#fb923c', center: '#451a03', count: 10 },
      { petal: '#e879f9', center: '#ffffff', count: 8 }
    ];

    for (const cfg of configs) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      ctx.translate(64, 64);

      // Draw petals
      ctx.fillStyle = cfg.petal;
      for (let i = 0; i < cfg.count; i++) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * i) / cfg.count);
        ctx.beginPath();
        ctx.ellipse(0, -32, 14, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw center stamen
      ctx.fillStyle = cfg.center;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();

      this.loadedCanvases.push(c);
    }
  }

  /**
   * Preload and chroma-key remove black backgrounds from all flower sprites.
   * Swaps loadedCanvases to use exclusively real photo-realistic PNGs once loaded!
   */
  async _loadRealFlowerSprites() {
    const realCanvases = [];
    const loadPromises = FLOWER_SPRITE_FILES.map((fileName) => {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const cleanedCanvas = this._makeTransparent(img);
          if (cleanedCanvas) {
            realCanvases.push(cleanedCanvas);
          }
          resolve();
        };
        img.onerror = () => {
          resolve();
        };
        img.src = `${SPRITE_BASE_PATH}${fileName}`;
      });
    });

    await Promise.all(loadPromises);
    if (realCanvases.length > 0) {
      // Swap out procedural fallback vectors with 100% real photo PNG sprites!
      this.loadedCanvases = realCanvases;
      this.spritesReady = true;
      console.log(`[FlowerRenderer] Loaded total ${this.loadedCanvases.length} real photo-realistic flower PNG sprites!`);
    }
  }

  /**
   * Chroma-key utility with try...catch CORS protection.
   */
  _makeTransparent(img) {
    const w = img.naturalWidth || img.width || 256;
    const h = img.naturalHeight || img.height || 256;

    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    try {
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;

      for (let i = 0; i < data.length; i += 4) {
        const maxVal = Math.max(data[i], data[i + 1], data[i + 2]);
        if (maxVal < 35) {
          data[i + 3] = 0;
        } else if (maxVal < 60) {
          data[i + 3] = Math.floor(data[i + 3] * ((maxVal - 35) / 25));
        }
      }

      ctx.putImageData(imgData, 0, 0);
    } catch (err) {
      // Fallback if CORS or SecurityError occurs
      ctx.drawImage(img, 0, 0, w, h);
    }
    return c;
  }

  resize(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
  }

  /**
   * Reset trail tracking for a specific hand or all hands.
   */
  resetTrail(handId = null) {
    if (handId !== null && handId !== undefined) {
      delete this.lastPlace[handId];
    } else {
      this.lastPlace = {};
    }
  }

  getTotalPlanted() {
    return this.totalPlanted;
  }

  /**
   * Place real flower PNGs along path with linear interpolation.
   * Defensive input validation & step-capping to prevent NaN trail poisoning and browser freezing.
   */
  placeFlower(x, y, handId = 0) {
    if (this.loadedCanvases.length === 0) return false;

    // 1. Defensive input validation
    if (typeof x !== 'number' || typeof y !== 'number' || isNaN(x) || isNaN(y) || !isFinite(x) || !isFinite(y)) {
      return false;
    }

    const prev = this.lastPlace[handId];

    // 2. Validate prev position (auto-heal if poisoned or missing)
    if (!prev || typeof prev.x !== 'number' || typeof prev.y !== 'number' || isNaN(prev.x) || isNaN(prev.y) || !isFinite(prev.x) || !isFinite(prev.y)) {
      this._spawnSingleFlower(x, y);
      this.lastPlace[handId] = { x, y };
      return true;
    }

    const dx = x - prev.x;
    const dy = y - prev.y;
    const dist = Math.hypot(dx, dy);

    // 3. Handle large jumps (> 120px, e.g. re-detection across screen) without long bridge interpolation
    if (dist > 120) {
      this._spawnSingleFlower(x, y);
      this.lastPlace[handId] = { x, y };
      return true;
    }

    // 4. Minimum distance between flowers
    if (dist < STEP_SPACING) {
      return false;
    }

    // 5. Interpolate flowers along path, capped at max 6 steps to guarantee zero JS thread freezing
    const steps = Math.min(Math.floor(dist / STEP_SPACING), 6);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const ix = prev.x + dx * t;
      const iy = prev.y + dy * t;
      this._spawnSingleFlower(ix, iy);
    }

    this.lastPlace[handId] = { x, y };
    return true;
  }

  _spawnSingleFlower(x, y) {
    if (this.flowers.length >= MAX_FLOWERS) {
      this.flowers.shift();
    }

    const imgIndex = Math.floor(Math.random() * this.loadedCanvases.length);
    const size = 48 + Math.random() * 24; // 48px - 72px diameter

    this.flowers.push({
      x, y,
      imgIndex,
      size,
      rotation: Math.random() * Math.PI * 2,
      swayOffset: Math.random() * Math.PI * 2,
      swaySpeed: 0.3 + Math.random() * 0.5,
      swayAmount: 1.0 + Math.random() * 1.5,
      bloomProgress: 0,
      bloomSpeed: 0.05 + Math.random() * 0.03,
      opacity: 1,
      scattered: false,
      vx: 0, vy: 0,
      gravity: 0,
      spin: 0,
      fadeSpeed: 0
    });

    this.totalPlanted++;
  }

  /**
   * Gracefully float & collapse ALL flowers on screen when open hand is detected.
   * Slow, dreamy, elegant drifting motion.
   */
  collapseAll(cx, cy) {
    let collapsedCount = 0;
    for (let i = this.flowers.length - 1; i >= 0; i--) {
      const f = this.flowers[i];
      if (!f.scattered) {
        f.scattered = true;
        const angle = Math.random() * Math.PI * 2;
        const force = 1.5 + Math.random() * 2.5; // Soft gentle initial push
        f.vx = Math.cos(angle) * force;
        f.vy = Math.sin(angle) * force - 0.8; // Gentle upward breeze float
        f.gravity = 0.04 + Math.random() * 0.04; // Very slow gentle falling
        f.spin = (Math.random() - 0.5) * 0.06; // Elegant slow rotation
        f.fadeSpeed = 0.007 + Math.random() * 0.005; // Long dreamy ~2.5s fade duration
        collapsedCount++;
      }
    }
    this.resetTrail();
    return collapsedCount;
  }

  update(time) {
    // Update flowers
    for (let i = this.flowers.length - 1; i >= 0; i--) {
      const f = this.flowers[i];

      if (f.bloomProgress < 1) {
        f.bloomProgress = Math.min(1, f.bloomProgress + f.bloomSpeed);
      }

      if (f.scattered) {
        f.x += f.vx;
        f.y += f.vy;
        f.vy += f.gravity;
        f.vx *= 0.98;
        f.rotation += f.spin;
        f.opacity -= f.fadeSpeed;

        if (f.opacity <= 0) {
          this.flowers.splice(i, 1);
        }
      }
    }
  }

  /**
   * Render flower PNGs or fallbacks smoothly.
   */
  draw(time) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (this.loadedCanvases.length === 0) return;

    for (const f of this.flowers) {
      if (f.opacity <= 0) continue;

      const canvasSprite = this.loadedCanvases[f.imgIndex % this.loadedCanvases.length];
      if (!canvasSprite) continue;

      ctx.save();

      let fx = f.x;
      let fy = f.y;
      if (!f.scattered) {
        fx += Math.sin(time * 0.001 * f.swaySpeed + f.swayOffset) * f.swayAmount;
      }

      ctx.translate(fx, fy);
      ctx.rotate(f.rotation);

      // Bloom spring scaling animation
      const scale = f.bloomProgress * this._easeOutBack(f.bloomProgress);
      const drawSize = f.size * scale;
      const halfSize = drawSize / 2;

      ctx.globalAlpha = f.opacity;
      ctx.drawImage(canvasSprite, -halfSize, -halfSize, drawSize, drawSize);

      ctx.restore();
    }
  }

  _easeOutBack(x) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }
}
