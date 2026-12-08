/* ==========================================================================
   DailyScene.js — Daily Hub (Nintendo DS Silver Theme)
   - Aturan Baru:
     1. Tidak ada menu Map langsung di menu utama (akses Map via [B] hanya malam)
     2. MapScene & Dungeon hanya bisa diakses malam hari (19:00 - 04:59)
     3. Menu "Story" diganti "Activities":
        - Tidur (Fade to black -> besok 07:00 +20 HP, dibatasi kuota bulanan & jadwal story)
        - Menunggu Sampai Sore (Fade to black -> 19:00 malam, dibatasi kuota bulanan)
        - Story Dialog (Mengulang dialog event terakhir)
     4. Pembatasan skip maksimal N kali per bulan & tidak boleh melompati story mendatang
   ========================================================================== */
import { PlayerSystem } from "./PlayerSystem.js";
import { StoryExecutor } from "./StoryExecutor.js";
import { STORIES_DB } from "./assets/Stories.js";
import { getCardById, getCardByName } from "./assets/CardDB.js";

export class DailyScene {
  constructor(bios, playerSystem = null, options = {}) {
    this.bios = bios;
    this.width = bios.width;   // 288
    this.height = bios.height; // 192

    if (playerSystem && typeof playerSystem.nextDay === "function") {
      this.player = playerSystem;
    } else {
      if (playerSystem && typeof playerSystem === "object") {
        options = playerSystem;
      }
      this.player = new PlayerSystem(bios);
    }

    this.onNavigateHandler = typeof options.onNavigate === "function" ? options.onNavigate : null;
    this.maxMonthlySkips = options.maxMonthlySkips || 3; // Batas skip dalam 1 bulan

    this.canvas = document.createElement("canvas");
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;

    this.FONT_8PX  = '8px "Press Start 2P", monospace';
    this.FONT_12PX = '12px "Press Start 2P", monospace';
    this.FONT_16PX = '16px "Press Start 2P", monospace';
    this.FONT_20PX = '20px "Press Start 2P", monospace';
    this.FONT_24PX = '24px "Press Start 2P", monospace';

    this.PAL = {
      bgBase:        "#d8dce2",
      gridLine:      "#c5cbd4",
      panelLight:    "#f4f6f9",
      panelMid:      "#e2e6ec",
      panelDark:     "#b8c0cb",
      bevelLight:    "#ffffff",
      bevelShadow:   "#7c8594",
      borderDark:    "#3b424e",
      textPrimary:   "#222730",
      textSecondary: "#525b6b",
      textAccent:    "#1e40af",
      coinGold:      "#d4af37",
      coinLight:     "#f3e5ab",
      coinDark:      "#8a6d1c"
    };

    // Menu Utama: Tanpa Map! Hanya Fusion, Inventory, Activities
    this.mainMenu = [
      { id: "fusion",     label: "Fusion",     hint: "GABUNGKAN 2 KARTU"    },
      { id: "inventory",  label: "Inventory",  hint: "CEK TAS & KARTU"      },
      { id: "activities", label: "Activities", hint: "TIDUR, TUNGGU, DIALOG" }
    ];

    this.activitiesSubMenu = [
      { id: "sleep",      label: "TIDUR",                 hint: "ISTIRAHAT KE BESOK PAGI" },
      { id: "wait_night", label: "MENUNGGU SAMPAI SORE", hint: "TUNGGU HINGGA 19:00"     },
      { id: "replay",     label: "STORY DIALOG",          hint: "ULANGI DIALOG TERAKHIR"  }
    ];

    this.sel = 0;
    this.subSel = 0;
    this.activeModal = null; // null | "inventory" | "activities"
    this.msg = this.mainMenu[0].hint;

    this.menuAnimScales = this.mainMenu.map((_, idx) => (idx === 0 ? 1 : 0));

    // State Horizontal Grid Inventory
    this.invItems = [];
    this.invSel = 0;
    this.invScrollX = 0;
    this.invTargetScrollX = 0;
    this.invCardScales = [];

    // State Fade to Black untuk Tidur & Menunggu Sampai Sore
    this.fadeAlpha = 0;
    this.fadeState = "idle"; // "idle" | "out" | "hold" | "in"
    this.fadeHoldTimer = 0;
    this.fadeLabel = "";
    this.pendingFadeCallback = null;

    // Eksekutor Story Berbasis Tanggal
    this.storyExecutor = new StoryExecutor(this.bios, this.player, {
      onNavigate: (target, meta) => this.navigateTo(target, meta),
      onSystemNotice: (notice) => {
        this.msg = notice;
      }
    });

    // Simpan riwayat story terakhir yang diputar
    this._recordCurrentDateStoryIfAny();
    this.storyExecutor.checkAndRunForCurrentDate();
  }

