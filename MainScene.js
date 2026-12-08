/* ==========================================================================
   MainScene.js — Pure 2D Canvas Title, Intro & GBA Name Input Scene ("Polisodium 3")
   - Font: "Press Start 2P", monospace
   - Intro 1: Fade In/Out "Rotvirg Games"
   - Intro 2: Sliding & Tumbukan Impuls Mantul Acak "OSBee ZG" (Skip pakai A)
   - Main Menu: Background Placeholder + Judul "Polisodium 3" (hijau, border putih)
                + "PRESS ANY KEY" berkedip halus
   - Overlay GBA Name Input ("INSERT YOUR NAME"):
                Muncul jika player name masih kosong saat memulai dari Title Screen
   ========================================================================== */

export class MainScene {
  constructor(bios, options = {}) {
    this.bios = bios;
    this.width = bios.width;   // 288
    this.height = bios.height; // 192

    this.canvas = document.createElement("canvas");
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;

    this.onStartHandler = typeof options.onStart === "function" ? options.onStart : null;
    this.getPlayerNameFn = typeof options.getPlayerName === "function" ? options.getPlayerName : null;
    this.onSetPlayerNameFn = typeof options.onSetPlayerName === "function" ? options.onSetPlayerName : null;
    this.bgImage = null;

    // Konfigurasi Grid Karakter ala Game GBA (10 kolom x 4 baris)
    this.nameMaxLen = 10;
    this.nameChars = [];
    this.nameCol = 0;
    this.nameRow = 0;
    this.nameNotice = "";
    this.nameNoticeTimer = 0;

    this.charGrid = [
      ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"],
      ["K", "L", "M", "N", "O", "P", "Q", "R", "S", "T"],
      ["U", "V", "W", "X", "Y", "Z", "-", ".", "!", "?"],
      ["0", "1", "2", "3", "4", "5", "6", "7", "DEL", "OK"]
    ];

    this.resetIntro();
  }

  /* ========================================================================
     PUBLIC API
     ======================================================================== */
  setOnStart(callback) {
    this.onStartHandler = typeof callback === "function" ? callback : null;
  }

  setBackgroundImage(imageSource) {
    this.bgImage = imageSource;
  }

  _hasPlayerName() {
    if (this.getPlayerNameFn) {
      const customName = this.getPlayerNameFn();
      return Boolean(customName && String(customName).trim().length > 0);
    }
    if (this.bios && typeof this.bios.get === "function") {
      const savedName = this.bios.get("player_name", "");
      return Boolean(savedName && String(savedName).trim().length > 0);
    }
    return false;
  }

  _savePlayerName(finalName) {
    const clean = String(finalName || "").trim();
    if (!clean) return;

    if (this.onSetPlayerNameFn) {
      this.onSetPlayerNameFn(clean);
    }
    if (this.bios && typeof this.bios.set === "function") {
      this.bios.set("player_name", clean);
      // Jika state player_system_data sudah ada di RAM, ikut sisipkan nama
      const pState = this.bios.get("player_system_data", null);
      if (pState && typeof pState === "object") {
        pState.name = clean;
        this.bios.set("player_system_data", pState);
      }
      if (typeof this.bios.saveState === "function") {
        this.bios.saveState(0);
      }
    }
  }

  resetIntro() {
    this.state = "INTRO_ROTVIRG"; // INTRO_ROTVIRG -> INTRO_OSBEE -> TITLE -> NAME_INPUT -> STARTING
    this.timer = 0;

    this.rotvirgDuration = 2.6;

    this.osbeeFullText = "OSBee ZG";
    this.osbeeLetters = [];
    this.osbeeHoldAfterSettle = 1.15;
    this.osbeeFadeOut = 0.55;
    this._initOsbeePhysicsLetters();

    this.titleFadeIn = 0;
    this.startFlashTimer = 0;
  }

