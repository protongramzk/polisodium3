/* ==========================================================================
   StoryExecutor.js — Dialog, Story Branching & Action Executor
   Polisodium 3

   FITUR:
   - Story berdasarkan tanggal
   - Auto sprite resolver berdasarkan nama speaker
   - SYSTEM dialog tanpa speaker badge
   - Dialog typewriter
   - Pilihan MC (CHOICE)
   - Percabangan menggunakan LABEL
   - Inventory, Card, IDC, Dungeon, Place, Time
   - Completed story disimpan di BIOS
   ========================================================================== */

import { STORIES_DB } from "./assets/Stories.js";
import { getCardById } from "./assets/CardDB.js";

/* ==========================================================================
   SPRITE REGISTRY

   Nama speaker akan dicocokkan secara otomatis.
   Nilainya merupakan key/path sprite untuk renderer eksternal.

   SYSTEM tidak membutuhkan sprite.
   ========================================================================== */

export const KEY_SPRITE = {
  MC: "mc",
  YAYAT: "yayat",
  PERAWAT: "perawat",
  SUARA_ASING: "suara_asing"
};

export class StoryExecutor {
  constructor(bios, playerSystem, options = {}) {
    this.bios = bios;
    this.player = playerSystem;

    this.stories = Array.isArray(options.stories)
      ? options.stories
      : STORIES_DB;

    this.onNavigate = options.onNavigate || null;
    this.onSystemNotice = options.onSystemNotice || null;

    this.activeStory = null;
    this.stepIndex = -1;

    this.currentDialog = null;
    this.currentChoice = null;

    this.bannerText = "";
    this.bannerTimer = 0;
  }

  /* ========================================================================
     CALLBACKS
     ======================================================================== */

  setOnNavigate(cb) {
    this.onNavigate = typeof cb === "function" ? cb : null;
  }

  setOnSystemNotice(cb) {
    this.onSystemNotice =
      typeof cb === "function" ? cb : null;
  }

  isRunning() {
    return this.activeStory !== null;
  }

  /* ========================================================================
     SPRITE RESOLVER
     ======================================================================== */

  resolveSprite(speaker) {
    const key = String(speaker || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "_");

    if (key === "SYSTEM" || key === "SISTEM") {
      return null;
    }

    return KEY_SPRITE[key] || null;
  }

  /* ========================================================================
     STORY SAVE
     ======================================================================== */

  getCompletedIds() {
    return this.bios
      ? this.bios.get("completed_story_ids", [])
      : [];
  }

  markCompleted(storyId) {
    if (!this.bios) return;

    const list = this.getCompletedIds();

    if (!list.includes(storyId)) {
      list.push(storyId);
      this.bios.set("completed_story_ids", list);
    }
  }

  /* ========================================================================
     DATE CHECK
     ======================================================================== */

  checkAndRunForCurrentDate() {
    if (this.isRunning()) return true;

    const cal = this.player.getCalendar();

    const d = String(cal.date).padStart(2, "0");
    const m = String(cal.month).padStart(2, "0");
    const y = String(cal.year).padStart(4, "0");

    const exactDate = `${y}-${m}-${d}`;
    const wildcardDate = `*-${m}-${d}`;

    const completed = this.getCompletedIds();

    const matched = this.stories.find(story => {
      const dateMatch =
        story.date === exactDate ||
        story.date === wildcardDate;

      if (!dateMatch) return false;

      if (
        story.once !== false &&
        completed.includes(story.id)
      ) {
        return false;
      }

      return true;
    });

    if (matched) {
      this.startStory(matched);
      return true;
    }

    return false;
  }

  /* ========================================================================
     START STORY
     ======================================================================== */

  startStory(storyObj) {
    if (
      !storyObj ||
      !Array.isArray(storyObj.steps) ||
      storyObj.steps.length === 0
    ) {
      return;
    }

    this.activeStory = storyObj;
    this.stepIndex = -1;

    this.currentDialog = null;
    this.currentChoice = null;

    this.advanceStep();
  }

  /* ========================================================================
     ADVANCE STORY

     Mendukung:
     - DIALOG
     - SYSTEM
     - CHOICE
     - LABEL
     - ACTION
     ======================================================================== */

