/* ==========================================================================
   ZGBIOS.js — Virtual Console BIOS & Unified Render Pipeline
   Features:
   - Shared Virtual RAM (WRAM) Manager across multiple engines
   - Persistent Save State Manager (localStorage)
   - Unified Main Render Pipe with Hardware RGB555 (32K Colors) Filter
   ========================================================================== */
class ZGBIOS {
  constructor(hardware, options = {}) {
    if (!hardware) {
      throw new Error("[ZGBIOS] Hardware instance (OsbeeZG) wajib disertakan!");
    }

    this.hw = hardware;
    this.width = hardware.width;
    this.height = hardware.height;
    this.storagePrefix = options.storagePrefix || "OSBEE_ZG_SAVE_";
    this.enableRGB555 = options.enableRGB555 !== false;

    // 1. Virtual RAM Manager (WRAM - 64KB Simulated + Structured State)
    this.ram = {
      raw: new Uint8Array(65536), // 64KB Raw Byte Buffer (untuk data biner/tile/flag)
      state: {}                   // Structured Key-Value RAM (untuk objek JS lintas engine)
    };

    // 2. Active Engine Pipeline State
    this.activeSource = null;     // <canvas> atau fungsi draw milik engine aktif
    this.activeEngineName = "NONE";
    this.onUpdateCallback = null;
    this.onInputCallback = null;

    // 3. Output Canvas (Layar Utama OsbeeZG) & Offscreen Buffer untuk Filter 32K
    this.outputCanvas = this.hw.getCanvas();
    this.outputCtx = this.hw.getContext();
    this.outputCtx.imageSmoothingEnabled = false;

    this.pipeCanvas = document.createElement("canvas");
    this.pipeCanvas.width = this.width;
    this.pipeCanvas.height = this.height;
    this.pipeCtx = this.pipeCanvas.getContext("2d", { willReadFrequently: true });
    this.pipeCtx.imageSmoothingEnabled = false;

    // Lookup Table (LUT) 8-bit ke 5-bit RGB555 agar filter berjalan 60fps tanpa lag
    this.lut555 = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      const fiveBit = Math.round((i / 255) * 31);
      this.lut555[i] = Math.round((fiveBit * 255) / 31);
    }