  /* ========================================================================
     INISIALISASI FISIKA SLIDING & TUMBUKAN HURUF "OSBee ZG"
     ======================================================================== */
  _initOsbeePhysicsLetters() {
    const text = this.osbeeFullText;
    const charStep = 16;
    const totalW = text.length * charStep;
    const startX = Math.round(this.width / 2 - totalW / 2 + charStep / 2);
    const targetY = Math.round(this.height / 2);

    this.osbeeLetters = [];
    let spawnDelay = 0.05;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const tx = startX + i * charStep;
      const ty = targetY;

      if (ch === " ") {
        this.osbeeLetters.push({
          ch,
          isSpace: true,
          x: tx,
          y: ty,
          tx,
          ty,
          vx: 0,
          vy: 0,
          delay: spawnDelay,
          active: true,
          settled: true,
          impacted: true,
          squashX: 1,
          squashY: 1
        });
        spawnDelay += 0.08;
        continue;
      }

      const dir = Math.floor(Math.random() * 4);
      let sx = tx;
      let sy = ty;

      if (dir === 0) {
        sx = this.width + 28 + Math.random() * 24;
        sy = ty + (Math.random() - 0.5) * 14;
      } else if (dir === 1) {
        sx = -28 - Math.random() * 24;
        sy = ty + (Math.random() - 0.5) * 14;
      } else if (dir === 2) {
        sx = tx + (Math.random() - 0.5) * 20;
        sy = -28 - Math.random() * 20;
      } else {
        sx = tx + (Math.random() - 0.5) * 20;
        sy = this.height + 28 + Math.random() * 20;
      }

      this.osbeeLetters.push({
        ch,
        isSpace: false,
        x: sx,
        y: sy,
        tx,
        ty,
        vx: 0,
        vy: 0,
        dir,
        delay: spawnDelay,
        active: false,
        impacted: false,
        squashX: 1,
        squashY: 1
      });

      spawnDelay += 0.14 + Math.random() * 0.08;
    }

