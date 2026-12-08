/* ==========================================================================
   FusionScene.js — Card Fusion Menu (2-Section Grayscale UI)
   - Font: 8px "Press Start 2P", monospace | Resolusi: 288 x 192
   - Kiri : Daftar Available Fusion (kartu yang bahannya tersedia di inventory)
   - Kanan: Informasi 2 kartu bahan yang diperlukan + Biaya IDC (= player.baseatk)
   - Flow : Confirm 2x tombol [A] -> Potong IDC, hapus 2 kartu asal, tambah hasil
   ========================================================================== */
import { CARD_DB, getCardById, getCardByName } from "./assets/CardDB.js";

// Daftar Resep Fusion (2 Kartu Asal -> 1 Kartu Hasil)
export const FUSION_RECIPES = [
  { id: "fuse_hot_pipe",     inputs: ["iron_pipe", "lighter"],         output: "hot_iron_pipe" },
  { id: "fuse_220v_shock",   inputs: ["water_bottle", "shock_40v"],    output: "shock_220v" },
  { id: "fuse_thorn_hammer", inputs: ["hammer", "branch"],             output: "thorned_hammer" },
  { id: "fuse_poison_sword", inputs: ["scissor", "gas"],               output: "poisonous_sword" },
  { id: "fuse_laser_heat",   inputs: ["lighter", "gas"],               output: "laser_heat" },
  { id: "fuse_h2o2_foam",    inputs: ["water_bottle", "gas"],          output: "hydrogen_peroxide" },
  { id: "fuse_big_axe",      inputs: ["wood_log", "iron_pipe"],        output: "big_axe" },
  { id: "fuse_shuriken",     inputs: ["scissor", "rock"],              output: "shuriken" },
  { id: "fuse_claw_glove",   inputs: ["scissor", "shoes_throw"],       output: "claw_glove" }
];

export class FusionScene {
  constructor(bios, options = {}) {
    this.bios = bios;
    this.playerSystem = options.playerSystem || null;
    this.width = bios.width;   // 288
    this.height = bios.height; // 192

    this.canvas = document.createElement("canvas");
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;

    this.FONT_8PX = '8px "Press Start 2P", monospace';
    this.onExitHandler = typeof options.onExit === "function" ? options.onExit : null;

    this.selectedIdx = 0;
    this.scrollOffset = 0;
    this.confirmStep = 0; // 0: Browse, 1: Confirm pertama sudah ditekan (tunggu A kedua)
    this.statusBanner = "";
    this.statusTimer = 0;

    this.refreshAvailableFusions();
  }

  setOnExit(cb) {
    this.onExitHandler = typeof cb === "function" ? cb : null;
  }

  /* ========================================================================
     HELPER AKSES INVENTORY & IDC
     ======================================================================== */
  getCardQty(cardId) {
    if (this.playerSystem && typeof this.playerSystem.getItemCount === "function") {
      return this.playerSystem.getItemCount(cardId);
    }
    const ramData = this.bios.get("player_system_data", null);
    return ramData?.items?.[cardId]?.qty || 0;
  }

  getPlayerIDC() {
    if (this.playerSystem && typeof this.playerSystem.getIDC === "function") {
      return this.playerSystem.getIDC();
    }
    return this.bios.get("player_idc", 0);
  }

  getFusionCost() {
    // Biaya IDC sebanyak ATK player saat ini
    if (this.playerSystem) {
      return Math.max(0, Math.round(this.playerSystem.baseatk));
    }
    return Math.max(0, Math.round(this.bios.get("player_atk", 16)));
  }

  /* ========================================================================
     SCAN RESEP FUSION YANG BAHANNYA TERSEDIA DI INVENTORY
     ======================================================================== */
  refreshAvailableFusions() {
    const available = [];

    for (const recipe of FUSION_RECIPES) {
      const [idA, idB] = recipe.inputs;
      const cardA = getCardById(idA);
      const cardB = getCardById(idB);
      const outCard = getCardById(recipe.output);
      if (!cardA || !cardB || !outCard) continue;

      const qtyA = this.getCardQty(idA);
      const qtyB = this.getCardQty(idB);

      // Jika kedua input sama, butuh qty >= 2; jika beda, masing-masing >= 1
      const hasMaterials = idA === idB ? qtyA >= 2 : (qtyA >= 1 && qtyB >= 1);

      if (hasMaterials) {
        available.push({
          ...recipe,
          cardA,
          cardB,
          outCard,
          qtyA,
          qtyB
        });
      }
    }

    this.availableFusions = available;
    if (this.selectedIdx >= this.availableFusions.length) {
      this.selectedIdx = Math.max(0, this.availableFusions.length - 1);
    }
    this.confirmStep = 0;
  }