  /* ========================================================================
     HELPER WAKTU MALAM, KUOTA SKIP BULANAN & CEK JADWAL STORY
     ======================================================================== */
  isNightTime() {
    const { hour } = this.player.getTime();
    return hour >= 19 || hour < 5;
  }

  _getCurrentMonthKey() {
    const cal = this.player.getCalendar();
    return `${String(cal.year).padStart(4, "0")}-${String(cal.month).padStart(2, "0")}`;
  }

  getMonthlySkipState() {
    const monthKey = this._getCurrentMonthKey();
    const raw = this.bios ? this.bios.get("daily_skip_tracker", null) : null;
    if (!raw || raw.monthKey !== monthKey) {
      const fresh = { monthKey, used: 0 };
      if (this.bios) this.bios.set("daily_skip_tracker", fresh);
      return fresh;
    }
    return raw;
  }

  getRemainingMonthlySkips() {
    const tracker = this.getMonthlySkipState();
    return Math.max(0, this.maxMonthlySkips - tracker.used);
  }

  _consumeMonthlySkip() {
    const tracker = this.getMonthlySkipState();
    tracker.used += 1;
    if (this.bios) {
      this.bios.set("daily_skip_tracker", tracker);
      if (typeof this.bios.saveState === "function") this.bios.saveState(0);
    }
  }

  _dateToComparableNumber(cal) {
    return cal.year * 10000 + cal.month * 100 + cal.date;
  }

  /**
   * Mengecek apakah ada story yang belum dijalankan pada tanggal yang akan dilompati
   */
  _findUpcomingStoryOnOrBeforeNextDay() {
    if (!STORIES_DB) return null;
    const entries = Array.isArray(STORIES_DB) ? STORIES_DB : Object.values(STORIES_DB);
    const doneIds = this.bios ? this.bios.get("story_executor_done_ids", []) : [];

    // Hitung tanggal besok tanpa mengubah state asli
    const cur = this.player.getCalendar();
    const daysInMonth = new Date(cur.year, cur.month, 0).getDate();
    let nextDate = cur.date + 1;
    let nextMonth = cur.month;
    let nextYear = cur.year;
    if (nextDate > daysInMonth) {
      nextDate = 1;
      nextMonth += 1;
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear += 1;
      }
    }

    const curNum = this._dateToComparableNumber(cur);
    const nextNum = nextYear * 10000 + nextMonth * 100 + nextDate;