  advanceStep() {
    if (!this.activeStory) return;

    this.currentDialog = null;
    this.currentChoice = null;

    // Loop untuk action dan label agar tidak perlu
    // recursive call terlalu dalam.
    while (this.activeStory) {
      this.stepIndex++;

      if (
        this.stepIndex >=
        this.activeStory.steps.length
      ) {
        this.finishStory();
        return;
      }

      const step = this.activeStory.steps[this.stepIndex];

      switch (step.type) {

        case "DIALOG": {
          const speaker = String(
            step.speaker || "MC"
          ).toUpperCase();

          const isSystem =
            speaker === "SYSTEM" ||
            speaker === "SISTEM";

          this.currentDialog = {
            speaker: isSystem ? null : speaker,

            // Sprite otomatis berdasarkan speaker.
            sprite: isSystem
              ? null
              : this.resolveSprite(speaker),

            isSystem,

            fullText: String(step.text || ""),
            charIndex: 0,
            timer: 0
          };

          return;
        }

        case "SYSTEM": {
          this.currentDialog = {
            speaker: null,
            sprite: null,
            isSystem: true,

            fullText: String(step.text || ""),
            charIndex: 0,
            timer: 0
          };

          return;
        }

        case "CHOICE": {
          const choices = Array.isArray(step.options)
            ? step.options
            : [];

          if (choices.length === 0) continue;

          this.currentChoice = {
            prompt: String(step.prompt || ""),
            options: choices,
            selectedIndex: 0
          };

          return;
        }

        case "LABEL":
          // Label hanya menjadi penanda tujuan.
          continue;

        default:
          this.executeActionStep(step);
          continue;
      }
    }
  }

  /* ========================================================================
     FINISH STORY
     ======================================================================== */

  finishStory() {
    const finished = this.activeStory;

    if (finished.once !== false) {
      this.markCompleted(finished.id);
    }

    this.activeStory = null;
    this.stepIndex = -1;

    this.currentDialog = null;
    this.currentChoice = null;

    if (
      this.bios &&
      typeof this.bios.saveState === "function"
    ) {
      this.bios.saveState(0);
    }
  }

  /* ========================================================================
     BRANCHING ENGINE

     Mencari LABEL berdasarkan ID.
     Setelah ditemukan, advanceStep berikutnya
     akan melanjutkan dari step setelah LABEL.
     ======================================================================== */

  jumpToLabel(labelId) {
    if (!this.activeStory) return false;

    const index = this.activeStory.steps.findIndex(
      step =>
        step.type === "LABEL" &&
        step.id === labelId
    );

    if (index === -1) {
      console.warn(
        `[StoryExecutor] LABEL tidak ditemukan: ${labelId}`
      );

      this.advanceStep();
      return false;
    }

    this.stepIndex = index;

    this.currentDialog = null;
    this.currentChoice = null;

    this.advanceStep();

    return true;
  }

  selectChoice(index) {
    if (!this.currentChoice) return false;

    const choice = this.currentChoice.options[index];

    if (!choice) return false;

    const target = choice.target;

    if (!target) {
      this.advanceStep();
      return true;
    }

    this.jumpToLabel(target);

    return true;
  }

  /* ========================================================================
     ACTION EXECUTOR
     ======================================================================== */

  executeActionStep(step) {
    switch (step.type) {

      case "GIVE_ITEM": {
        const qty = step.qty || 1;

        this.player.addItem(step.itemId, qty, {
          name: step.name || step.itemId.toUpperCase(),
          type: step.itemType || "CONSUMABLE"
        });

        this._pushNotice(
          `DAPAT ITEM: ${(step.name || step.itemId).toUpperCase()} x${qty}`
        );

        break;
      }

      case "GIVE_CARD": {
        const card = getCardById(step.cardId);
        const qty = step.qty || 1;

        const name = card
          ? card.name
          : (step.name || step.cardId);

        this.player.addItem(step.cardId, qty, {
          name,
          type: "CARD"
        });

        if (card) {
          this.player.addCard(card);
        }

        this._pushNotice(
          `DAPAT KARTU: ${name.toUpperCase()} x${qty}`
        );

        break;
      }

      case "GIVE_IDC": {
        const amount = step.amount || 0;

        if (amount > 0) {
          this.player.addIDC(amount);
          this._pushNotice(`DAPAT +${amount} IDC`);
        }

        break;
      }

      case "OPEN_DUNGEON": {
        const floor = Math.max(1, step.floor || 1);

        if (this.bios) {
          this.bios.set("dungeon_floor", floor);
        }

        this._pushNotice(`BUKA DUNGEON F${floor}`);

        if (this.onNavigate) {
          this.onNavigate("dungeon", { floor });
        }

        break;
      }

      case "ENTER_PLACE": {
        const place = String(
          step.place || "dungeon"
        ).toLowerCase();

        this._pushNotice(
          `MASUK KE ${place.toUpperCase()}`
        );

        if (this.onNavigate) {
          this.onNavigate(place, step);
        }

        break;
      }

      case "NEXT_TIME": {
        this.player.nextTime(
          step.hours || 1,
          step.minutes || 0,
          false
        );

        break;
      }

      default:
        console.warn(
          `[StoryExecutor] Unknown action: ${step.type}`
        );
    }
  }

