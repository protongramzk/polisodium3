/* ==========================================
   OsbeeZG.js Virtual Console Framework
   (Dual-Canvas Vector UI Edition)
   ========================================== */
class OsbeeZG {
  constructor(options = {}) {
    this.options = {
      width: 288,
      height: 192,
      scale: 2,
      container: document.body,
      ...options
    };
    this.width = this.options.width;
    this.height = this.options.height;
    this.buttons = [
      "UP", "DOWN", "LEFT", "RIGHT",
      "A", "B", "X", "Y",
      "L", "R", "START", "SELECT"
    ];
    this.input = {};
    this.buttons.forEach(button => {
      this.input[button] = false;
    });
    this.listeners = {};
    this.renderer = null;

    // Menyimpan koordinat & hitbox tombol pada UI Canvas
    this.uiControls = [];
    this.activePointers = new Map();
    this.screenRect = { x: 0, y: 0, w: 0, h: 0 };

    this.createUI();
    this.bindInput();
  }

  /* ======================================
     UI (Dual-Canvas System)
     ====================================== */
  createUI() {
    const style = document.createElement("style");
    style.textContent = `
      * {
        box-sizing: border-box;
        -webkit-tap-highlight-color: transparent;
        user-select: none;
      }
      .ozg-root {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100dvh;
        background: #000000;
        overflow: hidden;
        touch-action: none;
      }
      .ozg-ui-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
        z-index: 1;
      }
      .ozg-game-canvas {
        position: absolute;
        display: block;
        background: #050505;
        image-rendering: pixelated;
        z-index: 2;
        pointer-events: none; /* Sentuhan tembus ke UI Canvas */
      }
    `;
    document.head.appendChild(style);

    this.element = document.createElement("div");
    this.element.className = "ozg-root";

    // 1. Canvas Besar (Full Screen Control Deck)
    this.uiCanvas = document.createElement("canvas");
    this.uiCanvas.className = "ozg-ui-canvas";
    this.uiCtx = this.uiCanvas.getContext("2d");

    // 2. Canvas Utama Game (Di atas UI Canvas)
    this.canvas = document.createElement("canvas");
    this.canvas.className = "ozg-game-canvas";
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext("2d");

    this.element.appendChild(this.uiCanvas);
    this.element.appendChild(this.canvas);
    this.options.container.appendChild(this.element);

    this.handleResize = () => this.layoutAndDrawUI();
    window.addEventListener("resize", this.handleResize);
    this.layoutAndDrawUI();
  }

