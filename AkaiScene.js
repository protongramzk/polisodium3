/* ==========================================================================
   AkaiScene.js — Akai Bridge Area (Classic J2ME / Java App Silver & Red UI)
   - Resolusi 288x192 dengan font 8px & 6px "Press Start 2P"
   - Fitur:
     1. Get Random Card -> Mengambil kartu acak dari CardDB (seperti BattleScene)
        dan menyimpannya ke inventory PlayerSystem (type: "CARD")
     2. Get Random Item -> Mendapatkan item koleksi acak khas Akai Bridge
     3. [B] / Softkey Kanan -> Kembali ke MapScene
   ========================================================================== */
import { CARD_LIST } from "./assets/CardDB.js";

export class AkaiScene {
  constructor(bios, playerSystem = null, options = {}) {
    this.bios = bios;
    this.playerSystem = playerSystem;
    this.onBack = typeof options.onBack === "function" ? options.onBack : null;

    this.width = bios?.width || 288;
    this.height = bios?.height || 192;

    this.canvas = document.createElement("canvas");
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;

    this.FONT_8PX = '8px "Press Start 2P", monospace';
    this.FONT_6PX = '6px "Press Start 2P", monospace';

    // Daftar Koleksi Item Acak khas area Akai Bridge
    this.COLLECTIBLE_ITEMS = [
      { id: "akai_red_bolt",     name: "Baut Merah Akai",     rarity: "COMMON" },
      { id: "river_pebble_jade", name: "Batu Giok Sungai",   rarity: "COMMON" },
      { id: "rusty_bridge_coin", name: "Koin Jembatan 2004",  rarity: "UNCOMMON" },
      { id: "akai_lantern_shard",name: "Pecahan Lentera",     rarity: "UNCOMMON" },
      { id: "iron_cable_ring",   name: "Cincin Kabel Besi",   rarity: "RARE" },
      { id: "crimson_bridge_tag",name: "Plakat Merah Akai",   rarity: "RARE" }
    ];

    this.MENU_OPTIONS = [
      {
        id: "GET_CARD",
        label: "Get Random Card",
        desc: "Cari kartu acak di area jembatan"
      },
      {
        id: "GET_ITEM",
        label: "Get Random Item",
        desc: "Kumpulkan barang koleksi acak"
      },
      {
        id: "EXIT",
        label: "Kembali ke Peta",
        desc: "Keluar dari Akai Bridge Area"
      }
    ];

    this.selectedIndex = 0;
    this.animCursorY = 0;
    this.pulseTimer = 0;

    // Dialog Popup ala Java Alert
    this.popup = null; // { title, lines: [], accentColor }
  }

  getSourceCanvas() {
    return this.canvas;
  }

  /* ========================================================================
     INPUT HANDLER (D-PAD + SOFTKEY A/B)
     ======================================================================== */
  handleInput(type, key) {
    if (type !== "press") return;

    // Jika sedang muncul dialog hasil gacha/koleksi
    if (this.popup) {
      if (key === "A" || key === "B" || key === "START") {
        this.popup = null;
      }
      return;
    }

    const count = this.MENU_OPTIONS.length;
    if (key === "UP") {
      this.selectedIndex = (this.selectedIndex - 1 + count) % count;
    } else if (key === "DOWN") {
      this.selectedIndex = (this.selectedIndex + 1) % count;
    } else if (key === "A" || key === "SELECT") {
      this._confirmSelection();
    } else if (key === "B") {
      this._exitScene();
    }
  }

  _confirmSelection() {
    const choice = this.MENU_OPTIONS[this.selectedIndex];
    if (!choice) return;

    if (choice.id === "GET_CARD") {
      this._rollRandomCard();
    } else if (choice.id === "GET_ITEM") {
      this._rollRandomItem();
    } else if (choice.id === "EXIT") {
      this._exitScene();
    }
  }

  _exitScene() {
    if (this.onBack) {
      this.onBack();
    }
  }

