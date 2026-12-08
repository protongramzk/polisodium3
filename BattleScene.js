/* ==========================================================================
   BattleScene.js — First-Person Turn-Based Battle Scene (Card Inventory + SP)
   - Pure Grayscale HUD (Abu-abu Background, Putih Teks, Tanpa Emoji)
   - Font: 8px "Press Start 2P", monospace
   - Fitur:
     1. Nama player dinamis & nama monster/kartu lengkap + label "Level"
     2. Menu Utama -> Submenu (Attack, Card Skill, Defense, Run)
     3. Animasi transisi kursor halus (smooth lerp)
     4. Defense (Blok dengan chance) & Run Away (Kabur dari battle)
     5. Auto Battle toggle dengan tombol SELECT
     6. Drop Card random berdasar (Monster MaxHP + Floor), maks Tier 2 + EXP
   ========================================================================== */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { CARD_DB, CARD_LIST, getCardById, getCardByName } from "./assets/CardDB.js";

export class BattleScene {
  constructor(bios, options = {}) {
    this.bios = bios;
    this.playerSystem = options.playerSystem || null;
    this.width = bios.width;   // 288
    this.height = bios.height; // 192

    this.compositeCanvas = document.createElement("canvas");
    this.compositeCanvas.width = this.width;
    this.compositeCanvas.height = this.height;
    this.ctx = this.compositeCanvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;

    this.glCanvas = document.createElement("canvas");
    this.glCanvas.width = this.width;
    this.glCanvas.height = this.height;

    this.FONT_8PX = '8px "Press Start 2P", monospace';
    this.FONT_6PX = '6px "Press Start 2P", monospace';

    // Database Base Stat Monster (Nama lengkap)
    this.MONSTER_DB = {
      golden_papuyu:  { label: "GOLDEN PAPUYU",  baseHp: 26, baseAtk: 7  },
      greenopti:      { label: "GREENOPTI",      baseHp: 24, baseAtk: 8  },
      eviligh:        { label: "EVILIGH",        baseHp: 30, baseAtk: 10 },
      diapollo:       { label: "DIAPOLLO",       baseHp: 34, baseAtk: 11 },
      crossfoot:      { label: "CROSSFOOT",      baseHp: 38, baseAtk: 12 },
      haunted_jukung: { label: "HAUNTED JUKUNG", baseHp: 44, baseAtk: 13 },
      rossopti:       { label: "ROSSOPTI",       baseHp: 40, baseAtk: 14 },
      vat:            { label: "VAT",            baseHp: 48, baseAtk: 15 },
      fishnet:        { label: "FISHNET",        baseHp: 52, baseAtk: 16 },
      beringree:      { label: "BERINGREE",      baseHp: 62, baseAtk: 18 }
    };

    // Menu Utama
    this.MAIN_MENU_ITEMS = [
      { id: "ATTACK",     label: "Attack" },
      { id: "CARD_SKILL", label: "Card Skill" },
      { id: "DEFENSE",    label: "Defense" },
      { id: "RUN",        label: "Run" }
    ];

    this.BASIC_ATTACK_SP_COST = 3;
    this.DEFENSE_BLOCK_CHANCE = 0.75; // 75% peluang blok penuh

    this.textureLoader = new THREE.TextureLoader();
    this.textureCache = new Map();
    this.onBattleEndHandler = typeof options.onBattleEnd === "function" ? options.onBattleEnd : null;

    this.setupThree();

    const initialId = options.monsterId || "golden_papuyu";
    const initialFloor = options.floor || this.bios.get("dungeon_floor", 1);
    this.startBattle(initialId, initialFloor);
  }

  /* ========================================================================
     PUBLIC API
     ======================================================================== */
  setOnBattleEnd(callback) {
    this.onBattleEndHandler = typeof callback === "function" ? callback : null;
  }

  startBattle(monsterId, floor = 1) {
    this.monsterId = monsterId;
    this.floorNum = Math.max(1, floor);

    // State Menu & Submenu + Animasi Kursor
    this.menuLayer = "MAIN"; // "MAIN" | "CARD_SUBMENU"
    this.mainMenuIdx = 0;
    this.cardMenuIdx = 0;
    this.cardScrollOffset = 0;

    // Posisi visual kursor (untuk animasi lerp halus)
    this.animMainCursorIdx = 0;
    this.animCardCursorRow = 0;

    // Auto Battle State
    this.autoBattle = false;
    this.autoThinkTimer = 0;

    // Status Defense giliran aktif
    this.isDefending = false;

    // 1. Pemetaan Stat Monster
    const template = this.MONSTER_DB[monsterId] || {
      label: String(monsterId).toUpperCase().replace(/_/g, " "),
      baseHp: 28 + this.floorNum * 4,
      baseAtk: 7 + this.floorNum * 2
    };

    const floorMappedHp = template.baseHp + (this.floorNum - 1) * 4;
    const floorMappedAtk = template.baseAtk + (this.floorNum - 1) * 2;

    const randHpFactor = (0.75 + Math.random() * 0.5) * 0.7 * this.floorNum;
    const randAtkFactor = (0.75 + Math.random() * 0.5) * 0.7 * this.floorNum;

    const maxHp = Math.max(10, Math.round(floorMappedHp * randHpFactor));
    const atk = Math.max(3, Math.round(floorMappedAtk * randAtkFactor));

    this.enemy = {
      id: monsterId,
      name: template.label,
      floor: this.floorNum,
      maxHp,
      hp: maxHp,
      displayHp: maxHp,
      atk
    };

    // 2. Stat Player + Nama Dinamis
    const pMaxHp = this.playerSystem ? this.playerSystem.basehp : this.bios.get("player_max_hp", 100);
    const pHp = this.playerSystem ? this.playerSystem.health : this.bios.get("player_hp", pMaxHp);
    const pAtk = this.playerSystem ? this.playerSystem.baseatk : this.bios.get("player_atk", 16);
    const pLevel = this.playerSystem ? this.playerSystem.level : this.bios.get("player_level", 1);

    const pMaxSp = this.bios.get("player_max_sp", 20 + (pLevel - 1) * 4);
    const pSp = this.bios.get("player_sp", pMaxSp);

    const rawName =
      this.playerSystem?.name ||
      this.playerSystem?.state?.name ||
      this.bios?.get("player_name", "") ||
      "PLAYER";
    const playerName = String(rawName).trim() || "PLAYER";

    this.player = {
      name: playerName,
      level: pLevel,
      maxHp: pMaxHp,
      hp: Math.max(1, pHp),
      displayHp: Math.max(1, pHp),
      maxSp: pMaxSp,
      sp: Math.max(0, Math.min(pMaxSp, pSp)),
      atk: pAtk
    };

    // 3. Scan Inventory berwujud Card untuk Submenu Card Skill
    this.refreshCardSubmenu();

    // 4. Pasang Sprite Monster
    this.setMonsterSprite(monsterId);

    // 5. State Turn-Based & Reward Log
    this.state = "INTRO"; // INTRO -> PLAYER_SELECT -> PLAYER_ACT -> ENEMY_ACT -> VICTORY | DEFEAT | ESCAPED
    this.stateTimer = 0.85;
    this.messageLines = [`${this.enemy.name} MUNCUL!`];
    this.victorySummaryLines = [];
    this.victoryPage = 0;

    this.hitFlashTimer = 0;
    this.screenShakeTimer = 0;
    this.enemyLunge = 0;
  }