  /* ========================================================================
     INPUT HANDLER (KONFIRMASI 2X [A])
     ======================================================================== */
  handleInput(type, key) {
    if (type !== "press") return;

    const total = this.availableFusions.length;

    if (key === "UP") {
      if (total > 0) {
        this.selectedIdx = (this.selectedIdx - 1 + total) % total;
        this.confirmStep = 0;
      }
    } else if (key === "DOWN") {
      if (total > 0) {
        this.selectedIdx = (this.selectedIdx + 1) % total;
        this.confirmStep = 0;
      }
    } else if (key === "B") {
      if (this.confirmStep === 1) {
        // Batalkan konfirmasi pertama
        this.confirmStep = 0;
      } else if (this.onExitHandler) {
        this.onExitHandler();
      }
    } else if (key === "A") {
      if (total === 0) return;

      const selected = this.availableFusions[this.selectedIdx];
      const cost = this.getFusionCost();
      const idc = this.getPlayerIDC();

      if (idc < cost) {
        this.statusBanner = `IDC KURANG! BUTUH ${cost}`;
        this.statusTimer = 1.6;
        this.confirmStep = 0;
        return;
      }

      if (this.confirmStep === 0) {
        // Konfirmasi pertama
        this.confirmStep = 1;
      } else if (this.confirmStep === 1) {
        // Konfirmasi kedua -> Eksekusi Fusion!
        this.executeFusion(selected, cost);
      }
    }
  }

  executeFusion(recipe, cost) {
    const [idA, idB] = recipe.inputs;
    const outCard = recipe.outCard;

    if (this.playerSystem) {
      // 1. Bayar IDC sebanyak ATK
      if (!this.playerSystem.subIDC(cost)) {
        this.statusBanner = "GAGAL BAYAR IDC!";
        this.statusTimer = 1.5;
        this.confirmStep = 0;
        return;
      }

      // 2. Remove 2 kartu asal dari inventory
      this.playerSystem.removeItem(idA, 1);
      this.playerSystem.removeItem(idB, 1);

      // 3. Masukkan kartu hasil ke inventory
      this.playerSystem.addItem(outCard.id, 1, {
        name: outCard.name,
        type: "CARD"
      });
    } else {
      // Fallback langsung via BIOS RAM
      const curIdc = this.bios.get("player_idc", 0);
      if (curIdc < cost) return;
      this.bios.set("player_idc", curIdc - cost);

      const ramData = this.bios.get("player_system_data", { items: {} });
      if (ramData.items[idA]) {
        ramData.items[idA].qty -= 1;
        if (ramData.items[idA].qty <= 0) delete ramData.items[idA];
      }
      if (ramData.items[idB]) {
        ramData.items[idB].qty -= 1;
        if (ramData.items[idB].qty <= 0) delete ramData.items[idB];
      }
      if (!ramData.items[outCard.id]) {
        ramData.items[outCard.id] = { id: outCard.id, name: outCard.name, type: "CARD", qty: 0 };
      }
      ramData.items[outCard.id].qty += 1;
      ramData.money = curIdc - cost;
      this.bios.set("player_system_data", ramData);
    }

    this.statusBanner = `DAPAT ${outCard.shortName}!`;
    this.statusTimer = 1.8;
    this.confirmStep = 0;
    this.refreshAvailableFusions();
  }

  /* ========================================================================
     UPDATE & RENDER (2 SECTION: KIRI AVAILABLE FUSION, KANAN 2 KARTU BAHAN)
     ======================================================================== */
  update(dt) {
    if (this.statusTimer > 0) {
      this.statusTimer = Math.max(0, this.statusTimer - (dt || 0.016));
      if (this.statusTimer === 0) this.statusBanner = "";
    }
    this.render(this.ctx);
  }

  render(ctx) {
    ctx.fillStyle = "#1f1f1f";
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.font = this.FONT_8PX;
    ctx.textBaseline = "top";

    // --- HEADER BAR ---
    ctx.fillStyle = "#333333";
    ctx.fillRect(0, 0, this.width, 20);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 19, this.width, 1);

    ctx.fillStyle = "#ffffff";
    ctx.fillText("CARD FUSION", 6, 6);

    const idcText = `IDC:${this.getPlayerIDC()}`;
    ctx.fillText(idcText, this.width - idcText.length * 8 - 6, 6);

    // --- LAYOUT 2 SECTION ---
    const topY = 24;
    const bodyH = 142;
    const leftX = 4;
    const leftW = 136;
    const rightX = 144;
    const rightW = 140;

    // ======================================================================
    // SECTION KIRI: AVAILABLE FUSION
    // ======================================================================
    ctx.fillStyle = "#2b2b2b";
    ctx.fillRect(leftX, topY, leftW, bodyH);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(leftX + 0.5, topY + 0.5, leftW - 1, bodyH - 1);