  /* ========================================================================
     LOGIKA GET RANDOM CARD (TERINTEGRASI DENGAN CARD_DB & BATTLESCENE)
     ======================================================================== */
  _rollRandomCard() {
    // Filter kartu maksimal Tier 2 agar seimbang dengan sistem drop BattleScene
    const pool = Array.isArray(CARD_LIST) && CARD_LIST.length > 0
      ? CARD_LIST.filter((c) => (c.tier || 1) <= 2)
      : [
          { id: "card_gunting", name: "Gunting", tier: 1 },
          { id: "card_palu",    name: "Palu",    tier: 1 }
        ];

    const picked = pool[Math.floor(Math.random() * pool.length)];

    // Simpan ke inventory sebagai item bertipe CARD (sama persis dengan BattleScene.js)
    if (this.playerSystem && typeof this.playerSystem.addItem === "function") {
      this.playerSystem.addItem(picked.id, 1, {
        name: picked.name,
        type: "CARD"
      });
      // Pencarian menghabiskan waktu 1 jam
      if (typeof this.playerSystem.nextTime === "function") {
        this.playerSystem.nextTime(1, 0);
      }
    } else if (this.bios) {
      const ramData = this.bios.get("player_system_data", { items: {} });
      if (!ramData.items) ramData.items = {};
      if (!ramData.items[picked.id]) {
        ramData.items[picked.id] = { id: picked.id, name: picked.name, type: "CARD", qty: 0 };
      }
      ramData.items[picked.id].qty += 1;
      this.bios.set("player_system_data", ramData);
    }

    this.popup = {
      title: "CARD OBTAINED!",
      lines: [
        `Kartu: ${picked.name.toUpperCase()}`,
        `Tier : ${picked.tier || 1} (+1 Deck)`,
        "Waktu berlalu +1 Jam"
      ]
    };
  }

  /* ========================================================================
     LOGIKA GET RANDOM ITEM (KOLEKSI ACAK)
     ======================================================================== */
  _rollRandomItem() {
    const picked = this.COLLECTIBLE_ITEMS[
      Math.floor(Math.random() * this.COLLECTIBLE_ITEMS.length)
    ];

    if (this.playerSystem && typeof this.playerSystem.addItem === "function") {
      this.playerSystem.addItem(picked.id, 1, {
        name: picked.name,
        type: "COLLECTIBLE"
      });
      if (typeof this.playerSystem.nextTime === "function") {
        this.playerSystem.nextTime(1, 0);
      }
    } else if (this.bios) {
      const ramData = this.bios.get("player_system_data", { items: {} });
      if (!ramData.items) ramData.items = {};
      if (!ramData.items[picked.id]) {
        ramData.items[picked.id] = { id: picked.id, name: picked.name, type: "COLLECTIBLE", qty: 0 };
      }
      ramData.items[picked.id].qty += 1;
      this.bios.set("player_system_data", ramData);
    }

    this.popup = {
      title: "ITEM KOLEKSI!",
      lines: [
        `Item  : ${picked.name}`,
        `Kelas : ${picked.rarity}`,
        "Waktu berlalu +1 Jam"
      ]
    };
  }

  /* ========================================================================
     UPDATE LOOP
     ======================================================================== */
  update(dt) {
    if (!dt || dt <= 0) return;
    const clampedDt = Math.min(dt, 0.05);
    this.pulseTimer += clampedDt * 6;

    const lerp = Math.min(1, clampedDt * 20);
    this.animCursorY += (this.selectedIndex - this.animCursorY) * lerp;

    this.render();
  }