  /* ========================================================================
     1. SCAN INVENTORY BERWUJUD CARD
     ======================================================================== */
  scanCardInventory() {
    const foundCards = [];

    if (this.playerSystem && this.playerSystem.state && this.playerSystem.state.items) {
      for (const item of Object.values(this.playerSystem.state.items)) {
        if (!item || item.qty <= 0) continue;
        const dbCard = getCardById(item.id) || getCardByName(item.name);
        if (item.type === "CARD" || dbCard) {
          const cardObj = dbCard || {
            id: item.id,
            name: item.name,
            tier: 1,
            attackAttempt: 2,
            power: 1.0,
            accuracy: 0.95,
            critRate: 0.1
          };
          foundCards.push({
            ...cardObj,
            qty: item.qty,
            source: "ITEM"
          });
        }
      }
    }

    const ramData = this.bios.get("player_system_data", null);
    if (foundCards.length === 0 && ramData && ramData.items) {
      for (const item of Object.values(ramData.items)) {
        if (!item || item.qty <= 0) continue;
        const dbCard = getCardById(item.id) || getCardByName(item.name);
        if (item.type === "CARD" || dbCard) {
          const cardObj = dbCard || {
            id: item.id,
            name: item.name,
            tier: 1,
            attackAttempt: 2,
            power: 1.0,
            accuracy: 0.95,
            critRate: 0.1
          };
          foundCards.push({
            ...cardObj,
            qty: item.qty,
            source: "RAM_ITEM"
          });
        }
      }
    }

    return foundCards;
  }

  consumeCardFromInventory(card) {
    if (!card) return;
    if (this.playerSystem && typeof this.playerSystem.removeItem === "function") {
      this.playerSystem.removeItem(card.id, 1);
    } else {
      const ramData = this.bios.get("player_system_data", null);
      if (ramData && ramData.items && ramData.items[card.id]) {
        ramData.items[card.id].qty -= 1;
        if (ramData.items[card.id].qty <= 0) delete ramData.items[card.id];
        this.bios.set("player_system_data", ramData);
      }
    }
  }

  refreshCardSubmenu() {
    const cards = this.scanCardInventory();
    this.cardActions = cards.map((c) => ({
      kind: "CARD",
      id: c.id,
      label: c.name,
      qty: c.qty,
      spCost: c.attackAttempt ?? 2,
      power: c.power ?? 1.0,
      hits: c.hits ?? 1,
      accuracy: c.accuracy ?? 0.95,
      critRate: c.critRate ?? 0.15,
      effect: c.effect || null,
      rawCard: c
    }));

    if (this.cardMenuIdx >= this.cardActions.length) {
      this.cardMenuIdx = Math.max(0, this.cardActions.length - 1);
    }
    if (this.cardActions.length === 0 && this.menuLayer === "CARD_SUBMENU") {
      this.menuLayer = "MAIN";
    }
  }