  /* ========================================================================
     NOTIFICATION
     ======================================================================== */

  _pushNotice(text) {
    this.bannerText = text;
    this.bannerTimer = 2.2;

    if (this.onSystemNotice) {
      this.onSystemNotice(text);
    }
  }

  /* ========================================================================
     INPUT HANDLING

     DIALOG:
       A / B / SELECT

     CHOICE:
       UP / DOWN
       A = Confirm
     ======================================================================== */

  handleInput(type, key) {
    if (type !== "press" || !this.isRunning()) {
      return false;
    }

    key = String(key).toUpperCase();

    // CHOICE INPUT
    if (this.currentChoice) {
      const choice = this.currentChoice;

      if (key === "UP") {
        choice.selectedIndex = Math.max(
          0,
          choice.selectedIndex - 1
        );

        return true;
      }

      if (key === "DOWN") {
        choice.selectedIndex = Math.min(
          choice.options.length - 1,
          choice.selectedIndex + 1
        );

        return true;
      }

      if (key === "A" || key === "START") {
        this.selectChoice(choice.selectedIndex);
        return true;
      }

      return true;
    }

    // DIALOG INPUT
    if (this.currentDialog) {
      if (key === "A" || key === "B" || key === "SELECT") {

        if (
          this.currentDialog.charIndex <
          this.currentDialog.fullText.length
        ) {
          this.currentDialog.charIndex =
            this.currentDialog.fullText.length;
        } else {
          this.advanceStep();
        }

        return true;
      }
    }

    return true;
  }

  /* ========================================================================
     UPDATE
     ======================================================================== */

  update(dt) {
    dt = dt || 0.016;

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(
        0,
        this.bannerTimer - dt
      );

      if (this.bannerTimer === 0) {
        this.bannerText = "";
      }
    }

