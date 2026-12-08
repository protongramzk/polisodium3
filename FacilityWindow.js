/* ==========================================================================
   FacilityWindow.js — Shared Mac OS X 1.0 (Aqua Glass) Window & HUD System
   - Layout mengikuti sketsa:
     * Rounded Aqua Glass Window dengan Pinstripe & Specular Gloss
     * Header Title besar di atas list
     * Kapsul Pill biru glossy Aqua untuk item terpilih + daftar item di bawahnya
     * Bottom Dock Bar: [Koin + IDC]  [Jam 20:00]  [HARI: TANGGAL e.g. SAT: 17]
   - Menangani input navigasi UP/DOWN/A/B & memajukan waktu (15–25 menit/aksi)
   ========================================================================== */

export class FacilityWindow {
  constructor(bios, player, options = {}) {
    this.bios = bios;
    this.player = player;

    this.title = options.title || "Facility";
    this.items = Array.isArray(options.items) ? options.items : [];
    this.defaultMsg = options.defaultMsg || "";
    this.onAction = typeof options.onAction === "function" ? options.onAction : null;
    this.onExit = typeof options.onExit === "function" ? options.onExit : null;

    this.isOpen = true;
    this.sel = 0;
    this.scrollOffset = 0;
    this.maxVisible = 3; // Sesuai proporsi sketsa (1 pill terpilih + 2 item bawah)
    this.msg = this.defaultMsg;
    this.msgTimer = 0;

    this.FONT_6PX  = '6px "Press Start 2P", monospace';
    this.FONT_8PX  = '8px "Press Start 2P", monospace';
    this.FONT_12PX = '12px "Press Start 2P", monospace';
  }

  open(customMsg = null) {
    this.isOpen = true;
    if (customMsg) this.setMessage(customMsg, 2.5);
  }

  close(customMsg = null) {
    this.isOpen = false;
    if (customMsg) this.setMessage(customMsg, 0);
  }

  setMessage(text, duration = 2.6) {
    this.msg = String(text || "");
    this.msgTimer = duration;
  }

  update(dt) {
    if (this.msgTimer > 0) {
      this.msgTimer = Math.max(0, this.msgTimer - dt);
    }
  }

  /* ========================================================================
     INPUT HANDLER TERPADU (UP, DOWN, A/SELECT, B)
     ======================================================================== */
  handleInput(type, key) {
    if (type !== "press") return false;

    if (!this.isOpen) {
      if (key === "A" || key === "SELECT") {
        this.open(this.defaultMsg);
        return true;
      }
      if (key === "B") {
        if (this.onExit) this.onExit();
        return true;
      }
      return false;
    }

    if (key === "UP") {
      this.sel = (this.sel + this.items.length - 1) % this.items.length;
      this._syncScroll();
      return true;
    }

    if (key === "DOWN") {
      this.sel = (this.sel + 1) % this.items.length;
      this._syncScroll();
      return true;
    }

    if (key === "A" || key === "SELECT") {
      this.executeCurrent();
      return true;
    }

    if (key === "B") {
      this.close("[A] MENU  |  [B] KELUAR");
      return true;
    }

    return false;
  }

  _syncScroll() {
    if (this.sel < this.scrollOffset) {
      this.scrollOffset = this.sel;
    } else if (this.sel >= this.scrollOffset + this.maxVisible) {
      this.scrollOffset = this.sel - this.maxVisible + 1;
    }
  }

  executeCurrent() {
    const item = this.items[this.sel];
    if (!item) return;

    if (item.type === "EXIT" || item.id === "exit") {
      if (this.onExit) this.onExit();
      return;
    }

    if (!this.onAction) return;

    // Jalankan logika spesifik fasilitas (RS / Pasar)
    // Callback mengembalikan { ok: boolean, message: string, mins?: number }
    const result = this.onAction(item, this.player);
    if (!result) return;

    // Jika action berhasil, potong waktu 15-25 menit sesuai durasi action
    if (result.ok) {
      const mins = Math.max(15, Math.min(25, result.mins ?? item.mins ?? 15));
      let timeNote = "";

      if (this.player && typeof this.player.nextTime === "function") {
        const tRes = this.player.nextTime(0, mins, true);
        if (tRes.triggeredEvents && tRes.triggeredEvents.length > 0) {
          timeNote = ` | EVT:${tRes.triggeredEvents[0].title.toUpperCase()}`;
        }
      }

      if (this.bios && typeof this.bios.saveState === "function") {
        this.bios.saveState(0);
      }

      this.setMessage(`${result.message} (+${mins}M)${timeNote}`, 3.2);
    } else {
      this.setMessage(result.message, 2.5);
    }
  }