  /* ======================================
     KALKULASI LAYOUT & RENDER VEKTOR KONTROL
     ====================================== */
  layoutAndDrawUI() {
    const dpr = window.devicePixelRatio || 1;
    const W = this.element.clientWidth || window.innerWidth;
    const H = this.element.clientHeight || window.innerHeight;

    this.uiCanvas.width = W * dpr;
    this.uiCanvas.height = H * dpr;
    this.uiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isLandscape = W > H;
    const aspect = this.width / this.height; // 3:2
    this.uiControls = [];

    if (!isLandscape) {
      /* ---------------- MODE PORTRAIT ---------------- */
      const scrW = W;
      const scrH = scrW / aspect;
      this.screenRect = { x: 0, y: 0, w: scrW, h: scrH };

      const deckTop = scrH;
      const deckH = H - deckTop;
      const padX = Math.max(20, W * 0.06);

      // Baris L & R
      const shoulderR = Math.min(22, deckH * 0.08);
      const shoulderY = deckTop + Math.max(30, deckH * 0.12);
      this.uiControls.push(
        { key: "L", shape: "circle", x: padX + shoulderR, y: shoulderY, r: shoulderR, label: "L" },
        { key: "R", shape: "circle", x: W - padX - shoulderR, y: shoulderY, r: shoulderR, label: "R" }
      );

      // Posisi tengah kontrol utama
      const ctrlY = deckTop + deckH * 0.56;

      // D-Pad Kiri
      const dpadSpread = Math.min(48, W * 0.12);
      const dpadBtnR = Math.min(23, W * 0.058);
      const dpadCx = padX + dpadSpread + dpadBtnR * 0.5;
      this.addDpadControls(dpadCx, ctrlY, dpadSpread, dpadBtnR);

      // Cluster Kanan
      const boxSize = Math.min(136, W * 0.35);
      const boxX = W - padX - boxSize;
      const boxY = ctrlY - boxSize / 2;
      this.actionBoxRect = { x: boxX, y: boxY, w: boxSize, h: boxSize, r: 18 };
      this.addActionCluster(boxX, boxY, boxSize);

    } else {
      /* ---------------- MODE LANDSCAPE (ANTI TUMPANG TINDIH) ---------------- */
      const sideMinW = Math.max(145, W * 0.22);
      const maxAvailW = W - sideMinW * 2;
      const maxAvailH = H * 0.90;

      let scrH = maxAvailH;
      let scrW = scrH * aspect;
      if (scrW > maxAvailW) {
        scrW = maxAvailW;
        scrH = scrW / aspect;
      }

      const scrX = (W - scrW) / 2;
      const scrY = Math.max(10, (H - scrH) / 2 - 8);
      this.screenRect = { x: scrX, y: scrY, w: scrW, h: scrH };

      const leftZoneW = scrX;
      const rightZoneX = scrX + scrW;
      const rightZoneW = W - rightZoneX;

      // Tombol L & R
      const shoulderR = Math.min(20, leftZoneW * 0.14, H * 0.07);
      const shoulderY = Math.max(28, scrY + shoulderR);
      this.uiControls.push(
        { key: "L", shape: "circle", x: leftZoneW * 0.5, y: shoulderY, r: shoulderR, label: "L" },
        { key: "R", shape: "circle", x: rightZoneX + rightZoneW * 0.5, y: shoulderY, r: shoulderR, label: "R" }
      );

      // Posisi D-Pad di tengah zona kiri
      const ctrlY = H * 0.56;
      const dpadSpread = Math.min(44, leftZoneW * 0.28);
      const dpadBtnR = Math.min(21, leftZoneW * 0.135);
      this.addDpadControls(leftZoneW * 0.5, ctrlY, dpadSpread, dpadBtnR);

      // Cluster A/B/Start/Select di tengah zona kanan
      const boxSize = Math.min(126, rightZoneW * 0.78, H * 0.45);
      const boxX = rightZoneX + (rightZoneW - boxSize) / 2;
      const boxY = ctrlY - boxSize / 2;
      this.actionBoxRect = { x: boxX, y: boxY, w: boxSize, h: boxSize, r: 16 };
      this.addActionCluster(boxX, boxY, boxSize);
    }

    // Terapkan posisi & ukuran ke Game Canvas
    this.canvas.style.left = `${this.screenRect.x}px`;
    this.canvas.style.top = `${this.screenRect.y}px`;
    this.canvas.style.width = `${this.screenRect.w}px`;
    this.canvas.style.height = `${this.screenRect.h}px`;

    this.drawUI();
  }

  addDpadControls(cx, cy, spread, r) {
    this.uiControls.push(
      { key: "UP",    shape: "circle", dir: "UP",    x: cx,          y: cy - spread, r },
      { key: "DOWN",  shape: "circle", dir: "DOWN",  x: cx,          y: cy + spread, r },
      { key: "LEFT",  shape: "circle", dir: "LEFT",  x: cx - spread, y: cy,          r },
      { key: "RIGHT", shape: "circle", dir: "RIGHT", x: cx + spread, y: cy,          r }
    );
  }

  addActionCluster(bx, by, size) {
    const pad = size * 0.27;
    const abR = size * 0.19;
    const metaS = size * 0.24;

    // A (Kiri Atas) & B (Kanan Bawah)
    this.uiControls.push(
      { key: "A", shape: "circle", x: bx + pad,        y: by + pad,        r: abR, label: "A" },
      { key: "B", shape: "circle", x: bx + size - pad, y: by + size - pad, r: abR, label: "B" }
    );

    // START (Kanan Atas - Segitiga Play) & SELECT (Kiri Bawah - Squircle)
    this.uiControls.push(
      { key: "START",  shape: "play",     x: bx + size - pad, y: by + pad,        size: metaS },
      { key: "SELECT", shape: "squircle", x: bx + pad,        y: by + size - pad, size: metaS }
    );
  }

  drawUI() {
    const ctx = this.uiCtx;
    const dpr = window.devicePixelRatio || 1;
    const W = this.uiCanvas.width / dpr;
    const H = this.uiCanvas.height / dpr;
    const isLandscape = W > H;

    // 1. Latar Hitam Pekat
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, W, H);

    // Garis tipis pembatas layar game
    ctx.strokeStyle = "#1a1c20";
    ctx.lineWidth = 1;
    ctx.strokeRect(
      this.screenRect.x - 0.5,
      this.screenRect.y - 0.5,
      this.screenRect.w + 1,
      this.screenRect.h + 1
    );