    for (const st of entries) {
      if (!st || !st.date || !st.month || !st.year) continue;
      const stId = st.id || `${st.year}-${st.month}-${st.date}`;
      if (doneIds.includes(stId)) continue;

      const stNum = st.year * 10000 + st.month * 100 + st.date;
      // Jika ada story hari ini yang belum dijalankan, atau tepat besok
      if (stNum >= curNum && stNum <= nextNum) {
        return st;
      }
    }
    return null;
  }

  _recordCurrentDateStoryIfAny() {
    if (!STORIES_DB) return;
    const entries = Array.isArray(STORIES_DB) ? STORIES_DB : Object.values(STORIES_DB);
    const cal = this.player.getCalendar();

    const matched = entries.find(
      (st) => st && st.date === cal.date && st.month === cal.month && st.year === cal.year
    );
    if (matched && this.bios) {
      this.bios.set("last_triggered_story_entry", matched);
    }
  }

  /* ========================================================================
     PUBLIC API
     ======================================================================== */
  setOnNavigate(callback) {
    this.onNavigateHandler = typeof callback === "function" ? callback : null;
  }

  setMessage(text) {
    this.msg = String(text || "");
    this._recordCurrentDateStoryIfAny();
    this.storyExecutor.checkAndRunForCurrentDate();
  }

  /* ========================================================================
     INVENTORY DATA BUILDER UNTUK GRID HORIZONTAL
     ======================================================================== */
  buildInventoryGridList() {
    const list = [];
    const allItems = this.player.getAllItems();

    for (const it of allItems) {
      if (!it || it.qty <= 0) continue;
      const cardMeta = getCardById(it.id) || getCardByName(it.name);
      if (it.type === "CARD" || cardMeta) {
        list.push({
          kind: "CARD",
          id: it.id,
          name: cardMeta ? cardMeta.shortName : it.name.toUpperCase().slice(0, 9),
          qty: it.qty,
          tier: cardMeta ? cardMeta.tier : 1,
          spCost: cardMeta ? cardMeta.attackAttempt : 2,
          power: cardMeta ? cardMeta.power : 1.0,
          desc: cardMeta ? cardMeta.desc : "Kartu serangan."
        });
      } else {
        list.push({
          kind: "ITEM",
          id: it.id,
          name: it.name.toUpperCase().slice(0, 9),
          qty: it.qty,
          tier: 0,
          spCost: 0,
          power: 0,
          desc: "Item perlengkapan."
        });
      }
    }

    this.invItems = list;
    if (this.invSel >= this.invItems.length) {
      this.invSel = Math.max(0, this.invItems.length - 1);
    }
    this.invCardScales = this.invItems.map((_, idx) => (idx === this.invSel ? 1 : 0));
    this.updateInventoryTargetScroll();
    this.invScrollX = this.invTargetScrollX;
  }

  updateInventoryTargetScroll() {
    const slotPitch = 64;
    this.invTargetScrollX = this.invSel * slotPitch;
  }

  /* ========================================================================
     TRANSISI FADE TO BLACK UNTUK TIDUR & MENUNGGU SAMPAI SORE
     ======================================================================== */
  startFadeTransition(label, onBlackCallback) {
    if (this.fadeState !== "idle") return;
    this.fadeLabel = label;
    this.fadeState = "out";
    this.fadeAlpha = 0;
    this.fadeHoldTimer = 0.45;
    this.pendingFadeCallback = onBlackCallback;
  }

  /* ========================================================================
     INPUT HANDLER
     ======================================================================== */
  handleInput(type, key) {
    if (type !== "press") return;

    // Blokir semua input saat sedang transisi fade to black
    if (this.fadeState !== "idle") return;

    // Prioritas 1: Story Dialog aktif
    if (this.storyExecutor.isRunning()) {
      this.storyExecutor.handleInput(type, key);
      return;
    }

    // Prioritas 2: Modal Inventory Horizontal Grid
    if (this.activeModal === "inventory") {
      const count = this.invItems.length;
      if (key === "LEFT" && count > 0) {
        this.invSel = (this.invSel - 1 + count) % count;
        this.updateInventoryTargetScroll();
      } else if (key === "RIGHT" && count > 0) {
        this.invSel = (this.invSel + 1) % count;
        this.updateInventoryTargetScroll();
      } else if (key === "B" || key === "A" || key === "SELECT") {
        this.activeModal = null;
        this.msg = this.mainMenu[this.sel].hint;
      }
      return;
    }

    // Prioritas 3: Sub-Menu Activities
    if (this.activeModal === "activities") {
      if (key === "UP") {
        this.subSel = (this.subSel + this.activitiesSubMenu.length - 1) % this.activitiesSubMenu.length;
        this.msg = this.activitiesSubMenu[this.subSel].hint;
      } else if (key === "DOWN") {
        this.subSel = (this.subSel + 1) % this.activitiesSubMenu.length;
        this.msg = this.activitiesSubMenu[this.subSel].hint;
      } else if (key === "B") {
        this.activeModal = null;
        this.msg = this.mainMenu[this.sel].hint;
      } else if (key === "A" || key === "SELECT") {
        this.executeActivityAction(this.activitiesSubMenu[this.subSel].id);
      }
      return;
    }

    // Prioritas 4: Navigasi Menu Utama (Fusion, Inventory, Activities)
    if (key === "UP") {
      this.sel = (this.sel + this.mainMenu.length - 1) % this.mainMenu.length;
      this.msg = this.mainMenu[this.sel].hint;
    } else if (key === "DOWN") {
      this.sel = (this.sel + 1) % this.mainMenu.length;
      this.msg = this.mainMenu[this.sel].hint;
    } else if (key === "B") {
      // Tombol B di menu utama untuk keluar ke MapScene — HANYA boleh malam hari
      
      this.navigateTo("map");
    } else if (key === "A" || key === "SELECT") {
      const choice = this.mainMenu[this.sel];
      this.subSel = 0;

      if (choice.id === "fusion") {
        this.navigateTo("fusion");
        return;
      }

      this.activeModal = choice.id;

      if (choice.id === "inventory") {
        this.buildInventoryGridList();
        this.msg = "[< >] GESER  [B] TUTUP";
      } else if (choice.id === "activities") {
        this.msg = `SISA SKIP BLN INI: ${this.getRemainingMonthlySkips()}x`;
      }
    }
  }

    navigateTo(targetId, meta = null) {
    // Hanya Dungeon yang terkunci di siang hari
    if (targetId === "dungeon" && !this.isNightTime()) {
      this.msg = "DUNGEON HANYA MALAM (19:00)";
      return;
    }

    if (this.bios && typeof this.bios.saveState === "function") {
      this.bios.saveState(0);
    }
    if (typeof window !== "undefined" && window.dispatchEvent) {
      window.dispatchEvent(new CustomEvent("daily:navigate", { detail: { target: targetId, meta } }));
    }
    if (this.onNavigateHandler) {
      this.onNavigateHandler(targetId, meta);
    }
  }

  /* ========================================================================
     EKSEKUSI MENU ACTIVITIES (TIDUR, MENUNGGU SAMPAI SORE, STORY DIALOG)
     ======================================================================== */
  executeActivityAction(actionId) {
    // 1. STORY DIALOG: Mengulang dialog event terakhir
    if (actionId === "replay") {
      const lastStory = this.bios ? this.bios.get("last_triggered_story_entry", null) : null;
      if (lastStory && typeof this.storyExecutor.runStory === "function") {
        this.activeModal = null;
        this.storyExecutor.runStory(lastStory, { isReplay: true });
        return;
      }
      // Fallback jika StoryExecutor memakai checkAndRunForCurrentDate(true)
      if (typeof this.storyExecutor.replayLastStory === "function" && this.storyExecutor.replayLastStory()) {
        this.activeModal = null;
        return;
      }
      this.msg = "BELUM ADA DIALOG EVENT";
      return;
    }

    // Cek batas skip bulanan untuk aksi Tidur & Menunggu Sampai Sore
    const remainingSkips = this.getRemainingMonthlySkips();
    if (remainingSkips <= 0) {
      this.msg = `BATAS SKIP BULAN HABIS (${this.maxMonthlySkips}/${this.maxMonthlySkips})`;
      return;
    }

    // 2. MENUNGGU SAMPAI SORE (menuju 19:00 malam agar bisa buka Map/Dungeon)
    if (actionId === "wait_night") {
      const { hour } = this.player.getTime();
      if (hour >= 19 || hour < 5) {
        this.msg = "SUDAH MALAM! TEKAN [B] KE MAP";
        return;
      }

      // Pastikan tidak ada story hari ini yang belum terbaca sebelum melompat ke malam
      const pendingToday = this._findUpcomingStoryOnOrBeforeNextDay();
      const cal = this.player.getCalendar();
      if (
        pendingToday &&
        pendingToday.date === cal.date &&
        pendingToday.month === cal.month &&
        pendingToday.year === cal.year
      ) {
        this.activeModal = null;
        this.storyExecutor.checkAndRunForCurrentDate();
        return;
      }

      this.activeModal = null;
      this.startFadeTransition("MENUNGGU SORE...", () => {
        this._consumeMonthlySkip();
        this.player.setTime(19, 0);
        if (this.bios && typeof this.bios.saveState === "function") this.bios.saveState(0);
        this.msg = `19:00 MALAM | [B] BUKA MAP`;
      });
      return;
    }

    // 3. TIDUR (ganti hari ke 07:00 pagi +20 HP, tidak boleh melompati jadwal story)
    if (actionId === "sleep") {
      const upcomingStory = this._findUpcomingStoryOnOrBeforeNextDay();
      const cal = this.player.getCalendar();

      // Jika hari ini masih ada story yang belum dijalankan, jalankan dulu sebelum tidur
      if (
        upcomingStory &&
        upcomingStory.date === cal.date &&
        upcomingStory.month === cal.month &&
        upcomingStory.year === cal.year
      ) {
        this.activeModal = null;
        this.storyExecutor.checkAndRunForCurrentDate();
        return;
      }

      this.activeModal = null;
      this.startFadeTransition("TIDUR...", () => {
        this._consumeMonthlySkip();
        const res = this.player.nextDay();
        this.player.setTime(7, 0);
        this.player.heal(20);
        this._recordCurrentDateStoryIfAny();

        if (this.bios && typeof this.bios.saveState === "function") this.bios.saveState(0);

        // Jika besok ada story mendatang, langsung hentikan skip & putar dialognya
        if (this.storyExecutor.checkAndRunForCurrentDate()) {
          return;
        }
        this.msg = `${res.dateString} | SISA SKIP:${this.getRemainingMonthlySkips()}`;
      });
    }
  }

  /* ========================================================================
     UPDATE LOOP
     ======================================================================== */
  update(dt) {
    if (!dt || dt <= 0) return;
    const clampedDt = Math.min(dt, 0.05);
    const now = performance.now() * 0.001;

    // 0. Update Fade to Black untuk Tidur & Menunggu Sampai Sore
    if (this.fadeState === "out") {
      this.fadeAlpha = Math.min(1, this.fadeAlpha + clampedDt * 2.8);
      if (this.fadeAlpha >= 1) {
        this.fadeState = "hold";
        if (this.pendingFadeCallback) {
          const cb = this.pendingFadeCallback;
          this.pendingFadeCallback = null;
          cb();
        }
      }
    } else if (this.fadeState === "hold") {
      this.fadeHoldTimer -= clampedDt;
      if (this.fadeHoldTimer <= 0) {
        this.fadeState = "in";
      }
    } else if (this.fadeState === "in") {
      this.fadeAlpha = Math.max(0, this.fadeAlpha - clampedDt * 2.8);
      if (this.fadeAlpha <= 0) {
        this.fadeState = "idle";
        this.fadeLabel = "";
      }
    }

    // 1. Update Animasi Scale Transisi Menu Utama NDS
    const animSpeed = 1 - Math.exp(-16 * clampedDt);
    for (let i = 0; i < this.mainMenu.length; i++) {
      const targetScale = (i === this.sel && this.activeModal === null) ? 1.0 : 0.0;
      this.menuAnimScales[i] += (targetScale - this.menuAnimScales[i]) * animSpeed;
    }

    // 2. Update Animasi Horizontal Scroll & Perbesaran Kartu Grid Inventory
    if (this.activeModal === "inventory" && this.invItems.length > 0) {
      this.invScrollX += (this.invTargetScrollX - this.invScrollX) * animSpeed;
      for (let i = 0; i < this.invItems.length; i++) {
        const target = i === this.invSel ? 1.0 : 0.0;
        this.invCardScales[i] += (target - this.invCardScales[i]) * animSpeed;
      }
    }

    // 3. Update Story Executor
    this.storyExecutor.update(clampedDt);

    this.render(now);
  }

  render(now) {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const sidebarX = W - 56;

    ctx.clearRect(0, 0, W, H);

    // 1. Background Grid Silver Nintendo DS
    this.drawDSBackground(ctx, W, H);

    // 2. Sidebar Kanan Vertikal ("POLISODIUM 3")
    this.drawRightTitleSidebar(ctx, sidebarX, 0, W - sidebarX, H);

    // 3. Panel Header Melengkung Atas Kiri
    this.drawTopCurvedClockHeader(ctx, 0, 0, sidebarX, 64, now);

    // 4. Menu Utama Kiri (Fusion, Inventory, Activities)
    this.drawMainMenuList(ctx, 14, 76, sidebarX - 18, now);

    // 5. Status Koin IDC + Petunjuk Akses Map Malam di Pojok Kiri Bawah
    this.drawBottomIDCBadge(ctx, 14, H - 24);

    // 6. Info Bar Tipis di Paling Bawah
    this.drawBottomMicroBar(ctx, 0, H - 12, sidebarX, 12);

    // 7. Outer Border
    ctx.strokeStyle = this.PAL.borderDark;
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

    // 8. Overlay Modal (Activities / Horizontal Grid Inventory)
    if (this.activeModal === "activities") {
      const rem = this.getRemainingMonthlySkips();
      this.drawSubMenuModal(
        ctx,
        `ACTIVITIES (SKIP:${rem}/${this.maxMonthlySkips})`,
        this.activitiesSubMenu,
        this.subSel,
        sidebarX
      );
    } else if (this.activeModal === "inventory") {
      this.drawHorizontalGridInventoryModal(ctx, sidebarX);
    }

    // 9. Overlay Dialog Story Otomatis
    this.storyExecutor.renderOverlay(ctx, W, H);

    // 10. Overlay Fade to Black (Tidur / Menunggu Sampai Sore)
    if (this.fadeAlpha > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${this.fadeAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);

      if (this.fadeLabel && this.fadeAlpha > 0.65) {
        ctx.font = this.FONT_8PX;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(255, 255, 255, ${((this.fadeAlpha - 0.65) / 0.35).toFixed(2)})`;
        ctx.fillText(this.fadeLabel, Math.floor(W / 2), Math.floor(H / 2));
      }
    }
  }

  /* ========================================================================
     1. BACKGROUND GRID NINTENDO DS SILVER
     ======================================================================== */
  drawDSBackground(ctx, W, H) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#e6e9ef");
    grad.addColorStop(0.5, "#d8dde6");
    grad.addColorStop(1, "#c7ced9");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    const step = 16;
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        if (((x + y) / step) % 2 === 0) {
          ctx.fillRect(x, y, step, step);
        }
      }
    }

    ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
      ctx.stroke();
    }
  }

  /* ========================================================================
     2. PANEL HEADER MELENGKUNG (JAM BESAR + TANGGAL + INDIKATOR MALAM)
     ======================================================================== */
  drawTopCurvedClockHeader(ctx, x, y, w, h, now) {
    const flatBottomY = y + h - 4;
    const curveStartX = x + Math.floor(w * 0.62);
    const topRightY = y + 10;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, topRightY);
    ctx.quadraticCurveTo(x + w - 26, flatBottomY, curveStartX, flatBottomY);
    ctx.lineTo(x, flatBottomY);
    ctx.closePath();

    const headerGrad = ctx.createLinearGradient(0, y, 0, flatBottomY);
    headerGrad.addColorStop(0, "#ffffff");
    headerGrad.addColorStop(0.55, "#eef1f6");
    headerGrad.addColorStop(1, "#cfd6e2");
    ctx.fillStyle = headerGrad;
    ctx.fill();

    ctx.strokeStyle = this.PAL.borderDark;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x, flatBottomY - 2);
    ctx.lineTo(curveStartX, flatBottomY - 2);
    ctx.quadraticCurveTo(x + w - 27, flatBottomY - 2, x + w - 1, topRightY - 2);
    ctx.strokeStyle = this.PAL.bevelLight;
    ctx.lineWidth = 1;
    ctx.stroke();

    const time = this.player.getTime();
    const hh = String(time.hour).padStart(2, "0");
    const mm = String(time.minute).padStart(2, "0");
    const colon = Math.floor(now * 2) % 2 === 0 ? ":" : " ";

    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    ctx.font = this.FONT_20PX;
    ctx.fillStyle = "#b8c1cf";
    ctx.fillText(`${hh}${colon}${mm}`, x + 11, y + 31);
    ctx.fillStyle = this.PAL.textPrimary;
    ctx.fillText(`${hh}${colon}${mm}`, x + 10, y + 30);

    const cal = this.player.getCalendar();
    const dayStr = this.player.getDayNameShort();
    const monStr = this.player.MONTH_SHORT[cal.month - 1] || "APR";
    const dateStr = String(cal.date).padStart(2, "0");
    const infoX = x + 114;

    ctx.font = this.FONT_8PX;
    ctx.fillStyle = this.PAL.textSecondary;
    ctx.fillText(dayStr, infoX, y + 22);

    ctx.fillStyle = this.PAL.textPrimary;
    ctx.fillText(monStr, infoX, y + 35);

    ctx.font = this.FONT_16PX;
    ctx.fillStyle = "#b8c1cf";
    ctx.fillText(dateStr, infoX + 29, y + 29);
    ctx.fillStyle = this.PAL.textPrimary;
    ctx.fillText(dateStr, infoX + 28, y + 28);

    ctx.font = '6px "Press Start 2P", monospace';
    ctx.fillStyle = this.PAL.textSecondary;
    ctx.fillText(String(cal.year), infoX + 32, y + 43);
    ctx.restore();
  }

  /* ========================================================================
     3. SIDEBAR KANAN VERTIKAL ("POLISODIUM 3")
     ======================================================================== */
  drawRightTitleSidebar(ctx, x, y, w, h) {
    const sideGrad = ctx.createLinearGradient(x, 0, x + w, 0);
    sideGrad.addColorStop(0, "#cfd5df");
    sideGrad.addColorStop(0.25, "#dfe4ec");
    sideGrad.addColorStop(1, "#bcc4d1");
    ctx.fillStyle = sideGrad;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = this.PAL.borderDark;
    ctx.fillRect(x, y, 1, h);
    ctx.fillStyle = this.PAL.bevelLight;
    ctx.fillRect(x + 1, y, 1, h);

    const titleLetters = ["P", "O", "L", "I", "S", "O", "D", "I", "U", "M"];
    ctx.font = this.FONT_8PX;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const centerX = x + Math.floor(w / 2) + 1;
    const startY = 16;
    const letterStep = 12;

    for (let i = 0; i < titleLetters.length; i++) {
      const ly = startY + i * letterStep;
      ctx.fillStyle = this.PAL.bevelLight;
      ctx.fillText(titleLetters[i], centerX + 1, ly + 1);
      ctx.fillStyle = "#333b48";
      ctx.fillText(titleLetters[i], centerX, ly);
    }

    const numY = h - 28;
    ctx.font = this.FONT_24PX;
    ctx.fillStyle = "#8d96a5";
    ctx.fillText("3", centerX + 2, numY + 2);
    ctx.strokeStyle = this.PAL.borderDark;
    ctx.lineWidth = 3;
    ctx.strokeText("3", centerX, numY);
    ctx.fillStyle = "#ffffff";
    ctx.fillText("3", centerX, numY);
  }

  /* ========================================================================
     4. MENU UTAMA KIRI DENGAN ANIMASI PERBESARAN ALA MENU NDS
     ======================================================================== */
  drawMainMenuList(ctx, startX, startY, maxW, now) {
    const rowStep = 22;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    for (let i = 0; i < this.mainMenu.length; i++) {
      const item = this.mainMenu[i];
      const t = this.menuAnimScales[i] || 0;
      const y = startY + i * rowStep;

      const scale = 1.0 + t * 0.36;
      const boxW = Math.round((maxW - 34) + t * 20);
      const boxH = Math.round(13 + t * 5);
      const offsetX = Math.round(t * 4);

      if (t > 0.05) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.78 * t).toFixed(2)})`;
        ctx.fillRect(startX - 4 + offsetX, y - Math.floor(boxH / 2), boxW, boxH);
        ctx.strokeStyle = `rgba(59, 66, 78, ${t.toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(startX - 3.5 + offsetX, y - Math.floor(boxH / 2) + 0.5, boxW - 1, boxH - 1);
      }

      ctx.save();
      ctx.translate(startX + 2 + offsetX, y);
      ctx.scale(scale, scale);

      ctx.font = this.FONT_8PX;
      ctx.fillStyle = this.PAL.bevelLight;
      ctx.fillText(item.label, 1, 1);
      ctx.fillStyle = t > 0.5 ? this.PAL.textPrimary : this.PAL.textSecondary;
      ctx.fillText(item.label, 0, 0);
      ctx.restore();

      if (t > 0.25) {
        ctx.font = this.FONT_8PX;
        const scaledTextW = ctx.measureText(item.label).width * scale;
        const bounce = Math.round(Math.sin(now * 6) * 1.5);
        const triX = startX + offsetX + scaledTextW + 10 + bounce;
        this.drawLeftTriangleCursor(ctx, triX, y, Math.round(6 + t * 4));
      }
    }
  }

  drawLeftTriangleCursor(ctx, tipX, centerY, size) {
    const halfH = Math.floor(size / 2);
    const rightX = tipX + size;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tipX, centerY);
    ctx.lineTo(rightX, centerY - halfH);
    ctx.lineTo(rightX, centerY + halfH);
    ctx.closePath();

    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = this.PAL.borderDark;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  /* ========================================================================
     5. BADGE KOIN & SALDO IDC + TAG MALAM DI KIRI BAWAH
     ======================================================================== */
  drawBottomIDCBadge(ctx, x, y) {
    const radius = 6;
    const cx = x + radius;
    const cy = y;

    ctx.beginPath();
    ctx.arc(cx + 1, cy + 1, radius, 0, Math.PI * 2);
    ctx.fillStyle = this.PAL.bevelShadow;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = this.PAL.coinLight;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = this.PAL.borderDark;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, radius - 2, 0, Math.PI * 2);
    ctx.strokeStyle = this.PAL.coinDark;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = this.FONT_8PX;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    const idcText = `IDC ${this.player.money}`;
    const textX = cx + radius + 6;

    ctx.fillStyle = this.PAL.bevelLight;
    ctx.fillText(idcText, textX + 1, cy + 1);
    ctx.fillStyle = this.PAL.textPrimary;
    ctx.fillText(idcText, textX, cy);

    // Indikator akses Map malam di sisi kanan baris IDC
    if (this.isNightTime()) {
      ctx.font = '6px "Press Start 2P", monospace';
      ctx.fillStyle = this.PAL.textAccent;
      ctx.fillText("[B] MAP", 162, cy);
    }
  }

  /* ========================================================================
     6. STATUS & HINT BAR PALING BAWAH
     ======================================================================== */
  drawBottomMicroBar(ctx, x, y, w, h) {
    ctx.fillStyle = "#bcc4d1";
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = this.PAL.borderDark;
    ctx.fillRect(x, y, w, 1);

    ctx.font = '6px "Press Start 2P", monospace';
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = this.PAL.textPrimary;

    const statStr = `LV.${this.player.level} HP:${this.player.health}/${this.player.basehp}`;
    ctx.fillText(statStr, x + 4, y + 6);

    ctx.textAlign = "right";
    ctx.fillStyle = this.PAL.textSecondary;
    ctx.fillText(this.msg.slice(0, 18), x + w - 4, y + 6);
  }

  /* ========================================================================
     7. SUB-MENU MODAL
     ======================================================================== */
  drawSubMenuModal(ctx, title, items, selectedIdx, areaW) {
    const winW = areaW - 14;
    const winH = 92;
    const winX = Math.floor((areaW - winW) / 2);
    const winY = 68;

    this.drawDSWindowFrame(ctx, winX, winY, winW, winH, title);

    ctx.font = '7px "Press Start 2P", monospace';
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const rowY = winY + 30 + i * 19;
      const isSel = i === selectedIdx;

      if (isSel) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(winX + 6, rowY - 7, winW - 12, 15);
        ctx.strokeStyle = this.PAL.borderDark;
        ctx.strokeRect(winX + 6.5, rowY - 6.5, winW - 13, 14);

        ctx.fillStyle = this.PAL.textPrimary;
        ctx.fillText(it.label, winX + 10, rowY);
        this.drawLeftTriangleCursor(ctx, winX + winW - 18, rowY, 6);
      } else {
        ctx.fillStyle = this.PAL.textSecondary;
        ctx.fillText(it.label, winX + 10, rowY);
      }
    }
  }

  /* ========================================================================
     8. INVENTORY: JEJERAN GRID HORIZONTAL SCROLL + ANIMASI ZOOM KARTU NDS
     ======================================================================== */
  drawHorizontalGridInventoryModal(ctx, areaW) {
    const winW = areaW - 14;
    const winH = 114;
    const winX = Math.floor((areaW - winW) / 2);
    const winY = 58;

    this.drawDSWindowFrame(ctx, winX, winY, winW, winH, "INVENTORY GRID");

    if (this.invItems.length === 0) {
      ctx.font = this.FONT_8PX;
      ctx.fillStyle = this.PAL.textSecondary;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TAS & KARTU KOSONG", winX + Math.floor(winW / 2), winY + 56);
      return;
    }

    const clipX = winX + 4;
    const clipY = winY + 20;
    const clipW = winW - 8;
    const clipH = 66;

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, clipY, clipW, clipH);
    ctx.clip();

    const baseCardW = 54;
    const baseCardH = 52;
    const slotPitch = 64;
    const centerAnchorX = winX + Math.floor(winW / 2);
    const centerAnchorY = clipY + Math.floor(clipH / 2);

    for (let i = 0; i < this.invItems.length; i++) {
      const item = this.invItems[i];
      const zoom = this.invCardScales[i] || 0;
      const relX = i * slotPitch - this.invScrollX;
      const cardCenterX = centerAnchorX + relX;

      if (cardCenterX < clipX - 50 || cardCenterX > clipX + clipW + 50) continue;

      const scale = 0.86 + zoom * 0.24;
      const cw = Math.round(baseCardW * scale);
      const ch = Math.round(baseCardH * scale);
      const cx = Math.round(cardCenterX - cw / 2);
      const cy = Math.round(centerAnchorY - ch / 2 - zoom * 2);

      ctx.fillStyle = zoom > 0.4 ? "rgba(30, 64, 175, 0.25)" : "rgba(34, 39, 48, 0.2)";
      ctx.fillRect(cx + 2, cy + 2, cw, ch);

      ctx.fillStyle = zoom > 0.5 ? "#ffffff" : "#dde2ea";
      ctx.fillRect(cx, cy, cw, ch);

      ctx.strokeStyle = zoom > 0.5 ? this.PAL.textAccent : this.PAL.borderDark;
      ctx.lineWidth = zoom > 0.5 ? 1.5 : 1;
      ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);

      ctx.fillStyle = item.kind === "CARD" ? "#3b424e" : "#6c7687";
      ctx.fillRect(cx + 1, cy + 1, cw - 2, 11);

      ctx.font = '6px "Press Start 2P", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      const badge = item.kind === "CARD" ? `CARD T${item.tier}` : "ITEM";
      ctx.fillText(badge, Math.round(cardCenterX), cy + 7);

      ctx.fillStyle = this.PAL.textPrimary;
      ctx.fillText(item.name.slice(0, 8), Math.round(cardCenterX), cy + Math.floor(ch * 0.52));

      ctx.fillStyle = zoom > 0.5 ? this.PAL.textAccent : this.PAL.textSecondary;
      const footLabel = item.kind === "CARD" ? `x${item.qty} ${item.spCost}SP` : `QTY x${item.qty}`;
      ctx.fillText(footLabel, Math.round(cardCenterX), cy + ch - 8);
    }

    ctx.restore();

    const active = this.invItems[this.invSel];
    if (active) {
      ctx.fillStyle = "#d5dbe5";
      ctx.fillRect(winX + 4, winY + 88, winW - 8, 21);
      ctx.strokeStyle = "#8a94a6";
      ctx.strokeRect(winX + 4.5, winY + 88.5, winW - 9, 20);

      ctx.font = '6px "Press Start 2P", monospace';
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = this.PAL.textPrimary;

      const infoLine = active.kind === "CARD"
        ? `${active.name} | PWR:${active.power} SP:${active.spCost}`
        : `${active.name} | STOK:${active.qty}`;
      ctx.fillText(infoLine.slice(0, 32), winX + 8, winY + 95);

      ctx.fillStyle = this.PAL.textSecondary;
      ctx.fillText(`< ${this.invSel + 1}/${this.invItems.length} >  [B] TUTUP`, winX + 8, winY + 104);
    }
  }

  drawDSWindowFrame(ctx, x, y, w, h, title) {
    ctx.fillStyle = "rgba(34, 39, 48, 0.32)";
    ctx.fillRect(x + 3, y + 3, w, h);

    ctx.fillStyle = "#e8ecf2";
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = this.PAL.borderDark;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    ctx.fillStyle = "#6c7687";
    ctx.fillRect(x + 2, y + 2, w - 4, 15);

    ctx.font = '7px "Press Start 2P", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(title, x + Math.floor(w / 2), y + 10);
  }

  getSourceCanvas() {
    return this.canvas;
  }

  destroy() {}
}