  /* ========================================================================
     HELPER GAMBAR ROUNDED RECT (MAC OS X 1 AQUA)
     ======================================================================== */
  _roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  /* ========================================================================
     RENDER MAC OS X 1 AQUA GLASS WINDOW & BOTTOM STATUS BAR
     ======================================================================== */
  render(ctx, W, H) {
    // 1. Jika Window Terbuka, Gambar Modal Mac OS X 1 Aqua Glass di Tengah-Atas
    if (this.isOpen) {
      this._drawAquaGlassWindow(ctx, W, H);
    }

    // 2. Bottom Aqua Glass Bar: (C) 1000   20:00   SAT: 17 (persis sketsa)
    this._drawAquaBottomBar(ctx, W, H);
  }

  _drawAquaGlassWindow(ctx, W, H) {
    const winW = Math.min(212, W - 28);
    const winH = 122;
    const winX = Math.round((W - winW) / 2);
    const winY = 14;
    const radius = 12;

    ctx.save();

    // Soft Aqua Drop Shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
    this._roundRectPath(ctx, winX + 2, winY + 4, winW, winH, radius);
    ctx.fill();

    // Base Translucent Frosted Glass
    const glassGrad = ctx.createLinearGradient(0, winY, 0, winY + winH);
    glassGrad.addColorStop(0, "rgba(255, 255, 255, 0.86)");
    glassGrad.addColorStop(0.45, "rgba(241, 246, 252, 0.78)");
    glassGrad.addColorStop(1, "rgba(222, 232, 244, 0.84)");

    this._roundRectPath(ctx, winX, winY, winW, winH, radius);
    ctx.fillStyle = glassGrad;
    ctx.fill();

    // Klip isi di dalam sudut membulat untuk Pinstripe khas Mac OS X 10.0
    ctx.save();
    ctx.clip();

    // Aqua Pinstripes (garis horizontal halus khas Mac OS X 1.0)
    ctx.fillStyle = "rgba(186, 204, 226, 0.22)";
    for (let py = winY; py < winY + winH; py += 4) {
      ctx.fillRect(winX, py, winW, 1);
    }

    // Top Specular Gloss Reflection (kilau kaca bagian atas)
    const glossGrad = ctx.createLinearGradient(0, winY, 0, winY + 26);
    glossGrad.addColorStop(0, "rgba(255, 255, 255, 0.72)");
    glossGrad.addColorStop(1, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = glossGrad;
    ctx.fillRect(winX, winY, winW, 26);

    ctx.restore();

    // Outer Glass Rim & Inner Highlight
    this._roundRectPath(ctx, winX + 0.5, winY + 0.5, winW - 1, winH - 1, radius);
    ctx.strokeStyle = "rgba(100, 116, 139, 0.75)";
    ctx.lineWidth = 1;
    ctx.stroke();

    this._roundRectPath(ctx, winX + 1.5, winY + 1.5, winW - 3, winH - 3, radius - 1);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // --- JUDUL WINDOW BESAR ("Title" sesuai sketsa) ---
    ctx.font = this.FONT_12PX;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const titleX = winX + 16;
    const titleY = winY + 22;

    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.fillText(this.title, titleX + 1, titleY + 1);
    ctx.fillStyle = "#1e293b";
    ctx.fillText(this.title, titleX, titleY);

    // --- DAFTAR ITEM (ITEM 1 dalam Aqua Pill, ITEM 2 & ITEM 3 di bawahnya) ---
    const listStartY = winY + 48;
    const rowStep = 24;
    const endIdx = Math.min(this.items.length, this.scrollOffset + this.maxVisible);

    for (let idx = this.scrollOffset; idx < endIdx; idx++) {
      const visRow = idx - this.scrollOffset;
      const item = this.items[idx];
      const rowY = listStartY + visRow * rowStep;
      const isSel = idx === this.sel;

      if (isSel) {
        // Aqua Glass Pill Capsule (seperti kotak membulat ITEM 1 pada gambar)
        const pillX = winX + 10;
        const pillY = rowY - 10;
        const pillW = winW - 20;
        const pillH = 20;
        const pillR = 8;

        // Shadow kapsul
        ctx.fillStyle = "rgba(29, 78, 216, 0.22)";
        this._roundRectPath(ctx, pillX, pillY + 1.5, pillW, pillH, pillR);
        ctx.fill();

        // Gradien kaca biru Aqua 10.0
        const aquaGrad = ctx.createLinearGradient(0, pillY, 0, pillY + pillH);
        aquaGrad.addColorStop(0, "rgba(147, 197, 253, 0.92)");
        aquaGrad.addColorStop(0.48, "rgba(59, 130, 246, 0.88)");
        aquaGrad.addColorStop(0.52, "rgba(37, 99, 235, 0.92)");
        aquaGrad.addColorStop(1, "rgba(96, 165, 250, 0.92)");

        this._roundRectPath(ctx, pillX, pillY, pillW, pillH, pillR);
        ctx.fillStyle = aquaGrad;
        ctx.fill();

        // Kilau putih di bagian atas kapsul Aqua
        ctx.save();
        ctx.clip();
        ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
        this._roundRectPath(ctx, pillX + 2, pillY + 1, pillW - 4, 7, 4);
        ctx.fill();
        ctx.restore();

        // Border kapsul
        this._roundRectPath(ctx, pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1, pillR);
        ctx.strokeStyle = "rgba(30, 64, 175, 0.85)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Teks item terpilih (putih tajam + biaya)
        ctx.font = this.FONT_8PX;
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "left";
        ctx.fillText(item.label, pillX + 8, rowY + 0.5);

        if (item.cost > 0) {
          ctx.textAlign = "right";
          ctx.fillText(`${item.cost}`, pillX + pillW - 8, rowY + 0.5);
          ctx.textAlign = "left";
        }
      } else {
        // Item tidak terpilih (teks bersih di bawah kapsul sesuai sketsa)
        ctx.font = this.FONT_8PX;
        ctx.fillStyle = "#334155";
        ctx.textAlign = "left";
        ctx.fillText(item.label, winX + 18, rowY);

        if (item.cost > 0) {
          ctx.textAlign = "right";
          ctx.fillStyle = "#475569";
          ctx.fillText(`${item.cost}`, winX + winW - 18, rowY);
          ctx.textAlign = "left";
        }
      }
    }

    // Indikator panah scroll kecil jika item lebih dari 3
    if (this.scrollOffset > 0) {
      ctx.font = this.FONT_6PX;
      ctx.fillStyle = "#475569";
      ctx.textAlign = "right";
      ctx.fillText("▲", winX + winW - 14, winY + 22);
    }
    if (this.scrollOffset + this.maxVisible < this.items.length) {
      ctx.font = this.FONT_6PX;
      ctx.fillStyle = "#475569";
      ctx.textAlign = "right";
      ctx.fillText("▼", winX + winW - 14, winY + winH - 10);
    }

    ctx.restore();
  }

  /* ========================================================================
     BOTTOM BAR: (O) 1000    20:00    SAT: 17  (SESUAI KERANGKA GAMBAR)
     ======================================================================== */
  _drawAquaBottomBar(ctx, W, H) {
    const barH = 22;
    const barY = H - barH;

    ctx.save();

    // Latar Aqua Glass Dock di bawah
    const barGrad = ctx.createLinearGradient(0, barY, 0, H);
    barGrad.addColorStop(0, "rgba(255, 255, 255, 0.88)");
    barGrad.addColorStop(0.5, "rgba(235, 242, 250, 0.85)");
    barGrad.addColorStop(1, "rgba(210, 222, 238, 0.90)");
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, barY, W, barH);

    // Garis pemisah atas kaca
    ctx.fillStyle = "rgba(100, 116, 139, 0.75)";
    ctx.fillRect(0, barY, W, 1);
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.fillRect(0, barY + 1, W, 1);

    const midY = barY + 12;

    // Jika baru saja melakukan aksi (msgTimer > 0), tampilkan feedback aksi + waktu
    if (this.msgTimer > 0 && this.msg) {
      ctx.font = this.FONT_6PX;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#1e3a8a";
      ctx.fillText(this.msg.slice(0, Math.floor((W - 12) / 6)), Math.round(W / 2), midY);
      ctx.restore();
      return;
    }

    // --- KIRI: IKON KOIN BULAT + SALDO IDC (misal: "(O) 1000") ---
    const coinR = 6;
    const coinX = 14;
    ctx.beginPath();
    ctx.arc(coinX, midY, coinR, 0, Math.PI * 2);
    ctx.fillStyle = "#fde68a";
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "#92400e";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(coinX, midY, coinR - 2.2, 0, Math.PI * 2);
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.font = this.FONT_8PX;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(`${this.player.money}`, coinX + coinR + 5, midY);

    // --- TENGAH: JAM (misal: "20:00") ---
    const timeStr = typeof this.player.getTimeString === "function"
      ? this.player.getTimeString()
      : "07:00";
    ctx.textAlign = "center";
    ctx.fillStyle = "#1e293b";
    ctx.fillText(timeStr, Math.round(W * 0.52), midY);

    // --- KANAN: HARI & TANGGAL (misal: "SAT: 17") ---
    const cal = this.player.getCalendar();
    const dayStr = typeof this.player.getDayNameShort === "function"
      ? this.player.getDayNameShort()
      : "SUN";
    const dateStr = String(cal.date).padStart(2, "0");
    ctx.textAlign = "right";
    ctx.fillStyle = "#1e293b";
    ctx.fillText(`${dayStr}: ${dateStr}`, W - 8, midY);

    ctx.restore();
  }
}