    this.osbeeTotalDuration = spawnDelay + 0.95 + this.osbeeHoldAfterSettle + this.osbeeFadeOut;
  }

  _updateOsbeeLetters(dt) {
    for (let i = 0; i < this.osbeeLetters.length; i++) {
      const L = this.osbeeLetters[i];
      if (L.isSpace) continue;

      if (!L.active) {
        if (this.timer >= L.delay) {
          L.active = true;
          const dx = L.tx - L.x;
          const dy = L.ty - L.y;
          const dist = Math.hypot(dx, dy) || 1;
          const slideSpeed = 540;
          L.vx = (dx / dist) * slideSpeed;
          L.vy = (dy / dist) * slideSpeed;
        } else {
          continue;
        }
      }

      if (!L.impacted) {
        L.x += L.vx * dt;
        L.y += L.vy * dt;

        const remX = L.tx - L.x;
        const remY = L.ty - L.y;
        const distToTarget = Math.hypot(remX, remY);

        if (distToTarget <= 10 || (remX * L.vx + remY * L.vy) <= 0) {
          L.impacted = true;

          const bounceImpulse = 135 + Math.random() * 55;
          const invLen = 1 / (Math.hypot(L.vx, L.vy) || 1);
          const dirX = L.vx * invLen;
          const dirY = L.vy * invLen;

          L.vx = -dirX * bounceImpulse;
          L.vy = -dirY * bounceImpulse;

          if (Math.abs(dirX) > Math.abs(dirY)) {
            L.squashX = 0.72;
            L.squashY = 1.26;
          } else {
            L.squashX = 1.26;
            L.squashY = 0.72;
          }

          const leftNeighbor = this.osbeeLetters[i - 1];
          const rightNeighbor = this.osbeeLetters[i + 1];

          if (leftNeighbor && leftNeighbor.active && !leftNeighbor.isSpace) {
            leftNeighbor.vx -= 95 + Math.random() * 35;
            leftNeighbor.vy += (Math.random() - 0.5) * 50;
            leftNeighbor.squashX = 0.82;
            leftNeighbor.squashY = 1.16;
          }
          if (rightNeighbor && rightNeighbor.active && !rightNeighbor.isSpace) {
            rightNeighbor.vx += 95 + Math.random() * 35;
            rightNeighbor.vy += (Math.random() - 0.5) * 50;
            rightNeighbor.squashX = 0.82;
            rightNeighbor.squashY = 1.16;
          }
        }
      } else {
        const stiffness = 175;
        const damping = 12.5;

        const ax = (L.tx - L.x) * stiffness - L.vx * damping;
        const ay = (L.ty - L.y) * stiffness - L.vy * damping;

        L.vx += ax * dt;
        L.vy += ay * dt;
        L.x += L.vx * dt;
        L.y += L.vy * dt;

        const recover = Math.min(1, dt * 16);
        L.squashX += (1 - L.squashX) * recover;
        L.squashY += (1 - L.squashY) * recover;
      }
    }
  }

  skipIntro() {
    if (this.state === "INTRO_ROTVIRG" || this.state === "INTRO_OSBEE") {
      this.state = "TITLE";
      this.titleFadeIn = 1.0;
    }
  }

  triggerStart() {
    if (this.state !== "TITLE") return;

    // Jika belum ada player name, buka overlay GBA Name Input terlebih dahulu
    if (!this._hasPlayerName()) {
      this.state = "NAME_INPUT";
      this.nameChars = [];
      this.nameCol = 0;
      this.nameRow = 0;
      this.nameNotice = "";
      this.nameNoticeTimer = 0;
      return;
    }

    this.state = "STARTING";
    this.startFlashTimer = 0.45;
  }

  _confirmNameInput() {
    const finalName = this.nameChars.join("").trim();
    if (!finalName) {
      this.nameNotice = "NAMA TIDAK BOLEH KOSONG!";
      this.nameNoticeTimer = 1.5;
      return;
    }

    this._savePlayerName(finalName);
    this.state = "STARTING";
    this.startFlashTimer = 0.45;
  }

  /* ========================================================================
     INPUT HANDLER
     ======================================================================== */
  handleInput(type, key) {
    if (type !== "press") return;

    // 1. Fase Intro
    if (this.state === "INTRO_ROTVIRG" || this.state === "INTRO_OSBEE") {
      if (key === "A" || key === "START") {
        this.skipIntro();
      }
      return;
    }

    // 2. Fase Overlay GBA Name Input ("INSERT YOUR NAME")
    if (this.state === "NAME_INPUT") {
      const rows = this.charGrid.length;
      const cols = this.charGrid[0].length;

      if (key === "LEFT") {
        this.nameCol = (this.nameCol - 1 + cols) % cols;
      } else if (key === "RIGHT") {
        this.nameCol = (this.nameCol + 1) % cols;
      } else if (key === "UP") {
        this.nameRow = (this.nameRow - 1 + rows) % rows;
      } else if (key === "DOWN") {
        this.nameRow = (this.nameRow + 1) % rows;
      } else if (key === "B") {
        // Tombol B ala GBA = hapus 1 huruf terakhir
        if (this.nameChars.length > 0) {
          this.nameChars.pop();
        }
      } else if (key === "START") {
        // Tombol START loncat ke tombol OK, atau langsung konfirmasi jika sudah di OK
        if (this.nameRow === 3 && this.nameCol === 9) {
          this._confirmNameInput();
        } else {
          this.nameRow = 3;
          this.nameCol = 9;
        }
      } else if (key === "A") {
        const token = this.charGrid[this.nameRow][this.nameCol];
        if (token === "DEL") {
          if (this.nameChars.length > 0) this.nameChars.pop();
        } else if (token === "OK") {
          this._confirmNameInput();
        } else {
          if (this.nameChars.length < this.nameMaxLen) {
            this.nameChars.push(token);
          } else {
            this.nameNotice = `MAKSIMAL ${this.nameMaxLen} HURUF`;
            this.nameNoticeTimer = 1.2;
          }
        }
      }
      return;
    }

    // 3. Fase Title Screen (PRESS ANY KEY)
    if (this.state === "TITLE" && key) {
      this.triggerStart();
    }
  }

  /* ========================================================================
     UPDATE LOOP
     ======================================================================== */
  update(dt) {
    if (!dt || dt <= 0) return;
    dt = Math.min(dt, 0.05);
    const now = performance.now() * 0.001;

    if (this.nameNoticeTimer > 0) {
      this.nameNoticeTimer = Math.max(0, this.nameNoticeTimer - dt);
      if (this.nameNoticeTimer === 0) this.nameNotice = "";
    }

    if (this.state === "INTRO_ROTVIRG") {
      this.timer += dt;
      if (this.timer >= this.rotvirgDuration) {
        this.state = "INTRO_OSBEE";
        this.timer = 0;
        this._initOsbeePhysicsLetters();
      }
    } else if (this.state === "INTRO_OSBEE") {
      this.timer += dt;
      this._updateOsbeeLetters(dt);

      if (this.timer >= this.osbeeTotalDuration) {
        this.state = "TITLE";
        this.titleFadeIn = 0;
      }
    } else if (this.state === "TITLE") {
      this.titleFadeIn = Math.min(1, this.titleFadeIn + dt * 2.2);
    } else if (this.state === "STARTING") {
      this.startFlashTimer -= dt;
      if (this.startFlashTimer <= 0) {
        this.state = "DONE";
        const playerName = this.bios ? this.bios.get("player_name", "") : "";
        if (typeof window !== "undefined" && window.dispatchEvent) {
          window.dispatchEvent(new CustomEvent("main:start", { detail: { bios: this.bios, playerName } }));
        }
        if (this.onStartHandler) {
          this.onStartHandler(playerName);
        }
      }
    }

    this.render(now);
  }

  /* ========================================================================
     RENDER PIPELINE (PURE 2D CANVAS)
     ======================================================================== */
  render(now) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.state === "INTRO_ROTVIRG") {
      this.renderIntroRotvirg(ctx);
      return;
    }

    if (this.state === "INTRO_OSBEE") {
      this.renderIntroOsbee(ctx);
      return;
    }

    // Render Title Screen sebagai latar belakang
    this.renderTitleScreen(ctx, now);

    // Jika sedang input nama, gambar overlay GBA di atas Title Screen
    if (this.state === "NAME_INPUT") {
      this.renderGBANameInputOverlay(ctx, now);
    }
  }

  /* ------------------------------------------------------------------------
     FASE 1: "Rotvirg Games"
     ------------------------------------------------------------------------ */
  renderIntroRotvirg(ctx) {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, this.width, this.height);

    const t = this.timer;
    const d = this.rotvirgDuration;
    let alpha = 1;
    if (t < 0.65) {
      alpha = t / 0.65;
    } else if (t > d - 0.65) {
      alpha = Math.max(0, (d - t) / 0.65);
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = "#ffffff";
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Rotvirg Games", Math.round(this.width / 2), Math.round(this.height / 2));
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     FASE 2: "OSBee ZG" (Sliding + Impuls Tumbukan Mantul)
     ------------------------------------------------------------------------ */
  renderIntroOsbee(ctx) {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, this.width, this.height);

    let alpha = 1;
    const fadeStart = this.osbeeTotalDuration - this.osbeeFadeOut;
    if (this.timer > fadeStart) {
      alpha = Math.max(0, 1 - (this.timer - fadeStart) / this.osbeeFadeOut);
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '16px "Press Start 2P", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const L of this.osbeeLetters) {
      if (!L.active || L.isSpace) continue;

      ctx.save();
      ctx.translate(Math.round(L.x), Math.round(L.y));
      ctx.scale(L.squashX, L.squashY);

      if (!L.impacted) {
        ctx.fillStyle = "rgba(148, 163, 184, 0.35)";
        ctx.fillText(L.ch, Math.round(-L.vx * 0.015), Math.round(-L.vy * 0.015));
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillText(L.ch, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     FASE 3: MAIN MENU ("Polisodium 3" + PRESS ANY KEY)
     ------------------------------------------------------------------------ */
  renderTitleScreen(ctx, now) {
    this.drawBackgroundPlaceholder(ctx, now);

    const floatY = Math.round(Math.sin(now * 2.4) * 2.5);
    const titleX = Math.round(this.width / 2);
    const titleY = Math.round(this.height * 0.36) + floatY;
    this.drawOutlinedTitle(ctx, "Polisodium 3", titleX, titleY, now);

    const promptY = Math.round(this.height * 0.74);
    const blinkAlpha =
      this.state === "STARTING"
        ? (Math.floor(now * 24) % 2 === 0 ? 1.0 : 0.25)
        : 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(now * 4.2));

    this.drawPressAnyKeyPrompt(ctx, Math.round(this.width / 2), promptY, blinkAlpha);

    if (this.titleFadeIn < 1) {
      ctx.fillStyle = `rgba(0, 0, 0, ${1 - this.titleFadeIn})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  /* ------------------------------------------------------------------------
     FASE 4: OVERLAY INPUT NAMA ALA GBA ("INSERT YOUR NAME")
     ------------------------------------------------------------------------ */
  renderGBANameInputOverlay(ctx, now) {
    const W = this.width;
    const H = this.height;

    // 1. Backdrop gelap semi-transparan di atas Title Screen
    ctx.fillStyle = "rgba(6, 10, 18, 0.82)";
    ctx.fillRect(0, 0, W, H);

    // 2. Window Box GBA Retro Frame
    const boxX = 14;
    const boxY = 12;
    const boxW = W - 28;
    const boxH = H - 24;

    ctx.fillStyle = "#161e2e";
    ctx.fillRect(boxX, boxY, boxW, boxH);

    // Double Border Retro GBA
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 4, boxY + 4, boxW - 8, boxH - 8);

    // 3. Judul Header "INSERT YOUR NAME"
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#facc15";
    ctx.fillText("INSERT YOUR NAME", Math.round(W / 2), boxY + 16);

    // 4. Slot Kotak Nama (10 Slot Huruf + Garis Bawah Berkedip)
    const slotPitch = 14;
    const slotsTotalW = this.nameMaxLen * slotPitch;
    const slotStartX = Math.round(W / 2 - slotsTotalW / 2);
    const slotY = boxY + 38;

    ctx.fillStyle = "#0b111d";
    ctx.fillRect(slotStartX - 6, slotY - 11, slotsTotalW + 12, 20);
    ctx.strokeStyle = "#64748b";
    ctx.strokeRect(slotStartX - 5.5, slotY - 10.5, slotsTotalW + 11, 19);

    const blinkCursor = Math.floor(now * 4) % 2 === 0;
    for (let i = 0; i < this.nameMaxLen; i++) {
      const cx = slotStartX + i * slotPitch + Math.floor(slotPitch / 2);
      const ch = this.nameChars[i] || "";

      if (ch) {
        ctx.fillStyle = "#ffffff";
        ctx.fillText(ch, cx, slotY - 1);
      }

      // Garis underscore tiap slot
      const isCurrentSlot = i === this.nameChars.length;
      ctx.fillStyle = isCurrentSlot && blinkCursor ? "#22c55e" : "#475569";
      ctx.fillRect(cx - 4, slotY + 5, 8, 2);
    }

    // 5. Grid Karakter A B C D E F ... ala Game GBA
    const gridStartX = boxX + 16;
    const gridStartY = boxY + 62;
    const cellW = 23;
    const cellH = 19;

    for (let r = 0; r < this.charGrid.length; r++) {
      for (let c = 0; c < this.charGrid[r].length; c++) {
        const token = this.charGrid[r][c];
        const isSel = r === this.nameRow && c === this.nameCol;

        const isSpecial = token === "DEL" || token === "OK";
        const drawX = gridStartX + c * cellW;
        const drawY = gridStartY + r * cellH;
        const w = isSpecial ? cellW + 2 : cellW - 2;
        const h = cellH - 3;

        if (isSel) {
          ctx.fillStyle = token === "OK" ? "#22c55e" : token === "DEL" ? "#ef4444" : "#facc15";
          ctx.fillRect(drawX - 1, drawY - 1, w + 2, h + 2);
        }

        ctx.fillStyle = isSel ? "#0f172a" : isSpecial ? "#334155" : "#1e293b";
        ctx.fillRect(drawX, drawY, w, h);

        ctx.font = isSpecial ? '6px "Press Start 2P", monospace' : '8px "Press Start 2P", monospace';
        ctx.fillStyle = isSel ? "#ffffff" : token === "OK" ? "#4ade80" : token === "DEL" ? "#f87171" : "#e2e8f0";
        ctx.fillText(token, drawX + Math.floor(w / 2), drawY + Math.floor(h / 2) + 1);
      }
    }

    // 6. Footer Hint / Error Notice
    ctx.font = '6px "Press Start 2P", monospace';
    ctx.textAlign = "center";
    if (this.nameNotice) {
      ctx.fillStyle = "#f87171";
      ctx.fillText(this.nameNotice, Math.round(W / 2), boxY + boxH - 11);
    } else {
      ctx.fillStyle = "#94a3b8";
      ctx.fillText("[A] PILIH  [B] HAPUS  [START] OK", Math.round(W / 2), boxY + boxH - 11);
    }
  }

  /* ========================================================================
     BACKGROUND PLACEHOLDER
     ======================================================================== */
  drawBackgroundPlaceholder(ctx, now) {
    if (this.bgImage) {
      ctx.drawImage(this.bgImage, 0, 0, this.width, this.height);
      return;
    }

    ctx.fillStyle = "#0b1215";
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.strokeStyle = "#16242a";
    ctx.lineWidth = 1;
    const step = 16;
    const shift = Math.floor((now * 8) % step);
    for (let x = -step + shift; x < this.width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, this.height);
      ctx.stroke();
    }
    for (let y = 0; y < this.height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(this.width, y + 0.5);
      ctx.stroke();
    }

    ctx.fillStyle = "#2b424c";
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText("ROTVIRG", this.width - 6, this.height - 6);
  }

  /* ========================================================================
     HELPER: JUDUL "Polisodium 3" (BORDER PUTIH, TEKS HIJAU + KILAU)
     ======================================================================== */
  drawOutlinedTitle(ctx, text, cx, cy, now) {
    ctx.save();
    ctx.font = '16px "Press Start 2P", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillText(text, cx + 2, cy + 4);

    ctx.fillStyle = "#ffffff";
    for (let oy = -2; oy <= 2; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        if (ox === 0 && oy === 0) continue;
        ctx.fillText(text, cx + ox, cy + oy);
      }
    }

    ctx.fillStyle = "#22c55e";
    ctx.fillText(text, cx, cy);

    const textW = ctx.measureText(text).width;
    const sweepCycle = (now * 0.45) % 1.6;
    if (sweepCycle < 1.0) {
      const sweepX = cx - textW / 2 - 20 + sweepCycle * (textW + 40);
      ctx.save();
      ctx.beginPath();
      ctx.rect(sweepX - 8, cy - 12, 16, 24);
      ctx.clip();
      ctx.fillStyle = "#bbf7d0";
      ctx.fillText(text, cx, cy);
      ctx.restore();
    }

    ctx.restore();
  }

  /* ========================================================================
     HELPER: "PRESS ANY KEY" (BERKEDIP HALUS TANPA HILANG)
     ======================================================================== */
  drawPressAnyKeyPrompt(ctx, cx, cy, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    const label = "PRESS ANY KEY";

    ctx.fillStyle = "#000000";
    ctx.fillText(label, cx + 1, cy + 1);

    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, cx, cy);

    ctx.restore();
  }

  getSourceCanvas() {
    return this.canvas;
  }

  destroy() {}
}