    if (
      this.currentDialog &&
      this.currentDialog.charIndex <
      this.currentDialog.fullText.length
    ) {
      this.currentDialog.timer += dt;

      const chars = Math.floor(
        this.currentDialog.timer * 45
      );

      if (chars > 0) {
        this.currentDialog.charIndex = Math.min(
          this.currentDialog.fullText.length,
          this.currentDialog.charIndex + chars
        );

        this.currentDialog.timer = 0;
      }
    }
  }

  /* ========================================================================
     RENDER OVERLAY
     ======================================================================== */

  renderOverlay(ctx, width, height) {
    // SYSTEM NOTICE
    if (this.bannerText) {
      ctx.save();

      ctx.fillStyle = "rgba(34,39,48,0.92)";
      ctx.fillRect(8, 8, width - 16, 18);

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;
      ctx.strokeRect(8.5, 8.5, width - 17, 17);

      ctx.font = '8px "Press Start 2P", monospace';
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.fillText(
        this.bannerText.slice(0, 32),
        width / 2,
        17
      );

      ctx.restore();
    }

    if (!this.isRunning()) return;

    // CHOICE OVERLAY
    if (this.currentChoice) {
      this._renderChoice(ctx, width, height);
      return;
    }

    if (!this.currentDialog) return;

    this._renderDialog(ctx, width, height);
  }

  /* ========================================================================
     DIALOG RENDERER
     ======================================================================== */

  _renderDialog(ctx, width, height) {
    const dialog = this.currentDialog;

    const boxX = 8;
    const boxW = width - 16;
    const boxH = 68;
    const boxY = height - boxH - 8;

    ctx.save();

    ctx.fillStyle = "rgba(15,20,28,0.38)";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(boxX + 3, boxY + 3, boxW, boxH);

    ctx.fillStyle = "#f4f6f9";
    ctx.fillRect(boxX, boxY, boxW, boxH);

    ctx.strokeStyle = "#222730";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      boxX + 0.5,
      boxY + 0.5,
      boxW - 1,
      boxH - 1
    );

    // Speaker badge hanya untuk karakter.
    // SYSTEM tidak memiliki badge.

    if (!dialog.isSystem && dialog.speaker) {
      const speakerW = Math.min(
        boxW - 16,
        dialog.speaker.length * 8 + 14
      );

      ctx.fillStyle = "#222730";
      ctx.fillRect(
        boxX + 6,
        boxY - 8,
        speakerW,
        14
      );

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;

      ctx.strokeRect(
        boxX + 6.5,
        boxY - 7.5,
        speakerW - 1,
        13
      );

      ctx.font = '8px "Press Start 2P", monospace';
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";

      ctx.fillText(
        dialog.speaker,
        boxX + 12,
        boxY - 1
      );
    }

    // Text
    const visible = dialog.fullText.slice(
      0,
      dialog.charIndex
    );

    const lines = this._wrapText(visible, 31);

    ctx.font = '8px "Press Start 2P", monospace';
    ctx.fillStyle = "#222730";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";

    for (let i = 0; i < Math.min(3, lines.length); i++) {
      ctx.fillText(
        lines[i],
        boxX + 10,
        boxY + 12 + i * 14
      );
    }

    // Continue indicator
    if (
      dialog.charIndex >= dialog.fullText.length
    ) {
      const blink =
        Math.floor(performance.now() * 0.005) % 2 === 0;

      if (blink) {
        ctx.fillStyle = "#1e40af";

        ctx.fillText(
          "[A]>",
          boxX + boxW - 38,
          boxY + boxH - 13
        );
      }
    }

    ctx.restore();
  }

  /* ========================================================================
     CHOICE RENDERER
     ======================================================================== */

  _renderChoice(ctx, width, height) {
    const choice = this.currentChoice;

    const boxX = 8;
    const boxW = width - 16;
    const boxH = 68;
    const boxY = height - boxH - 8;

    ctx.save();

    ctx.fillStyle = "rgba(15,20,28,0.45)";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#f4f6f9";
    ctx.fillRect(boxX, boxY, boxW, boxH);

    ctx.strokeStyle = "#222730";
    ctx.lineWidth = 1.5;

    ctx.strokeRect(
      boxX + 0.5,
      boxY + 0.5,
      boxW - 1,
      boxH - 1
    );

    ctx.font = '7px "Press Start 2P", monospace';
    ctx.textAlign = "left";
    ctx.textBaseline = "top";

    // Prompt
    ctx.fillStyle = "#222730";

    const promptLines = this._wrapText(
      choice.prompt,
      31
    );

    for (let i = 0; i < Math.min(2, promptLines.length); i++) {
      ctx.fillText(
        promptLines[i],
        boxX + 8,
        boxY + 6 + i * 9
      );
    }

    // Options
    const optionY = boxY + 29;

    choice.options.forEach((option, index) => {
      const selected = index === choice.selectedIndex;
      const y = optionY + index * 12;

      if (selected) {
        ctx.fillStyle = "#222730";
        ctx.fillRect(
          boxX + 5,
          y - 1,
          boxW - 10,
          11
        );
      }

      ctx.fillStyle = selected
        ? "#ffffff"
        : "#222730";

      const prefix = selected ? ">" : " ";

      ctx.fillText(
        `${prefix} ${option.text}`.slice(0, 32),
        boxX + 10,
        y
      );
    });

    ctx.restore();
  }

  /* ========================================================================
     WORD WRAPPER
     ======================================================================== */

  _wrapText(text, maxChars) {
    const words = text.split(" ");
    const lines = [];

    let current = "";

    for (const word of words) {
      const next = current
        ? current + " " + word
        : word;

      if (next.length <= maxChars) {
        current = next;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }

    if (current) lines.push(current);

    return lines;
  }
}