    // Bind Input Hardware ke BIOS Bus
    this.hw.on("press", key => {
      if (this.onInputCallback) this.onInputCallback("press", key);
    });
    this.hw.on("release", key => {
      if (this.onInputCallback) this.onInputCallback("release", key);
    });
  }

  /* ========================================================================
     1. VIRTUAL RAM MANAGER (SHARED ACROSS ENGINES)
     ======================================================================== */
  set(key, value) {
    this.ram.state[key] = value;
  }

  get(key, defaultValue = null) {
    return Object.prototype.hasOwnProperty.call(this.ram.state, key)
      ? this.ram.state[key]
      : defaultValue;
  }

  // Akses memori biner langsung (alamat 0x0000 - 0xFFFF)
  poke(addr, byteVal) {
    this.ram.raw[addr & 0xffff] = byteVal & 0xff;
  }

  peek(addr) {
    return this.ram.raw[addr & 0xffff];
  }

  clearRAM(defaults = {}) {
    this.ram.raw.fill(0);
    this.ram.state = structuredClone ? structuredClone(defaults) : JSON.parse(JSON.stringify(defaults));
  }

  /* ========================================================================
     2. SAVE STATE MANAGER (LOCALSTORAGE)
     ======================================================================== */
  saveState(slot = 0) {
    try {
      // Encode Uint8Array ke Base64 ringkas
      let binary = "";
      const len = this.ram.raw.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(this.ram.raw[i]);
      }

      const payload = {
        version: 1,
        timestamp: Date.now(),
        engine: this.activeEngineName,
        state: this.ram.state,
        rawB64: btoa(binary)
      };

      localStorage.setItem(`${this.storagePrefix}SLOT_${slot}`, JSON.stringify(payload));
      return true;
    } catch (err) {
      console.error("[ZGBIOS] Gagal menyimpan Save State:", err);
      return false;
    }
  }

  loadState(slot = 0) {
    try {
      const rawJson = localStorage.getItem(`${this.storagePrefix}SLOT_${slot}`);
      if (!rawJson) return false;

      const payload = JSON.parse(rawJson);
      this.ram.state = payload.state || {};

      if (payload.rawB64) {
        const binary = atob(payload.rawB64);
        const len = Math.min(binary.length, this.ram.raw.length);
        for (let i = 0; i < len; i++) {
          this.ram.raw[i] = binary.charCodeAt(i);
        }
      }
      return true;
    } catch (err) {
      console.error("[ZGBIOS] Gagal memuat Save State:", err);
      return false;
    }
  }

  hasSaveState(slot = 0) {
    return localStorage.getItem(`${this.storagePrefix}SLOT_${slot}`) !== null;
  }

  /* ========================================================================
     3. ENGINE MOUNTING & CONTEXT SWITCHING
     ======================================================================== */
  /**
   * Menghubungkan engine aktif ke Main Render Pipe BIOS.
   * @param {Object} config
   * @param {string} config.name - Nama engine (misal: "PHASER_UI", "THREE_3D")
   * @param {HTMLCanvasElement} config.sourceCanvas - Canvas offscreen milik engine
   * @param {Function} [config.onUpdate] - Loop logic engine (dt, bios, hw)
   * @param {Function} [config.onInput] - Handler tombol (type, key)
   */
  mountEngine({ name = "CUSTOM", sourceCanvas, onUpdate = null, onInput = null }) {
    this.activeEngineName = name;
    this.activeSource = sourceCanvas;
    this.onUpdateCallback = onUpdate;
    this.onInputCallback = onInput;
  }

  unmountEngine() {
    this.activeEngineName = "NONE";
    this.activeSource = null;
    this.onUpdateCallback = null;
    this.onInputCallback = null;
  }

  /* ========================================================================
     4. MAIN RENDER PIPE & 32K COLOR (RGB555) POST-PROCESSOR
     ======================================================================== */
  renderFrame() {
    if (!this.activeSource) {
      this.outputCtx.fillStyle = "#000000";
      this.outputCtx.fillRect(0, 0, this.width, this.height);
      return;
    }

    // Tarik frame dari canvas engine aktif ke buffer BIOS
    this.pipeCtx.clearRect(0, 0, this.width, this.height);
    this.pipeCtx.drawImage(this.activeSource, 0, 0, this.width, this.height);

    if (this.enableRGB555) {
      const imgData = this.pipeCtx.getImageData(0, 0, this.width, this.height);
      const data = imgData.data;
      const lut = this.lut555;

      // Kuantisasi tiap piksel ke 32.768 warna (5-bit per channel)
      for (let i = 0; i < data.length; i += 4) {
        data[i]     = lut[data[i]];     // R (5-bit)
        data[i + 1] = lut[data[i + 1]]; // G (5-bit)
        data[i + 2] = lut[data[i + 2]]; // B (5-bit)
        data[i + 3] = 255;              // Alpha solid
      }

      this.outputCtx.putImageData(imgData, 0, 0);
    } else {
      this.outputCtx.drawImage(this.pipeCanvas, 0, 0);
    }
  }

  /* ========================================================================
     5. BOOT / MAIN BIOS CLOCK LOOP
     ======================================================================== */
  boot() {
    let lastTime = performance.now();

    const tick = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      // 1. Jalankan logic engine yang sedang terpasang
      if (this.onUpdateCallback) {
        this.onUpdateCallback(dt, this, this.hw);
      }

      // 2. Salurkan hasil visualnya lewat Main Pipe + Filter 32K RGB555
      this.renderFrame();

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  shutdown() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