  /* ========================================================================
     RENDER JAVA ME / J2ME UI (SILVER CHROME + CRIMSON RED ACCENT)
     ======================================================================== */
  render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Background Silver Metallic J2ME
    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    bgGrad.addColorStop(0, "#e2e6ec");
    bgGrad.addColorStop(0.5, "#cfd5de");
    bgGrad.addColorStop(1, "#b4bcc8");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Bevel border luar khas aplikasi Java MIDP 2.0
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, this.width - 1, this.height - 1);
    ctx.strokeStyle = "#64748b";
    ctx.strokeRect(1.5, 1.5, this.width - 3, this.height - 3);

    // 2. Top Title Bar (Aksen Merah Crimson J2ME)
    const headerH = 22;
    const headGrad = ctx.createLinearGradient(0, 2, 0, headerH);
    headGrad.addColorStop(0, "#dc2626");
    headGrad.addColorStop(0.5, "#b91c1c");
    headGrad.addColorStop(1, "#7f1d1d");
    ctx.fillStyle = headGrad;
    ctx.fillRect(2, 2, this.width - 4, headerH);

    // Highlight garis atas header
    ctx.fillStyle = "#fca5a5";
    ctx.fillRect(2, 2, this.width - 4, 1);

    // Judul & Jam di Header
    ctx.font = this.FONT_8PX;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("Akai Bridge Area", 8, 13);

    if (this.playerSystem) {
      const timeStr = this.playerSystem.getTimeString();
      ctx.font = this.FONT_6PX;
      const tw = ctx.measureText(timeStr).width;
      ctx.fillStyle = "#fee2e2";
      ctx.fillText(timeStr, this.width - tw - 8, 13);
    }

    // 3. Banner Info Sub-Header (Silver Panel dengan Garis Merah)
    const infoY = 27;
    const infoH = 26;
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(6, infoY, this.width - 12, infoH);
    ctx.strokeStyle = "#94a3b8";
    ctx.strokeRect(6.5, infoY + 0.5, this.width - 13, infoH - 1);

    // Strip aksen merah di kiri panel info
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(6, infoY, 4, infoH);

    ctx.font = this.FONT_6PX;
    ctx.textBaseline = "top";
    ctx.fillStyle = "#1e293b";
    ctx.fillText("JEMBATAN MERAH - DISTRIK AKAI", 15, infoY + 5);
    ctx.fillStyle = "#991b1b";
    const activeDesc = this.MENU_OPTIONS[this.selectedIndex]?.desc || "";
    ctx.fillText(activeDesc, 15, infoY + 15);

    // 4. Daftar Menu Java List (Silver Container + Red Highlight Bar)
    const listX = 6;
    const listY = 58;
    const listW = this.width - 12;
    const rowH = 28;
    const gapY = 5;

    // Sorotan kursor merah yang meluncur halus (Smooth J2ME Highlight)
    const selBoxY = Math.round(listY + this.animCursorY * (rowH + gapY));
    const selGrad = ctx.createLinearGradient(0, selBoxY, 0, selBoxY + rowH);
    selGrad.addColorStop(0, "#ef4444");
    selGrad.addColorStop(1, "#991b1b");

    // Gambar kotak statis tiap menu
    for (let i = 0; i < this.MENU_OPTIONS.length; i++) {
      const ry = listY + i * (rowH + gapY);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(listX, ry, listW, rowH);
      ctx.strokeStyle = "#94a3b8";
      ctx.strokeRect(listX + 0.5, ry + 0.5, listW - 1, rowH - 1);
    }

    // Gambar bar seleksi aktif (Merah + Border Putih)
    ctx.fillStyle = selGrad;
    ctx.fillRect(listX, selBoxY, listW, rowH);
    ctx.strokeStyle = "#7f1d1d";
    ctx.strokeRect(listX + 0.5, selBoxY + 0.5, listW - 1, rowH - 1);
    ctx.fillStyle = "#fca5a5";
    ctx.fillRect(listX + 1, selBoxY + 1, listW - 2, 1);

    // Teks & Ikon Kotak J2ME tiap opsi
    for (let i = 0; i < this.MENU_OPTIONS.length; i++) {
      const opt = this.MENU_OPTIONS[i];
      const ry = listY + i * (rowH + gapY);
      const isSelected = i === this.selectedIndex;

      // Ikon mini khas Java App di sebelah kiri teks
      const iconX = listX + 8;
      const iconY = ry + 7;
      ctx.fillStyle = isSelected ? "#ffffff" : "#b91c1c";
      ctx.fillRect(iconX, iconY, 14, 14);
      ctx.strokeStyle = isSelected ? "#7f1d1d" : "#475569";
      ctx.strokeRect(iconX + 0.5, iconY + 0.5, 13, 13);

      // Simbol inisial ikon (C = Card, I = Item, < = Exit)
      ctx.font = this.FONT_8PX;
      ctx.textBaseline = "middle";
      ctx.fillStyle = isSelected ? "#b91c1c" : "#ffffff";
      const sym = opt.id === "GET_CARD" ? "C" : opt.id === "GET_ITEM" ? "I" : "<";
      ctx.fillText(sym, iconX + 3, iconY + 8);

      // Label opsi utama
      ctx.font = this.FONT_8PX;
      ctx.fillStyle = isSelected ? "#ffffff" : "#1e293b";
      ctx.fillText(opt.label, listX + 28, ry + Math.round(rowH / 2) + 1);
    }

    // 5. Bottom Softkey Bar (Khas Ponsel Java: Kiri = PILIH, Kanan = KEMBALI)
    const softH = 18;
    const softY = this.height - softH - 2;
    const softGrad = ctx.createLinearGradient(0, softY, 0, softY + softH);
    softGrad.addColorStop(0, "#cbd5e1");
    softGrad.addColorStop(1, "#94a3b8");
    ctx.fillStyle = softGrad;
    ctx.fillRect(2, softY, this.width - 4, softH);

    // Garis pemisah merah tipis di atas softkey
    ctx.fillStyle = "#b91c1c";
    ctx.fillRect(2, softY, this.width - 4, 2);

    ctx.font = this.FONT_6PX;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#0f172a";
    ctx.fillText("[A] PILIH", 8, softY + 10);

    const rightSoft = "[B] KEMBALI";
    const rw = ctx.measureText(rightSoft).width;
    ctx.fillText(rightSoft, this.width - rw - 8, softY + 10);

    // 6. Modal Popup Java Alert (jika baru saja mendapat Card/Item)
    if (this.popup) {
      this._renderJavaAlert(ctx);
    }

    ctx.restore();
  }

  _renderJavaAlert(ctx) {
    // Redupkan layar belakang
    ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
    ctx.fillRect(0, 0, this.width, this.height);

    const boxW = 236;
    const boxH = 88;
    const bx = Math.round((this.width - boxW) / 2);
    const by = Math.round((this.height - boxH) / 2);

    // Bodi Popup Silver
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = "#ffffff";
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);
    ctx.strokeStyle = "#334155";
    ctx.strokeRect(bx + 1.5, by + 1.5, boxW - 3, boxH - 3);

    // Header Popup Merah
    ctx.fillStyle = "#b91c1c";
    ctx.fillRect(bx + 2, by + 2, boxW - 4, 18);

    ctx.font = this.FONT_8PX;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(this.popup.title, bx + 8, by + 11);

    // Isi pesan
    ctx.font = this.FONT_6PX;
    ctx.textBaseline = "top";
    ctx.fillStyle = "#0f172a";
    this.popup.lines.forEach((line, idx) => {
      ctx.fillText(line, bx + 10, by + 27 + idx * 13);
    });

    // Tombol OK di bagian bawah popup
    const btnW = 54;
    const btnH = 14;
    const btnX = bx + boxW - btnW - 8;
    const btnY = by + boxH - btnH - 6;
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(btnX, btnY, btnW, btnH);
    ctx.strokeStyle = "#7f1d1d";
    ctx.strokeRect(btnX + 0.5, btnY + 0.5, btnW - 1, btnH - 1);

    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.fillText("[A] OK", btnX + 9, btnY + 7);
  }

  destroy() {}
}