    // Teks Brand ZG (Khusus Portrait di antara L dan R)
    if (!isLandscape && this.uiControls.length >= 2) {
      const lBtn = this.uiControls[0];
      const rBtn = this.uiControls[1];
      ctx.save();
      ctx.fillStyle = "#32353b";
      ctx.font = "800 15px 'Segoe UI', Roboto, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Z G", (lBtn.x + rBtn.x) / 2, lBtn.y);
      ctx.restore();
    }

    // 2. Bingkai Kotak Cluster Kanan
    if (this.actionBoxRect) {
      const b = this.actionBoxRect;
      ctx.save();
      ctx.strokeStyle = "#24272c";
      ctx.lineWidth = 1.5;
      this.traceSquircle(ctx, b.x, b.y, b.w, b.h, b.r);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Gambar Semua Tombol Flat Abu-abu + Response Opacity
    for (const btn of this.uiControls) {
      const isPressed = this.input[btn.key];

      ctx.save();
      ctx.globalAlpha = isPressed ? 1.0 : 0.55;
      const fillBase = isPressed ? "#686d78" : "#363940";
      const iconColor = isPressed ? "#ffffff" : "#b0b5bf";

      if (btn.shape === "circle") {
        ctx.fillStyle = fillBase;
        ctx.beginPath();
        ctx.arc(btn.x, btn.y, btn.r, 0, Math.PI * 2);
        ctx.fill();

        if (btn.dir) {
          this.drawTriangleIcon(ctx, btn.x, btn.y, btn.r * 0.42, btn.dir, iconColor);
        }

        if (btn.label) {
          ctx.fillStyle = iconColor;
          ctx.font = `bold ${Math.round(btn.r * 0.72)}px 'Segoe UI', Roboto, Arial, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(btn.label, btn.x, btn.y + 1);
        }

      } else if (btn.shape === "squircle") {
        const s = btn.size;
        ctx.fillStyle = fillBase;
        this.traceSquircle(ctx, btn.x - s / 2, btn.y - s / 2, s, s, s * 0.28);
        ctx.fill();

      } else if (btn.shape === "play") {
        this.drawTriangleIcon(ctx, btn.x, btn.y, btn.size * 0.52, "RIGHT", fillBase);
      }

      ctx.restore();
    }

    // 4. Hint keyboard abu-abu kecil di bawah untuk layar desktop / besar mode landscape
    const isLargeLandscape = isLandscape && (W >= 768 || !matchMedia("(pointer: coarse)").matches);
    if (isLargeLandscape) {
      ctx.save();
      ctx.fillStyle = "#5a5f69";
      ctx.font = "11px 'Segoe UI', Roboto, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(
        "WASD / Arrows: D-Pad   |   Q / E: L / R   |   + / Space / Enter / A: A   |   - / Backspace / Z / B: B   |   V: Start   |   B: Select",
        W / 2,
        H - 8
      );
      ctx.restore();
    }
  }

  // Helper menggambar segitiga vektor presisi tanpa emoji
  drawTriangleIcon(ctx, cx, cy, size, dir, color) {
    ctx.save();
    ctx.translate(cx, cy);
    const angles = {
      RIGHT: 0,
      DOWN: Math.PI / 2,
      LEFT: Math.PI,
      UP: -Math.PI / 2
    };
    ctx.rotate(angles[dir] || 0);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(size * 0.85, 0);
    ctx.lineTo(-size * 0.65, -size * 0.78);
    ctx.lineTo(-size * 0.65, size * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Helper menggambar bentuk Squircle / Rounded Rect
  traceSquircle(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* ======================================
     HIT-TEST & MULTI-TOUCH INPUT SYSTEM
     ====================================== */
  getControlAt(px, py) {
    const padding = 6;
    for (const btn of this.uiControls) {
      const hitRadius = (btn.r || btn.size * 0.6) + padding;
      const dx = px - btn.x;
      const dy = py - btn.y;
      if (dx * dx + dy * dy <= hitRadius * hitRadius) {
        return btn.key;
      }
    }
    return null;
  }

  syncTouchInputs() {
    const currentlyTouched = new Set(this.activePointers.values());
    for (const btn of this.uiControls) {
      if (currentlyTouched.has(btn.key)) {
        this.press(btn.key);
      } else if (this.input[btn.key] && !this.keyboardHeld?.has(btn.key)) {
        this.release(btn.key);
      }
    }
  }

  bindInput() {
    this.keyboardHeld = new Set();

    // Mapping lengkap:
    // - WASD & Arrow -> D-Pad
    // - Q / E -> L / R
    // - + / Space / Enter / A -> A
    // - - / Backspace / Z / B -> B
    // - V -> START
    // - B -> SELECT (juga dipetakan ke B sesuai instruksi)
    const keyMap = {
      ArrowUp: "UP",
      ArrowDown: "DOWN",
      ArrowLeft: "LEFT",
      ArrowRight: "RIGHT",
      w: "UP",
      W: "UP",
      s: "DOWN",
      S: "DOWN",
      a: "A",
      A: "A",
      d: "RIGHT",
      D: "RIGHT",
      // Arah kiri/bawah di WASD tetap aman bila dibutuhkan tanpa bentrok:
      // Catatan: karena 'a' dipetakan ke 'A', 'd' ke 'RIGHT'.
      // Jika ingin 'a' dan 'd' jadi LEFT/RIGHT, ubah keyMap sesuai prioritas kamu.
      q: "L",
      Q: "L",
      e: "R",
      E: "R",
      "+": "A",
      "=": "A", // sering dipakai untuk tombol '+' tanpa Shift di keyboard
      " ": "A",
      Enter: "A",
      "-": "B",
      _: "B",
      Backspace: "B",
      z: "B",
      Z: "B",
      b: "SELECT",
      B: "SELECT",
      v: "START",
      V: "START"
    };

    window.addEventListener("keydown", event => {
      const key = keyMap[event.key];
      if (!key) return;
      event.preventDefault();
      this.keyboardHeld.add(key);
      this.press(key);
    });

    window.addEventListener("keyup", event => {
      const key = keyMap[event.key];
      if (!key) return;
      this.keyboardHeld.delete(key);
      this.release(key);
    });

    const updatePointer = (e) => {
      const rect = this.uiCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const hitKey = this.getControlAt(x, y);

      if (hitKey) {
        this.activePointers.set(e.pointerId, hitKey);
      } else {
        this.activePointers.delete(e.pointerId);
      }
      this.syncTouchInputs();
    };

    const removePointer = (e) => {
      this.activePointers.delete(e.pointerId);
      this.syncTouchInputs();
    };

    this.uiCanvas.addEventListener("pointerdown", e => {
      e.preventDefault();
      this.uiCanvas.setPointerCapture(e.pointerId);
      updatePointer(e);
    });

    this.uiCanvas.addEventListener("pointermove", e => {
      if (!this.activePointers.has(e.pointerId) && e.buttons === 0) return;
      e.preventDefault();
      updatePointer(e);
    });

    this.uiCanvas.addEventListener("pointerup", removePointer);
    this.uiCanvas.addEventListener("pointercancel", removePointer);
    this.uiCanvas.addEventListener("lostpointercapture", removePointer);
  }

  press(key) {
    if (!this.input.hasOwnProperty(key)) return;
    if (this.input[key]) return;
    this.input[key] = true;
    this.drawUI();
    this.emit("press", key);
  }

  release(key) {
    if (!this.input.hasOwnProperty(key)) return;
    if (!this.input[key]) return;
    this.input[key] = false;
    this.drawUI();
    this.emit("release", key);
  }

  isPressed(key) {
    return this.input[key.toUpperCase()] === true;
  }

  /* ======================================
     EVENT SYSTEM
     ====================================== */
  on(event, callback) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);
  }

  emit(event, data) {
    if (!this.listeners[event]) return;
    this.listeners[event].forEach(callback => {
      callback(data);
    });
  }

  /* ======================================
     COLOR SYSTEM RGB555
     ====================================== */
  rgb555(r, g, b) {
    const R = Math.round(r / 255 * 31);
    const G = Math.round(g / 255 * 31);
    const B = Math.round(b / 255 * 31);
    return (R << 10) | (G << 5) | B;
  }

  decodeRGB555(color) {
    const r = (color >> 10) & 31;
    const g = (color >> 5) & 31;
    const b = color & 31;
    return {
      r: Math.round(r * 255 / 31),
      g: Math.round(g * 255 / 31),
      b: Math.round(b * 255 / 31)
    };
  }

  /* ======================================
     RENDERER SYSTEM
     ====================================== */
  getCanvas() {
    return this.canvas;
  }

  getContext() {
    return this.ctx;
  }

  clear(color = "#000000") {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  setRenderer(renderer) {
    this.renderer = renderer;
  }

  /* ======================================
     GAME LOOP
     ====================================== */
  start(callback) {
    let lastTime = 0;
    const loop = (time) => {
      const delta = time - lastTime;
      lastTime = time;
      callback({
        time,
        delta,
        input: this.input,
        isPressed: key => this.isPressed(key)
      });
      this.animationFrame = requestAnimationFrame(loop);
    };
    this.animationFrame = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.animationFrame);
  }

  /* ======================================
     DESTROY
     ====================================== */
  destroy() {
    this.stop();
    window.removeEventListener("resize", this.handleResize);
    this.element.remove();
  }
}
