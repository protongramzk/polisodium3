export class MapScene {
  constructor(bios, playerSystem = null, options = {}) {
    this.bios = bios;
    this.player = playerSystem;
    this.onEnterScene = options.onEnterScene || null;
    this.onBack = options.onBack || null;

    this.defaultRoutes = options.routes || {
      akai_bridge: { targetScene: "AkaiScene", spawnLocation: "akai_bridge" },
      diamond_resident: { targetScene: "PasarScene", spawnLocation: "diamond_resident" },
      tasukeru_hospital: { targetScene: "HospitalScene", spawnLocation: "tasukeru_hospital" },
      deep_spirit: { targetScene: "dungeon", dungeonId: "deep_spirit" }
    };

    this.resW = bios?.width || 288;
    this.resH = bios?.height || 192;

    this.canvas = document.createElement("canvas");
    this.canvas.width = this.resW;
    this.canvas.height = this.resH;
    this.ctx = this.canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;

    this.mapStack = [];
    this.mapData = null;
    this.mapImage = null;
    this.imageLoaded = false;

    this.cursorX = 144;
    this.cursorY = 96;
    this.camX = 0;
    this.camY = 0;

    this.selectedIndex = 0;
    this.snapRadius = 18;
    this.cursorSpeed = 140;

    this.heldDirs = { LEFT: false, RIGHT: false, UP: false, DOWN: false };
    this.statusNotice = "";
    this.noticeTimer = 0;

    this.pulseTimer = 0;
    this.fadeAlpha = 1;
    this.fadeState = "in";
    this.pendingAction = null;
  }

  getSourceCanvas() {
    return this.canvas;
  }

  getCurrentHour() {
    return this.player ? this.player.getTime().hour : new Date().getHours();
  }

  getTimeOfDayPhase() {
    const hour = this.getCurrentHour();
    if (hour >= 19 || hour < 5) return "NIGHT";      // Malam gelap (19:00 - 04:59)
    if (hour >= 15 && hour < 19) return "AFTERNOON"; // Sore agak oranye (15:00 - 18:59)
    if (hour >= 6 && hour < 15) return "DAY";        // Siang agak kuning (06:00 - 14:59)
    return "DAWN";                                   // Subuh transisi (05:00 - 05:59)
  }

  isNightTime() {
    return this.getTimeOfDayPhase() === "NIGHT";
  }

  async loadMap(jsonOrPath, imagePath = null, pushHistory = false) {
    if (pushHistory && this.mapData) {
      this.mapStack.push({
        mapData: this.mapData,
        imageSrc: this.mapImage?.src || null,
        selectedIndex: this.selectedIndex
      });
    }

    let data = jsonOrPath;
    if (typeof jsonOrPath === "string") {
      const res = await fetch(jsonOrPath);
      if (!res.ok) throw new Error(`Gagal memuat map JSON: ${jsonOrPath}`);
      data = await res.json();
    }

    this.mapData = data;
    this.resW = data.resolution?.w || 288;
    this.resH = data.resolution?.h || 192;
    this.canvas.width = this.resW;
    this.canvas.height = this.resH;
    this.selectedIndex = 0;

    const finalImageSrc = imagePath || data.image;
    this.imageLoaded = false;

    if (finalImageSrc) {
      await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          this.mapImage = img;
          this.imageLoaded = true;
          resolve();
        };
        img.onerror = () => {
          this.mapImage = null;
          this.imageLoaded = false;
          resolve();
        };
        img.src = finalImageSrc;
      });
    }

    const first = this.mapData.locationsPoint?.[0];
    if (first) {
      this.cursorX = first.x;
      this.cursorY = first.y;
    } else {
      this.cursorX = this.resW / 2;
      this.cursorY = this.resH / 2;
    }
    this._updateCamera(true);

    this.fadeAlpha = 1;
    this.fadeState = "in";
  }

  _formatLabel(point) {
    if (point.id === "deep_spirit") {
      return this.isNightTime() ? "Dungeon" : "Deep Spirit";
    }
    if (point.name && point.name.trim() !== "") return point.name;
    return point.id
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }

  _triggerLocation(point) {
    if (!point || this.fadeState === "out") return;
    const route = this._resolveRoute(point);

    const isDungeonTarget =
      route.targetScene.toLowerCase().includes("dungeon") || point.id === "deep_spirit";

    if (isDungeonTarget && !this.isNightTime()) {
      this.statusNotice = "DEEP SPIRIT BUKA MALAM (19:00)";
      this.noticeTimer = 2.0;
      return;
    }

    // Peringatan singkat bahwa perjalanan memakan waktu 3 jam
    this.statusNotice = "PERJALANAN +3 JAM...";
    this.noticeTimer = 1.2;

    this.fadeState = "out";
    this.pendingAction = async () => {
      // Setiap perjalanan menghabiskan waktu 3 jam
      if (this.player && typeof this.player.nextTime === "function") {
        this.player.nextTime(3, 0);
      }

      if (route.targetMap) {
        await this.loadMap(route.targetMap, route.targetMapImage, true);
      } else if (this.onEnterScene) {
        this.onEnterScene(route.targetScene, {
          locationId: point.id,
          locationName: this._formatLabel(point),
          spawnLocation: route.spawnLocation,
          dungeonId: route.dungeonId,
          travelHours: 3,
          point
        });
      }
    };
  }

  _resolveRoute(point) {
    const id = String(point.id || "").toLowerCase();
    const fallback = this.defaultRoutes[id] || {};

    // Pemetaan eksplisit sesuai aturan lokasi
    let forcedScene = null;
    if (id.includes("akai")) {
      forcedScene = "AkaiScene";
    } else if (id.includes("diamond")) {
      forcedScene = "PasarScene";
    } else if (id.includes("tasukeru")) {
      forcedScene = "HospitalScene";
    }

    return {
      targetMap: point.targetMap || fallback.targetMap || null,
      targetMapImage: point.targetMapImage || fallback.targetMapImage || null,
      targetScene: forcedScene || point.targetScene || fallback.targetScene || "DailyScene",
      spawnLocation: point.spawnLocation || fallback.spawnLocation || point.id,
      dungeonId: point.dungeonId || fallback.dungeonId || point.id
    };
  }

  _goBack() {
    if (this.fadeState === "out") return;

    if (this.mapStack.length > 0) {
      const prev = this.mapStack.pop();
      this.fadeState = "out";
      this.pendingAction = async () => {
        await this.loadMap(prev.mapData, prev.imageSrc, false);
        this.selectedIndex = prev.selectedIndex || 0;
        const pt = this.mapData.locationsPoint?.[this.selectedIndex];
        if (pt) {
          this.cursorX = pt.x;
          this.cursorY = pt.y;
          this._updateCamera(true);
        }
      };
    } else if (this.onBack) {
      this.onBack();
    }
  }

  handleInput(type, key) {
    if (key in this.heldDirs) {
      this.heldDirs[key] = type === "press" || type === "hold";
    }
    if (type !== "press") return;

    const points = this.mapData?.locationsPoint || [];
    if (points.length > 0) {
      if (key === "R") {
        this.selectedIndex = (this.selectedIndex + 1) % points.length;
        this.cursorX = points[this.selectedIndex].x;
        this.cursorY = points[this.selectedIndex].y;
      } else if (key === "L") {
        this.selectedIndex = (this.selectedIndex - 1 + points.length) % points.length;
        this.cursorX = points[this.selectedIndex].x;
        this.cursorY = points[this.selectedIndex].y;
      }
    }

    if (key === "A" || key === "SELECT") {
      if (this.selectedIndex >= 0 && points[this.selectedIndex]) {
        this._triggerLocation(points[this.selectedIndex]);
      }
    } else if (key === "B") {
      this._goBack();
    }
  }

  update(dt) {
    if (!dt || dt <= 0) return;
    const clampedDt = Math.min(dt, 0.05);
    this.pulseTimer += clampedDt * 4;

    if (this.noticeTimer > 0) {
      this.noticeTimer = Math.max(0, this.noticeTimer - clampedDt);
      if (this.noticeTimer === 0) this.statusNotice = "";
    }

    if (this.fadeState === "in") {
      this.fadeAlpha = Math.max(0, this.fadeAlpha - clampedDt * 3);
      if (this.fadeAlpha === 0) this.fadeState = "idle";
    } else if (this.fadeState === "out") {
      this.fadeAlpha = Math.min(1, this.fadeAlpha + clampedDt * 3.5);
      if (this.fadeAlpha >= 1 && this.pendingAction) {
        const act = this.pendingAction;
        this.pendingAction = null;
        act();
      }
      this.render();
      return;
    }

    if (!this.mapData) {
      this.render();
      return;
    }

    const points = this.mapData.locationsPoint || [];
    const maxW = this.imageLoaded ? Math.max(this.resW, this.mapImage.width) : this.resW;
    const maxH = this.imageLoaded ? Math.max(this.resH, this.mapImage.height) : this.resH;

    let dx = 0;
    let dy = 0;
    if (this.heldDirs.LEFT) dx -= 1;
    if (this.heldDirs.RIGHT) dx += 1;
    if (this.heldDirs.UP) dy -= 1;
    if (this.heldDirs.DOWN) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      this.cursorX = Math.max(8, Math.min(maxW - 8, this.cursorX + (dx / len) * this.cursorSpeed * clampedDt));
      this.cursorY = Math.max(8, Math.min(maxH - 8, this.cursorY + (dy / len) * this.cursorSpeed * clampedDt));

      let nearestIdx = -1;
      let nearestDist = this.snapRadius;
      points.forEach((pt, idx) => {
        const d = Math.hypot(pt.x - this.cursorX, pt.y - this.cursorY);
        if (d < nearestDist) {
          nearestDist = d;
          nearestIdx = idx;
        }
      });
      this.selectedIndex = nearestIdx;
    } else if (this.selectedIndex >= 0 && points[this.selectedIndex]) {
      const pt = points[this.selectedIndex];
      this.cursorX += (pt.x - this.cursorX) * Math.min(1, clampedDt * 12);
      this.cursorY += (pt.y - this.cursorY) * Math.min(1, clampedDt * 12);
    }

    this._updateCamera(false, clampedDt);
    this.render();
  }

  _updateCamera(instant = false, dt = 0.016) {
    const mapW = this.imageLoaded ? Math.max(this.resW, this.mapImage.width) : this.resW;
    const mapH = this.imageLoaded ? Math.max(this.resH, this.mapImage.height) : this.resH;

    const targetCamX = Math.max(0, Math.min(mapW - this.resW, this.cursorX - this.resW / 2));
    const targetCamY = Math.max(0, Math.min(mapH - this.resH, this.cursorY - this.resH / 2));

    if (instant) {
      this.camX = targetCamX;
      this.camY = targetCamY;
    } else {
      const lerp = Math.min(1, dt * 8);
      this.camX += (targetCamX - this.camX) * lerp;
      this.camY += (targetCamY - this.camY) * lerp;
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = "#0b1016";
    ctx.fillRect(0, 0, this.resW, this.resH);

    if (!this.mapData) {
      ctx.fillStyle = "#ffffff";
      ctx.font = '8px "Press Start 2P", monospace';
      ctx.fillText("LOADING MAP...", 10, 18);
      ctx.restore();
      return;
    }

    const ox = -Math.round(this.camX);
    const oy = -Math.round(this.camY);

    if (this.imageLoaded && this.mapImage) {
      ctx.drawImage(this.mapImage, ox, oy);
    } else {
      ctx.strokeStyle = "#1c2836";
      ctx.lineWidth = 1;
      for (let x = ox % 16; x < this.resW; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.resH);
        ctx.stroke();
      }
      for (let y = oy % 16; y < this.resH; y += 16) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(this.resW, y);
        ctx.stroke();
      }
    }

    const points = this.mapData.locationsPoint || [];
    const timePhase = this.getTimeOfDayPhase();

    // ======================================================================
    // FILTER SUASANA WAKTU: SIANG KUNING, SORE ORANYE, MALAM GELAP
    // ======================================================================
    if (timePhase === "DAY") {
      // Siang agak kuning cerah (06:00 - 14:59)
      ctx.fillStyle = "rgba(255, 224, 115, 0.20)";
      ctx.fillRect(0, 0, this.resW, this.resH);
    } else if (timePhase === "AFTERNOON") {
      // Sore agak oranye senja (15:00 - 18:59)
      ctx.fillStyle = "rgba(249, 115, 22, 0.32)";
      ctx.fillRect(0, 0, this.resW, this.resH);
    } else if (timePhase === "NIGHT") {
      // Malam gelap (19:00 - 04:59) + Pendar Lampu Pin
      ctx.fillStyle = "rgba(8, 16, 42, 0.62)";
      ctx.fillRect(0, 0, this.resW, this.resH);

      points.forEach((pt) => {
        const sx = Math.round(pt.x + ox);
        const sy = Math.round(pt.y + oy);
        const grad = ctx.createRadialGradient(sx, sy, 1, sx, sy, 16);
        grad.addColorStop(0, "rgba(255, 220, 130, 0.38)");
        grad.addColorStop(1, "rgba(255, 220, 130, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(sx - 16, sy - 16, 32, 32);
      });
    }

    const pulse = Math.sin(this.pulseTimer) * 1.5;

    points.forEach((pt, idx) => {
      const sx = Math.round(pt.x + ox);
      const sy = Math.round(pt.y + oy);
      const isSelected = idx === this.selectedIndex;
      const route = this._resolveRoute(pt);

      if (isSelected) {
        ctx.strokeStyle = route.targetMap ? "#38bdf8" : "#facc15";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy, 7 + pulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = "#000000";
      ctx.fillRect(sx - 4, sy - 4, 8, 8);
      ctx.fillStyle = route.targetMap ? "#38bdf8" : isSelected ? "#facc15" : "#ef4444";
      ctx.fillRect(sx - 3, sy - 3, 6, 6);
    });

    const cx = Math.round(this.cursorX + ox);
    const cy = Math.round(this.cursorY + oy);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 6, cy - 6, 12, 12);

    // ======================================================================
    // LABEL LOKASI FLOATING RINGKAS (TANPA BAR GELAP X Y DI BAWAH)
    // ======================================================================
    const activePt = this.selectedIndex >= 0 ? points[this.selectedIndex] : null;
    ctx.font = '6px "Press Start 2P", monospace';

    if (this.statusNotice) {
      const nw = ctx.measureText(this.statusNotice).width;
      const nx = Math.max(4, Math.min(this.resW - nw - 10, cx - Math.round(nw / 2) - 3));
      const ny = cy - 22 < 4 ? cy + 12 : cy - 22;

      ctx.fillStyle = "rgba(127, 29, 29, 0.92)";
      ctx.fillRect(nx, ny, nw + 6, 12);
      ctx.strokeStyle = "#fca5a5";
      ctx.strokeRect(nx + 0.5, ny + 0.5, nw + 5, 11);

      ctx.fillStyle = "#ffffff";
      ctx.fillText(this.statusNotice, nx + 3, ny + 9);
    } else if (activePt) {
      const label = `${this._formatLabel(activePt)} (+3J)`;
      const lw = ctx.measureText(label).width;
      const lx = Math.max(4, Math.min(this.resW - lw - 10, cx - Math.round(lw / 2) - 3));
      const ly = cy - 22 < 4 ? cy + 12 : cy - 22;

      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(lx, ly, lw + 6, 12);
      ctx.strokeStyle = "#facc15";
      ctx.strokeRect(lx + 0.5, ly + 0.5, lw + 5, 11);

      ctx.fillStyle = "#facc15";
      ctx.fillText(label, lx + 3, ly + 9);
    }

    if (this.fadeAlpha > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${this.fadeAlpha})`;
      ctx.fillRect(0, 0, this.resW, this.resH);
    }

    ctx.restore();
  }

  destroy() {}
}