    ctx.fillStyle = "#ffffff";
    ctx.fillText("AVAILABLE FUSION", leftX + 4, topY + 5);
    ctx.fillStyle = "#808080";
    ctx.fillRect(leftX + 2, topY + 16, leftW - 4, 1);

    if (this.availableFusions.length === 0) {
      ctx.fillStyle = "#a3a3a3";
      ctx.fillText("Nothing", leftX + 8, topY + 32);
      ctx.fillText("Available", leftX + 8, topY + 46);
    } else {
      const visibleItems = 6;
      if (this.selectedIdx < this.scrollOffset) {
        this.scrollOffset = this.selectedIdx;
      } else if (this.selectedIdx >= this.scrollOffset + visibleItems) {
        this.scrollOffset = this.selectedIdx - visibleItems + 1;
      }

      for (let i = 0; i < visibleItems; i++) {
        const idx = this.scrollOffset + i;
        if (idx >= this.availableFusions.length) break;

        const item = this.availableFusions[idx];
        const rowY = topY + 21 + i * 19;
        const isSel = idx === this.selectedIdx;

        ctx.fillStyle = isSel ? "#666666" : "#242424";
        ctx.fillRect(leftX + 4, rowY, leftW - 8, 17);

        if (isSel) {
          ctx.strokeStyle = "#ffffff";
          ctx.strokeRect(leftX + 4.5, rowY + 0.5, leftW - 9, 16);
        }

        ctx.fillStyle = "#ffffff";
        const prefix = isSel ? ">" : " ";
        ctx.fillText(`${prefix}${item.outCard.shortName}`, leftX + 7, rowY + 5);
      }
    }

    // ======================================================================
    // SECTION KANAN: INFORMASI 2 KARTU YANG DIPERLUKAN & BIAYA IDC
    // ======================================================================
    ctx.fillStyle = "#2b2b2b";
    ctx.fillRect(rightX, topY, rightW, bodyH);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(rightX + 0.5, topY + 0.5, rightW - 1, bodyH - 1);

    ctx.fillStyle = "#ffffff";
    ctx.fillText("Recipe (2)", rightX + 5, topY + 5);
    ctx.fillStyle = "#808080";
    ctx.fillRect(rightX + 2, topY + 16, rightW - 4, 1);

    const active = this.availableFusions[this.selectedIdx];
    const cost = this.getFusionCost();

    if (active) {
      // Kartu 1
      ctx.fillStyle = "#3a3a3a";
      ctx.fillRect(rightX + 5, topY + 22, rightW - 10, 28);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(`1.${active.cardA.shortName}`, rightX + 8, topY + 26);
      ctx.fillStyle = "#cccccc";
      ctx.fillText(`STOCK: ${active.qtyA} -1`, rightX + 8, topY + 38);

      // Simbol +
      ctx.fillStyle = "#ffffff";
      ctx.fillText("+", rightX + Math.floor(rightW / 2) - 4, topY + 53);

      // Kartu 2
      ctx.fillStyle = "#3a3a3a";
      ctx.fillRect(rightX + 5, topY + 64, rightW - 10, 28);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(`2.${active.cardB.shortName}`, rightX + 8, topY + 68);
      ctx.fillStyle = "#cccccc";
      ctx.fillText(`STOCK: ${active.qtyB} -1`, rightX + 8, topY + 80);

      // Hasil & Biaya IDC (= ATK)
      ctx.fillStyle = "#808080";
      ctx.fillRect(rightX + 4, topY + 97, rightW - 8, 1);

      ctx.fillStyle = "#ffffff";
      ctx.fillText(`Result : Tier ${active.outCard.tier} PWR:${active.outCard.power}`, rightX + 5, topY + 103);

      const canPay = this.getPlayerIDC() >= cost;
      ctx.fillStyle = canPay ? "#ffffff" : "#999999";
      ctx.fillText(`COST :${cost} IDC`, rightX + 5, topY + 116);
      ctx.fillStyle = "#b3b3b3";
        } else {
      ctx.fillStyle = "#8c8c8c";
      ctx.fillText("RECIPE", rightX + 8, topY + 32);
    }

    // --- FOOTER / KONFIRMASI 2X [A] ---
    const footY = 170;
    ctx.fillStyle = "#333333";
    ctx.fillRect(0, footY, this.width, 22);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, footY, this.width, 1);

    if (this.statusBanner) {
      ctx.fillStyle = "#ffffff";
      ctx.fillText(this.statusBanner, 6, footY + 7);
    } else if (this.confirmStep === 1 && active) {
      ctx.fillStyle = "#ffffff";
      ctx.fillText(`TEKAN [A] LAGI: -${cost} IDC`, 6, footY + 7);
    } else {
      ctx.fillStyle = "#e5e5e5";
      ctx.fillText("[A] FUSION  [B] KELUAR", 6, footY + 7);
    }
  }

  getSourceCanvas() {
    return this.canvas;
  }

  destroy() {}
}