  /* ========================================================================
     SETUP 3D FPS ARENA
     ======================================================================== */
  setupThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.glCanvas,
      antialias: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03060c);
    this.scene.fog = new THREE.FogExp2(0x040812, 0.085);

    this.camera = new THREE.PerspectiveCamera(60, this.width / this.height, 0.08, 40);
    this.camera.position.set(0, 0.72, 1.45);
    this.camera.lookAt(0, 0.56, -0.6);
    this.scene.add(this.camera);

    const hemi = new THREE.HemisphereLight(0x213559, 0x3b2616, 0.55);
    this.scene.add(hemi);

    this.flashlight = new THREE.SpotLight(0xfff0d4, 24.0, 14.0, Math.PI * 0.28, 0.55, 1.4);
    this.flashlight.position.set(0, -0.05, 0);
    this.flashTarget = new THREE.Object3D();
    this.flashTarget.position.set(0, -0.25, -4);
    this.camera.add(this.flashlight, this.flashTarget);
    this.flashlight.target = this.flashTarget;

    const groundGeo = new THREE.PlaneGeometry(3.2, 16, 8, 16);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.92 });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.y = 0.08;
    this.scene.add(groundMesh);

    const waterGeo = new THREE.PlaneGeometry(28, 28);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x16110b, roughness: 0.15, metalness: 0.65 });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = -0.14;
    this.scene.add(waterMesh);

    const monsterGeo = new THREE.PlaneGeometry(1.05, 1.05);
    this.monsterMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      alphaTest: 0.1,
      side: THREE.DoubleSide,
      fog: false
    });
    this.monsterMesh = new THREE.Mesh(monsterGeo, this.monsterMat);
    this.monsterMesh.position.set(0, 0.62, -0.45);
    this.scene.add(this.monsterMesh);
  }

  setMonsterSprite(monsterId) {
    if (this.textureCache.has(monsterId)) {
      this.monsterMat.map = this.textureCache.get(monsterId);
      this.monsterMat.needsUpdate = true;
      return;
    }

    const fallbackCanvas = document.createElement("canvas");
    fallbackCanvas.width = 48;
    fallbackCanvas.height = 48;
    const fg = fallbackCanvas.getContext("2d");
    fg.fillStyle = "#888888";
    fg.fillRect(10, 8, 28, 32);
    fg.fillStyle = "#ffffff";
    fg.fillRect(15, 16, 5, 5);
    fg.fillRect(28, 16, 5, 5);
    const fallbackTex = new THREE.CanvasTexture(fallbackCanvas);
    fallbackTex.magFilter = THREE.NearestFilter;
    fallbackTex.minFilter = THREE.NearestFilter;
    this.monsterMat.map = fallbackTex;
    this.monsterMat.needsUpdate = true;

    this.textureLoader.load(`assets/monsters/${monsterId}.png`, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      this.textureCache.set(monsterId, tex);
      this.monsterMat.map = tex;
      this.monsterMat.needsUpdate = true;
    });
  }

  /* ========================================================================
     INPUT HANDLER (MAIN MENU -> SUBMENU & AUTO BATTLE)
     ======================================================================== */
  handleInput(type, key) {
    if (type !== "press") return;

    // Toggle Auto Battle kapan saja selama battle berlangsung
    if (key === "SELECT" && this.state !== "VICTORY" && this.state !== "DEFEAT" && this.state !== "ESCAPED") {
      this.autoBattle = !this.autoBattle;
      this.autoThinkTimer = 0.28;
      return;
    }

    // Jika sedang Auto Battle aktif, tekan B untuk mematikannya
    if (this.autoBattle && key === "B") {
      this.autoBattle = false;
      return;
    }

    if (this.state === "PLAYER_SELECT" && !this.autoBattle) {
      if (this.menuLayer === "MAIN") {
        // Grid 2x2 Menu Utama:
        // [0: Attack]     [1: Card Skill]
        // [2: Defense]    [3: Run]
        if (key === "LEFT" || key === "RIGHT") {
          this.mainMenuIdx ^= 1;
        } else if (key === "UP" || key === "DOWN") {
          this.mainMenuIdx ^= 2;
        } else if (key === "A") {
          this.handleMainMenuConfirm();
        }
      } else if (this.menuLayer === "CARD_SUBMENU") {
        const count = this.cardActions.length;
        if (key === "B") {
          // Kembali dari Submenu ke Menu Utama
          this.menuLayer = "MAIN";
        } else if (count > 0 && (key === "DOWN" || key === "RIGHT")) {
          this.cardMenuIdx = (this.cardMenuIdx + 1) % count;
        } else if (count > 0 && (key === "UP" || key === "LEFT")) {
          this.cardMenuIdx = (this.cardMenuIdx - 1 + count) % count;
        } else if (count > 0 && key === "A") {
          this.executeCardSkill(this.cardActions[this.cardMenuIdx]);
        }
      }
    } else if (this.state === "VICTORY") {
      if (key === "A" || key === "B") {
        if (this.victoryPage === 0 && this.victorySummaryLines.length > 0) {
          this.victoryPage = 1;
          this.messageLines = this.victorySummaryLines;
        } else {
          this.finishBattle("WIN");
        }
      }
    } else if (this.state === "DEFEAT") {
      if (key === "A" || key === "B") {
        this.finishBattle("LOSE");
      }
    } else if (this.state === "ESCAPED") {
      if (key === "A" || key === "B") {
        this.finishBattle("WIN");
      }
    }
  }

  handleMainMenuConfirm() {
    const selected = this.MAIN_MENU_ITEMS[this.mainMenuIdx];
    if (!selected) return;

    if (selected.id === "ATTACK") {
      this.executeBasicAttack();
    } else if (selected.id === "CARD_SKILL") {
      this.refreshCardSubmenu();
      if (this.cardActions.length === 0) {
        this.messageLines = ["TIDAK ADA CARD SKILL", "DI INVENTORY!"];
        this.state = "PLAYER_ACT";
        this.stateTimer = 0.9;
        // Tetap giliran player setelah pesan selesai
        this.keepPlayerTurnAfterMsg = true;
      } else {
        this.menuLayer = "CARD_SUBMENU";
        this.cardMenuIdx = 0;
        this.cardScrollOffset = 0;
        this.animCardCursorRow = 0;
      }
    } else if (selected.id === "DEFENSE") {
      this.executeDefense();
    } else if (selected.id === "RUN") {
      this.executeRunAway();
    }
  }

  /* ========================================================================
     AUTO BATTLE AI LOGIC
     ======================================================================== */
  runAutoBattleDecision() {
    this.refreshCardSubmenu();
    this.menuLayer = "MAIN";

    // 1. Jika HP kritis (< 35%) dan punya kartu heal yang SP-nya cukup
    const hpRatio = this.player.hp / Math.max(1, this.player.maxHp);
    if (hpRatio < 0.35) {
      const healCard = this.cardActions.find(
        (c) => this.player.sp >= c.spCost && (c.effect?.selfHeal || c.effect?.healPct)
      );
      if (healCard) {
        this.mainMenuIdx = 1;
        this.executeCardSkill(healCard);
        return;
      }
      // Jika tidak ada kartu heal dan SP menipis, Defense agar aman
      if (this.player.sp < this.BASIC_ATTACK_SP_COST && Math.random() < 0.65) {
        this.mainMenuIdx = 2;
        this.executeDefense();
        return;
      }
    }

    // 2. Pilih Card Skill terbaik yang SP-nya mencukupi
    const usableCards = this.cardActions
      .filter((c) => this.player.sp >= c.spCost && c.power > 0)
      .sort((a, b) => b.power * (b.hits || 1) - a.power * (a.hits || 1));

    if (usableCards.length > 0) {
      this.mainMenuIdx = 1;
      this.executeCardSkill(usableCards[0]);
      return;
    }

    // 3. Jika SP habis dan HP rendah, sesekali Defense; sisanya Attack biasa
    if (this.player.sp < this.BASIC_ATTACK_SP_COST && hpRatio < 0.5 && Math.random() < 0.5) {
      this.mainMenuIdx = 2;
      this.executeDefense();
      return;
    }

    this.mainMenuIdx = 0;
    this.executeBasicAttack();
  }

  /* ========================================================================
     EKSEKUSI AKSI: ATTACK, CARD SKILL, DEFENSE, RUN AWAY
     ======================================================================== */
  executeBasicAttack() {
    this.isDefending = false;
    const spCost = this.BASIC_ATTACK_SP_COST;
    const basicAction = {
      kind: "BASIC_ATTACK",
      label: "Attack",
      spCost,
      power: 0.85,
      accuracy: 0.95,
      critRate: 0.12
    };

    if (this.player.sp >= spCost) {
      this.player.sp -= spCost;
      this.bios.set("player_sp", this.player.sp);
      this.performPlayerHit(basicAction, `ATTACK! (-${spCost} SP)`);
    } else {
      const hpPenalty = spCost * 2;
      this.player.sp = 0;
      this.player.hp = Math.max(1, this.player.hp - hpPenalty);
      this.syncPlayerHpToSystem(this.player.hp);
      this.screenShakeTimer = 0.18;
      this.performPlayerHit(basicAction, `ATTACK! (-${hpPenalty} HP)`);
    }
  }

  executeCardSkill(action) {
    if (!action) return;
    this.isDefending = false;
    const spCost = action.spCost;

    if (this.player.sp < spCost) {
      this.messageLines = ["SP TIDAK CUKUP!", `BUTUH ${spCost} SP`];
      this.state = "PLAYER_ACT";
      this.stateTimer = 0.85;
      this.keepPlayerTurnAfterMsg = true;
      return;
    }

    this.player.sp -= spCost;
    this.bios.set("player_sp", this.player.sp);
    this.consumeCardFromInventory(action.rawCard);
    this.refreshCardSubmenu();
    this.menuLayer = "MAIN";

    this.performPlayerHit(action, `CARD: ${action.label.toUpperCase()}!`);
  }

  executeDefense() {
    this.isDefending = true;
    this.menuLayer = "MAIN";
    // Pulihkan +1 SP ringan saat bertahan
    this.player.sp = Math.min(this.player.maxSp, this.player.sp + 1);
    this.bios.set("player_sp", this.player.sp);

    this.messageLines = [
      `${this.player.name} BERTAHAN!`,
      `PELUANG BLOK ${Math.round(this.DEFENSE_BLOCK_CHANCE * 100)}% (+1 SP)`
    ];
    this.state = "PLAYER_ACT";
    this.stateTimer = 1.05;
  }

  executeRunAway() {
    this.isDefending = false;
    this.menuLayer = "MAIN";

    // Peluang kabur dasar 65% + bonus selisih level terhadap floor
    const escapeChance = Math.min(0.92, Math.max(0.35, 0.65 + (this.player.level - this.floorNum) * 0.06));
    if (Math.random() < escapeChance) {
      this.autoBattle = false;
      this.state = "ESCAPED";
      this.messageLines = [`${this.player.name} BERHASIL KABUR!`, "KEMBALI KE DUNGEON..."];
    } else {
      this.messageLines = ["GAGAL KABUR!", `${this.enemy.name} MENGHADANG!`];
      this.state = "PLAYER_ACT";
      this.stateTimer = 1.05;
    }
  }

  performPlayerHit(action, headerMsg) {
    if (action.effect?.selfHeal) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + action.effect.selfHeal);
      this.syncPlayerHpToSystem(this.player.hp);
    }
    if (action.effect?.healPct) {
      const healAmt = Math.round(this.player.maxHp * action.effect.healPct);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
      this.syncPlayerHpToSystem(this.player.hp);
    }

    if (action.power <= 0) {
      this.messageLines = [headerMsg, "EFEK AKTIF!"];
      this.state = "PLAYER_ACT";
      this.stateTimer = 1.05;
      return;
    }

    const hitChance = action.accuracy ?? 0.95;
    if (Math.random() > hitChance) {
      this.messageLines = [headerMsg, "SERANGAN MELESET!"];
      this.state = "PLAYER_ACT";
      this.stateTimer = 1.05;
      return;
    }

    const hits = action.hits || 1;
    let totalDamage = 0;
    let isCrit = false;

    for (let h = 0; h < hits; h++) {
      const variance = 0.9 + Math.random() * 0.2;
      const crit = Math.random() < (action.critRate || 0.12);
      if (crit) isCrit = true;
      const mult = crit ? 1.5 : 1.0;
      totalDamage += Math.max(1, Math.round(this.player.atk * action.power * variance * mult));
    }

    this.enemy.hp = Math.max(0, this.enemy.hp - totalDamage);
    this.hitFlashTimer = 0.28;

    const critTag = isCrit ? " CRITICAL!" : "";
    this.messageLines = [headerMsg, `-${totalDamage} HP${critTag}`];
    this.state = "PLAYER_ACT";
    this.stateTimer = 1.05;
  }

  executeEnemyTurn() {
    const variance = 0.85 + Math.random() * 0.3;
    const rawDamage = Math.max(1, Math.round(this.enemy.atk * variance));

    this.enemyLunge = 1.0;

    // Cek status Defense (Blok dengan chance)
    if (this.isDefending) {
      this.isDefending = false;
      if (Math.random() < this.DEFENSE_BLOCK_CHANCE) {
        // Blok sukses sempurna!
        this.messageLines = [`${this.enemy.name} SERANG!`, "BLOK BERHASIL! 0 DAMAGE"];
        this.state = "ENEMY_ACT";
        this.stateTimer = 1.05;
        return;
      } else {
        // Blok kurang sempurna -> kurangi 35% damage
        const reducedDamage = Math.max(1, Math.round(rawDamage * 0.65));
        this.player.hp = Math.max(0, this.player.hp - reducedDamage);
        this.syncPlayerHpToSystem(this.player.hp);
        this.screenShakeTimer = 0.2;
        this.messageLines = ["BLOK TEMBUS!", `-${reducedDamage} HP (TERTAHAN)`];
        this.state = "ENEMY_ACT";
        this.stateTimer = 1.05;
        return;
      }
    }

    this.player.hp = Math.max(0, this.player.hp - rawDamage);
    this.syncPlayerHpToSystem(this.player.hp);
    this.screenShakeTimer = 0.26;
    this.messageLines = [`${this.enemy.name} SERANG!`, `-${rawDamage} HP`];
    this.state = "ENEMY_ACT";
    this.stateTimer = 1.05;
  }

  syncPlayerHpToSystem(hpVal) {
    this.bios.set("player_hp", hpVal);
    if (this.playerSystem && typeof this.playerSystem.setHealth === "function") {
      this.playerSystem.setHealth(hpVal);
    }
  }

  /* ========================================================================
     VICTORY REWARDS: DROP CARD (MAX TIER 2) & EXP LEVEL UP
     ======================================================================== */
  handleVictoryRewards() {
    this.autoBattle = false;
    const lines = [];

    const expGained = Math.max(12, Math.round(this.enemy.maxHp * 0.65 + this.floorNum * 10));
    let levelResult = null;

    if (this.playerSystem && typeof this.playerSystem.addExp === "function") {
      levelResult = this.playerSystem.addExp(expGained);
      this.player.level = levelResult.level;
      this.player.maxHp = levelResult.basehp;
      this.player.atk = levelResult.baseatk;
      if (levelResult.leveledUp) {
        this.player.hp = levelResult.basehp;
        this.player.maxSp += 4 * levelResult.levelsGained;
        this.player.sp = this.player.maxSp;
        this.bios.set("player_max_sp", this.player.maxSp);
        this.bios.set("player_sp", this.player.sp);
      }
    } else {
      const curExp = this.bios.get("player_exp", 0) + expGained;
      let curLvl = this.bios.get("player_level", 1);
      const nextReq = Math.round(50 * Math.pow(curLvl, 1.5));
      if (curExp >= nextReq) {
        curLvl += 1;
        this.bios.set("player_level", curLvl);
        this.bios.set("player_exp", curExp - nextReq);
        levelResult = { leveledUp: true, level: curLvl };
      } else {
        this.bios.set("player_exp", curExp);
        levelResult = { leveledUp: false, level: curLvl };
      }
    }

    lines.push(`+${expGained} EXP`);
    if (levelResult && levelResult.leveledUp) {
      lines.push(`LEVEL UP! Level ${levelResult.level}`);
    }

    // Drop Card Random berdasarkan (Monster MaxHP + Floor), MAX TIER 2
    const powerScore = this.enemy.maxHp + this.floorNum;
    const dropChance = Math.min(0.95, 0.65 + powerScore * 0.002);

    if (Math.random() < dropChance) {
      const tier2Prob = Math.min(0.75, Math.max(0.10, (powerScore - 25) / 90));
      const chosenTier = Math.random() < tier2Prob ? 2 : 1;
      const eligiblePool = CARD_LIST.filter((c) => c.tier === chosenTier && c.tier <= 2);

      if (eligiblePool.length > 0) {
        const droppedCard = eligiblePool[Math.floor(Math.random() * eligiblePool.length)];
        this.grantCardToInventory(droppedCard);
        lines.push(`DROP: ${droppedCard.name.toUpperCase()} [Tier ${droppedCard.tier}]`);
      }
    } else {
      lines.push("TIDAK ADA DROP CARD");
    }

    this.victorySummaryLines = lines;
    this.victoryPage = 0;
  }

  grantCardToInventory(card) {
    if (this.playerSystem && typeof this.playerSystem.addItem === "function") {
      this.playerSystem.addItem(card.id, 1, {
        name: card.name,
        type: "CARD"
      });
    } else {
      const ramData = this.bios.get("player_system_data", { items: {} });
      if (!ramData.items) ramData.items = {};
      if (!ramData.items[card.id]) {
        ramData.items[card.id] = { id: card.id, name: card.name, type: "CARD", qty: 0 };
      }
      ramData.items[card.id].qty += 1;
      this.bios.set("player_system_data", ramData);
    }
  }

  finishBattle(outcome) {
    this.autoBattle = false;
    if (this.onBattleEndHandler) {
      this.onBattleEndHandler({
        outcome,
        monsterId: this.enemy.id,
        floor: this.floorNum,
        playerHp: this.player.hp,
        playerSp: this.player.sp
      });
    }
  }

  /* ========================================================================
     UPDATE LOOP
     ======================================================================== */
  update(dt) {
    if (!dt || dt <= 0) return;
    dt = Math.min(dt, 0.033);
    const now = performance.now() * 0.001;

    // Smooth HP bar interpolation
    this.enemy.displayHp += (this.enemy.hp - this.enemy.displayHp) * Math.min(1, dt * 10);
    this.player.displayHp += (this.player.hp - this.player.displayHp) * Math.min(1, dt * 10);

    // Smooth Cursor Interpolation (Transisi animasi perpindahan kursor)
    const targetMainCol = this.mainMenuIdx % 2;
    const targetMainRow = Math.floor(this.mainMenuIdx / 2);
    if (this.animMainCol === undefined) {
      this.animMainCol = targetMainCol;
      this.animMainRow = targetMainRow;
    }
    const cursorLerp = Math.min(1, dt * 22);
    this.animMainCol += (targetMainCol - this.animMainCol) * cursorLerp;
    this.animMainRow += (targetMainRow - this.animMainRow) * cursorLerp;

    const visibleRows = 2;
    if (this.cardMenuIdx < this.cardScrollOffset) {
      this.cardScrollOffset = this.cardMenuIdx;
    } else if (this.cardMenuIdx >= this.cardScrollOffset + visibleRows) {
      this.cardScrollOffset = this.cardMenuIdx - visibleRows + 1;
    }
    const targetCardRow = this.cardMenuIdx - this.cardScrollOffset;
    this.animCardCursorRow += (targetCardRow - this.animCardCursorRow) * cursorLerp;

    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.screenShakeTimer > 0) this.screenShakeTimer = Math.max(0, this.screenShakeTimer - dt);
    if (this.enemyLunge > 0) this.enemyLunge = Math.max(0, this.enemyLunge - dt * 3.5);

    if (this.stateTimer > 0) {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        if (this.state === "INTRO") {
          this.state = "PLAYER_SELECT";
          this.autoThinkTimer = 0.35;
        } else if (this.state === "PLAYER_ACT") {
          if (this.keepPlayerTurnAfterMsg) {
            this.keepPlayerTurnAfterMsg = false;
            this.state = "PLAYER_SELECT";
            this.autoThinkTimer = 0.35;
          } else if (this.enemy.hp <= 0) {
            this.state = "VICTORY";
            this.messageLines = [`${this.enemy.name} KALAH!`];
            this.handleVictoryRewards();
          } else {
            this.executeEnemyTurn();
          }
        } else if (this.state === "ENEMY_ACT") {
          if (this.player.hp <= 0) {
            this.autoBattle = false;
            this.state = "DEFEAT";
            this.messageLines = [`${this.player.name} PINGSAN!`];
          } else {
            this.state = "PLAYER_SELECT";
            this.autoThinkTimer = 0.35;
          }
        }
      }
    }

    // Eksekusi otomatis saat Auto Battle aktif
    if (this.state === "PLAYER_SELECT" && this.autoBattle) {
      this.autoThinkTimer -= dt;
      if (this.autoThinkTimer <= 0) {
        this.runAutoBattleDecision();
      }
    }

    const idleFloat = Math.sin(now * 3.2) * 0.025;
    const shakeX = this.hitFlashTimer > 0 ? Math.sin(now * 55) * 0.06 : 0;
    const lungeZ = Math.sin(this.enemyLunge * Math.PI) * 0.55;
    this.monsterMesh.position.set(shakeX, 0.62 + idleFloat, -0.45 + lungeZ);

    if (this.hitFlashTimer > 0) {
      this.monsterMat.color.setHex(0x888888);
    } else if (this.state === "VICTORY") {
      this.monsterMesh.position.y -= 0.15;
      this.monsterMat.color.setHex(0x555555);
    } else {
      this.monsterMat.color.setHex(0xffffff);
    }

    const camShakeX = this.screenShakeTimer > 0 ? (Math.random() - 0.5) * 0.06 : 0;
    const camShakeY = this.screenShakeTimer > 0 ? (Math.random() - 0.5) * 0.06 : 0;
    this.camera.position.set(camShakeX, 0.72 + camShakeY, 1.45);
    this.camera.lookAt(0, 0.56, -0.6);

    this.renderer.render(this.scene, this.camera);
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.ctx.drawImage(this.glCanvas, 0, 0);
    this.drawGrayscaleHUD(this.ctx, now);
  }

  /* ========================================================================
     PURE GRAYSCALE HUD (8PX PRESS START 2P, NO EMOJI)
     ======================================================================== */
  drawGrayscaleHUD(ctx, now) {
    ctx.font = this.FONT_8PX;
    this.drawEnemyStatBox(ctx, 6, 8, 152, 36);
    this.drawAutoBattleBadge(ctx, now);
    this.drawPlayerStatBox(ctx, this.width - 156, 84, 150, 48);
    this.drawBottomCommandWindow(ctx, now);
  }

  drawAutoBattleBadge(ctx, now) {
    const bx = this.width - 96;
    const by = 8;
    const bw = 90;
    const bh = 16;

    ctx.save();
    ctx.fillStyle = this.autoBattle ? "rgba(85, 85, 85, 0.95)" : "rgba(34, 34, 34, 0.85)";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = this.autoBattle ? "#ffffff" : "#808080";
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    ctx.font = this.FONT_6PX;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (this.autoBattle) {
      const blink = Math.floor(now * 6) % 2 === 0;
      ctx.fillStyle = blink ? "#ffffff" : "#cccccc";
      ctx.fillText("AUTO BATTLE: ON", bx + bw / 2, by + bh / 2);
    } else {
      ctx.fillStyle = "#b3b3b3";
      ctx.fillText("[SELECT] AUTO", bx + bw / 2, by + bh / 2);
    }
    ctx.restore();
  }

  drawEnemyStatBox(ctx, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = "rgba(42, 42, 42, 0.92)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w - 8, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "top";
    // Nama monster lengkap tanpa dipotong singkat
    ctx.fillText(this.enemy.name, Math.round(x + 5), Math.round(y + 5));

    this.drawHpBar(ctx, x + 5, y + 16, w - 16, 6, this.enemy.displayHp, this.enemy.maxHp);

    ctx.fillStyle = "#e5e5e5";
    ctx.fillText(`HP ${Math.ceil(this.enemy.displayHp)}/${this.enemy.maxHp}`, Math.round(x + 5), Math.round(y + 25));

    ctx.font = this.FONT_6PX;
    ctx.fillStyle = "#cccccc";
    ctx.fillText(`Floor ${this.enemy.floor}`, Math.round(x + w - 54), Math.round(y + 26));
    ctx.restore();
  }

  drawPlayerStatBox(ctx, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = "rgba(42, 42, 42, 0.92)";
    ctx.beginPath();
    ctx.moveTo(x + 8, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "top";
    // Nama player lengkap + kata "Level" penuh (bukan "L")
    const headerText = `${this.player.name} Level ${this.player.level}`;
    ctx.fillText(headerText, Math.round(x + 11), Math.round(y + 5));

    this.drawHpBar(ctx, x + 11, y + 16, w - 18, 6, this.player.displayHp, this.player.maxHp);

    ctx.fillStyle = "#e5e5e5";
    ctx.fillText(`HP:${Math.ceil(this.player.displayHp)}/${this.player.maxHp}`, Math.round(x + 11), Math.round(y + 25));
    ctx.fillStyle = "#cccccc";
    ctx.fillText(`SP:${this.player.sp}/${this.player.maxSp}`, Math.round(x + 11), Math.round(y + 36));
    ctx.restore();
  }

  drawHpBar(ctx, x, y, w, h, curHp, maxHp) {
    const ratio = Math.max(0, Math.min(1, curHp / Math.max(1, maxHp)));
    ctx.fillStyle = "#1f1f1f";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = ratio <= 0.25 ? "#a3a3a3" : "#ffffff";
    ctx.fillRect(x + 1, y + 1, Math.round((w - 2) * ratio), h - 2);
    ctx.strokeStyle = "#d4d4d4";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  drawBottomCommandWindow(ctx, now) {
    const winH = 56;
    const winY = this.height - winH;

    ctx.fillStyle = "rgba(38, 38, 38, 0.96)";
    ctx.fillRect(0, winY, this.width, winH);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, winY, this.width, 2);
    ctx.fillStyle = "#8c8c8c";
    ctx.fillRect(0, winY + 2, this.width, 1);

    ctx.font = this.FONT_8PX;

    if (this.state === "PLAYER_SELECT" && !this.autoBattle) {
      if (this.menuLayer === "MAIN") {
        this.drawMainCommandGrid(ctx, winY, now);
      } else {
        this.drawCardSkillSubmenu(ctx, winY, now);
      }
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "top";
      for (let i = 0; i < this.messageLines.length; i++) {
        ctx.fillText(this.messageLines[i], 8, Math.round(winY + 9 + i * 13));
      }

      if (this.autoBattle && this.state === "PLAYER_SELECT") {
        ctx.font = this.FONT_6PX;
        ctx.fillStyle = "#cccccc";
        ctx.fillText("AUTO BATTLE MEMILIH AKSI... [B] STOP", 8, Math.round(winY + 42));
      } else if (this.state === "VICTORY" || this.state === "DEFEAT" || this.state === "ESCAPED") {
        ctx.fillStyle = "#e5e5e5";
        ctx.fillText("[A] LANJUT", Math.round(this.width - 92), Math.round(winY + 42));
      }
    }
  }

  /* ========================================================================
     MENU UTAMA (2x2 GRID + ANIMASI PERPINDAHAN KURSOR)
     ======================================================================== */
  drawMainCommandGrid(ctx, winY, now) {
    // Panel Kiri: Detail opsi yang sedang disorot
    const activeItem = this.MAIN_MENU_ITEMS[this.mainMenuIdx];
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "top";
    ctx.fillText("COMMAND", 6, Math.round(winY + 7));

    ctx.font = this.FONT_6PX;
    if (activeItem.id === "ATTACK") {
      if (this.player.sp >= this.BASIC_ATTACK_SP_COST) {
        ctx.fillStyle = "#e5e5e5";
        ctx.fillText(`BIAYA: ${this.BASIC_ATTACK_SP_COST} SP`, 6, Math.round(winY + 21));
        ctx.fillStyle = "#b3b3b3";
        ctx.fillText("SERANGAN BIASA", 6, Math.round(winY + 32));
      } else {
        ctx.fillStyle = "#ffffff";
        ctx.fillText(`BIAYA: ${this.BASIC_ATTACK_SP_COST * 2} HP`, 6, Math.round(winY + 21));
        ctx.fillStyle = "#b3b3b3";
        ctx.fillText("SP HABIS (HP)", 6, Math.round(winY + 32));
      }
    } else if (activeItem.id === "CARD_SKILL") {
      ctx.fillStyle = "#e5e5e5";
      ctx.fillText(`DECK: ${this.cardActions.length} CARD`, 6, Math.round(winY + 21));
      ctx.fillStyle = "#b3b3b3";
      ctx.fillText("PILIH KARTU", 6, Math.round(winY + 32));
    } else if (activeItem.id === "DEFENSE") {
      ctx.fillStyle = "#e5e5e5";
      ctx.fillText(`BLOK: ${Math.round(this.DEFENSE_BLOCK_CHANCE * 100)}%`, 6, Math.round(winY + 21));
      ctx.fillStyle = "#b3b3b3";
      ctx.fillText("PULIH +1 SP", 6, Math.round(winY + 32));
    } else if (activeItem.id === "RUN") {
      ctx.fillStyle = "#e5e5e5";
      ctx.fillText("KABUR DARI", 6, Math.round(winY + 21));
      ctx.fillStyle = "#b3b3b3";
      ctx.fillText("PERTARUNGAN", 6, Math.round(winY + 32));
    }

    // Panel Kanan: 4 Tombol Menu Utama (2 kolom x 2 baris)
    const gridX = 96;
    const gridY = winY + 7;
    const cellW = 90;
    const cellH = 20;
    const gapX = 4;
    const gapY = 4;

    // 1. Gambar kotak statis untuk semua 4 opsi
    for (let i = 0; i < this.MAIN_MENU_ITEMS.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = gridX + col * (cellW + gapX);
      const by = gridY + row * (cellH + gapY);

      ctx.fillStyle = "#2b2b2b";
      ctx.fillRect(bx, by, cellW, cellH);
      ctx.strokeStyle = "#737373";
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, cellW - 1, cellH - 1);
    }

    // 2. Gambar kotak kursor aktif yang meluncur mulus (animated cursor box)
    const cursorX = Math.round(gridX + this.animMainCol * (cellW + gapX));
    const cursorY = Math.round(gridY + this.animMainRow * (cellH + gapY));
    ctx.fillStyle = "#666666";
    ctx.fillRect(cursorX, cursorY, cellW, cellH);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cursorX + 0.5, cursorY + 0.5, cellW - 1, cellH - 1);

    // 3. Gambar teks & panah kursor yang ikut beranimasi
    ctx.font = this.FONT_8PX;
    ctx.textBaseline = "middle";
    const arrowBob = Math.round(Math.sin(now * 10) * 1.2);

    for (let i = 0; i < this.MAIN_MENU_ITEMS.length; i++) {
      const item = this.MAIN_MENU_ITEMS[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = gridX + col * (cellW + gapX);
      const by = gridY + row * (cellH + gapY);
      const isSel = i === this.mainMenuIdx;

      ctx.fillStyle = isSel ? "#ffffff" : "#d4d4d4";
      ctx.fillText(item.label, bx + 13, Math.round(by + cellH / 2));
    }

    // Panah ">" meluncur sesuai posisi animasi kursor
    ctx.fillStyle = "#ffffff";
    ctx.fillText(">", cursorX + 4 + arrowBob, Math.round(cursorY + cellH / 2));
  }

  /* ========================================================================
     SUBMENU CARD SKILL (SCROLLABLE + ANIMASI KURSOR + [B] KEMBALI)
     ======================================================================== */
  drawCardSkillSubmenu(ctx, winY, now) {
    const activeCard = this.cardActions[this.cardMenuIdx];

    // Panel Kiri: Detail SP & Jumlah Kartu
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "top";
    ctx.fillText("CARD SKILL", 6, Math.round(winY + 7));

    if (activeCard) {
      ctx.font = this.FONT_8PX;
      ctx.fillStyle = this.player.sp >= activeCard.spCost ? "#ffffff" : "#8c8c8c";
      ctx.fillText(`SP:${activeCard.spCost}`, 6, Math.round(winY + 20));
      ctx.fillStyle = "#cccccc";
      ctx.fillText(`QTY:${activeCard.qty}`, 6, Math.round(winY + 32));
    }

    ctx.font = this.FONT_6PX;
    ctx.fillStyle = "#a3a3a3";
    ctx.fillText("[B] KEMBALI", 6, Math.round(winY + 44));

    // Panel Kanan: Daftar Kartu (2 baris terlihat)
    const listX = 92;
    const listY = winY + 7;
    const itemW = 190;
    const itemH = 20;
    const gapY = 4;
    const visibleRows = 2;

    // 1. Kotak dasar tiap baris kartu
    for (let r = 0; r < visibleRows; r++) {
      const idx = this.cardScrollOffset + r;
      if (idx >= this.cardActions.length) break;
      const by = listY + r * (itemH + gapY);

      ctx.fillStyle = "#2b2b2b";
      ctx.fillRect(listX, by, itemW, itemH);
      ctx.strokeStyle = "#737373";
      ctx.lineWidth = 1;
      ctx.strokeRect(listX + 0.5, by + 0.5, itemW - 1, itemH - 1);
    }

    // 2. Kotak kursor meluncur mulus (animated cursor box)
    const animCursorY = Math.round(listY + this.animCardCursorRow * (itemH + gapY));
    ctx.fillStyle = "#666666";
    ctx.fillRect(listX, animCursorY, itemW, itemH);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(listX + 0.5, animCursorY + 0.5, itemW - 1, itemH - 1);

    // 3. Teks nama kartu lengkap & biaya SP
    const arrowBob = Math.round(Math.sin(now * 10) * 1.2);
    ctx.textBaseline = "middle";

    for (let r = 0; r < visibleRows; r++) {
      const idx = this.cardScrollOffset + r;
      if (idx >= this.cardActions.length) break;

      const card = this.cardActions[idx];
      const by = listY + r * (itemH + gapY);
      const isSel = idx === this.cardMenuIdx;

      ctx.font = this.FONT_8PX;
      ctx.fillStyle = isSel ? "#ffffff" : "#d4d4d4";
      ctx.fillText(card.label, listX + 14, Math.round(by + itemH / 2));

      const rightTag = `x${card.qty} ${card.spCost}SP`;
      ctx.font = this.FONT_6PX;
      ctx.fillStyle = "#e5e5e5";
      ctx.fillText(rightTag, listX + itemW - rightTag.length * 6 - 5, Math.round(by + itemH / 2));
    }

    // Panah ">" meluncur sesuai posisi animasi kursor
    ctx.font = this.FONT_8PX;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(">", listX + 4 + arrowBob, Math.round(animCursorY + itemH / 2));
  }

  getSourceCanvas() {
    return this.compositeCanvas;
  }

  destroy() {
    this.renderer.dispose();
  }
}
