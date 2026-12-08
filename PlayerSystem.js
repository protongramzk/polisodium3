/* ==========================================================================
   PlayerSystem.js — Core Player State, Progression, Cards/Moves, Clock & Calendar
   - Terintegrasi dengan ZGBIOS Virtual RAM (persist via bios.saveState)
   - Menyimpan: health, money (IDC), items, cards (moves), exp -> level,
                baseatk, basehp, calendar (mulai 4 April 2004), & time (jam)
   - Mendukung aturan akses floor dungeon berdasarkan tanggal kalender
   ========================================================================== */

export class PlayerSystem {
  constructor(bios, options = {}) {
    this.bios = bios;
    this.ramKey = options.ramKey || "player_system_data";

    this.MONTH_NAMES = [
      "JANUARI", "FEBRUARI", "MARET", "APRIL", "MEI", "JUNI",
      "JULI", "AGUSTUS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DESEMBER"
    ];

    this.MONTH_SHORT = [
      "JAN", "FEB", "MAR", "APR", "MEI", "JUN",
      "JUL", "AGU", "SEP", "OKT", "NOV", "DES"
    ];

    this.DAY_NAMES_SHORT = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

    this.dateEvents = new Map();
    this.dayChangeListeners = [];
    this.timeChangeListeners = [];

    const saved = this.bios ? this.bios.get(this.ramKey, null) : null;
    if (saved && typeof saved === "object") {
      this.state = this._mergeDefaultState(saved);
    } else {
      this.state = this._createDefaultState();
      this.sync();
    }
  }

  /* ========================================================================
     DEFAULT STATE (MULAI 4 APRIL 2004, JAM 07:00)
     ======================================================================== */
  _createDefaultState() {
    return {
      level: 1,
      exp: 0,
      basehp: 100,
      health: 100,
      baseatk: 16,
      money: 500,
      items: {},
      cards: [
        { id: "card_gunting", name: "Gunting", power: 1.0, unlockedAt: "2004-04-04" },
        { id: "card_palu",    name: "Palu",    power: 1.35, unlockedAt: "2004-04-04" }
      ],
      activeMoves: ["Gunting", "Palu"],
      calendar: {
        date: 6,
        month: 4,
        year: 2004,
        dayCount: 1
      },
      time: {
        hour: 8,
        minute: 0
      },
      triggeredEventIds: []
    };
  }

  _mergeDefaultState(saved) {
    const def = this._createDefaultState();
    return {
      ...def,
      ...saved,
      items: saved.items || {},
      cards: Array.isArray(saved.cards) && saved.cards.length > 0 ? saved.cards : def.cards,
      activeMoves: Array.isArray(saved.activeMoves) && saved.activeMoves.length > 0
        ? saved.activeMoves
        : def.activeMoves,
      calendar: {
        ...def.calendar,
        ...(saved.calendar || {})
      },
      time: {
        ...def.time,
        ...(saved.time || {})
      },
      triggeredEventIds: Array.isArray(saved.triggeredEventIds) ? saved.triggeredEventIds : []
    };
  }

  /* ========================================================================
     SINKRONISASI KE ZGBIOS VIRTUAL RAM
     ======================================================================== */
  sync() {
    if (!this.bios) return;
    this.bios.set(this.ramKey, this.state);

    this.bios.set("player_max_hp", this.state.basehp);
    this.bios.set("player_hp", this.state.health);
    this.bios.set("player_atk", this.state.baseatk);
    this.bios.set("player_idc", this.state.money);
    this.bios.set("player_level", this.state.level);
    this.bios.set("player_time", this.getTimeString());
  }

  /* ========================================================================
     ATURAN AKSES FLOOR DUNGEON BERDASARKAN TANGGAL KALENDER
     - April (4)   : min 1, max 1 (Floor 2 dikunci)
     - Mei (5)     : min 2, max 2 (Floor 1 dikunci, Floor 2 boleh)
     - Juni (6)    : min 2, max 3
     - Juli (7)    : min 2, max 4
     - Agustus (8) : min 2, max 5
     - Sept (9)    : min 2, max 6
     - Okt (10)    : min 2, max 7
     - Nov (11)    : min 2, max 8
     - Des (12)    : < 7 Des -> max 8; >= 7 Des -> max 9
     ======================================================================== */
  getDungeonFloorRange(cal = this.state.calendar) {
    const month = Number(cal?.month) || 4;
    const date = Number(cal?.date) || 1;

    if (month <= 4) {
      return { minFloor: 1, maxFloor: 1 };
    }
    if (month === 5) {
      return { minFloor: 2, maxFloor: 2 };
    }
    if (month >= 6 && month <= 11) {
      // Juni (6) -> 3, Juli (7) -> 4, ..., November (11) -> 8
      return { minFloor: 2, maxFloor: month - 3 };
    }
    // Desember (12): Floor 9 terbuka tepat 7 Desember
    return {
      minFloor: 2,
      maxFloor: date >= 7 ? 9 : 8
    };
  }

  clampDungeonFloor(floor, cal = this.state.calendar) {
    const { minFloor, maxFloor } = this.getDungeonFloorRange(cal);
    const f = Math.max(1, Math.min(9, Math.round(Number(floor) || minFloor)));
    return Math.max(minFloor, Math.min(maxFloor, f));
  }

  /* ========================================================================
     API HEALTH, STAT, EXP -> LEVEL
     ======================================================================== */
  get health() { return this.state.health; }
  get basehp() { return this.state.basehp; }
  get baseatk() { return this.state.baseatk; }
  get level() { return this.state.level; }
  get exp() { return this.state.exp; }
  get money() { return this.state.money; }

  setHealth(value) {
    this.state.health = Math.max(0, Math.min(this.state.basehp, Math.round(value)));
    this.sync();
    return this.state.health;
  }

  heal(amount) {
    return this.setHealth(this.state.health + Math.max(0, amount));
  }

  healFull() {
    return this.setHealth(this.state.basehp);
  }

  damage(amount) {
    return this.setHealth(this.state.health - Math.max(0, amount));
  }

  getExpForNextLevel(lvl = this.state.level) {
    return Math.round(50 * Math.pow(lvl, 1.5));
  }

  addExp(amount) {
    const gained = Math.max(0, Math.round(amount));
    this.state.exp += gained;

    let leveledUp = false;
    let levelsGained = 0;

    while (this.state.exp >= this.getExpForNextLevel(this.state.level)) {
      this.state.exp -= this.getExpForNextLevel(this.state.level);
      this.state.level += 1;
      levelsGained += 1;
      leveledUp = true;

      this.state.basehp += 12;
      this.state.baseatk += 3;
      this.state.health = this.state.basehp;
    }

    this.sync();
    return {
      leveledUp,
      levelsGained,
      level: this.state.level,
      exp: this.state.exp,
      nextLevelExp: this.getExpForNextLevel(this.state.level),
      basehp: this.state.basehp,
      baseatk: this.state.baseatk
    };
  }

  /* ========================================================================
     API MONEY (IDC)
     ======================================================================== */
  getIDC() {
    return this.state.money;
  }

  hasIDC(amount) {
    return this.state.money >= Math.max(0, Math.round(amount));
  }

  addIDC(amount) {
    const val = Math.max(0, Math.round(amount));
    this.state.money += val;
    this.sync();
    return this.state.money;
  }

  subIDC(amount) {
    const val = Math.max(0, Math.round(amount));
    if (this.state.money < val) {
      return false;
    }
    this.state.money -= val;
    this.sync();
    return true;
  }

  /* ========================================================================
     API ITEMS (INVENTARIS)
     ======================================================================== */
  addItem(id, qty = 1, meta = {}) {
    const count = Math.max(1, Math.round(qty));
    if (!this.state.items[id]) {
      this.state.items[id] = {
        id,
        name: meta.name || String(id).toUpperCase().replace(/_/g, " "),
        type: meta.type || "CONSUMABLE",
        qty: 0
      };
    }
    this.state.items[id].qty += count;
    this.sync();
    return this.state.items[id];
  }

  removeItem(id, qty = 1) {
    const count = Math.max(1, Math.round(qty));
    const entry = this.state.items[id];
    if (!entry || entry.qty < count) return false;

    entry.qty -= count;
    if (entry.qty <= 0) {
      delete this.state.items[id];
    }
    this.sync();
    return true;
  }

  hasItem(id, qty = 1) {
    const entry = this.state.items[id];
    return Boolean(entry && entry.qty >= qty);
  }

  getItemCount(id) {
    return this.state.items[id] ? this.state.items[id].qty : 0;
  }

  getAllItems() {
    return Object.values(this.state.items);
  }

  /* ========================================================================
     API CARDS -> CIKAL BAKAL MOVES BARU
     ======================================================================== */
  addCard(cardData) {
    const card = typeof cardData === "string"
      ? { id: `card_${cardData.toLowerCase()}`, name: cardData, power: 1.1 }
      : {
          id: cardData.id || `card_${cardData.name.toLowerCase()}`,
          name: cardData.name,
          power: cardData.power || 1.1
        };

    const exists = this.state.cards.some((c) => c.id === card.id || c.name === card.name);
    if (!exists) {
      card.unlockedAt = this.getISODate();
      this.state.cards.push(card);

      if (this.state.activeMoves.length < 4 && !this.state.activeMoves.includes(card.name)) {
        this.state.activeMoves.push(card.name);
      }
      this.sync();
      return { added: true, card };
    }
    return { added: false, card };
  }

  getCards() {
    return [...this.state.cards];
  }

  getActiveMoves() {
    return [...this.state.activeMoves];
  }

  equipMove(moveName, slotIndex = null) {
    const owned = this.state.cards.some((c) => c.name === moveName);
    if (!owned) return false;

    if (this.state.activeMoves.includes(moveName)) return true;

    if (slotIndex !== null && slotIndex >= 0 && slotIndex < 4) {
      this.state.activeMoves[slotIndex] = moveName;
    } else if (this.state.activeMoves.length < 4) {
      this.state.activeMoves.push(moveName);
    } else {
      this.state.activeMoves[3] = moveName;
    }

    this.sync();
    return true;
  }

  /* ========================================================================
     SISTEM JAM / WAKTU (SET TIME & NEXT TIME)
     ======================================================================== */
  getTime() {
    return { ...this.state.time };
  }

  getTimeString() {
    const h = String(this.state.time.hour).padStart(2, "0");
    const m = String(this.state.time.minute).padStart(2, "0");
    return `${h}:${m}`;
  }

  setTime(hour, minute = 0) {
    const totalMinutes = ((Math.round(hour) * 60 + Math.round(minute)) % 1440 + 1440) % 1440;
    this.state.time.hour = Math.floor(totalMinutes / 60);
    this.state.time.minute = totalMinutes % 60;

    this.sync();
    this._notifyTimeChange();

    return {
      time: this.getTime(),
      timeString: this.getTimeString(),
      dayChanged: false
    };
  }

  nextTime(hours = 1, minutes = 0, triggerDateEvents = true) {
    const addMins = Math.max(0, Math.round(hours * 60 + minutes));
    let totalMins = this.state.time.hour * 60 + this.state.time.minute + addMins;

    const daysPassed = Math.floor(totalMins / 1440);
    totalMins = totalMins % 1440;

    this.state.time.hour = Math.floor(totalMins / 60);
    this.state.time.minute = totalMins % 60;

    let triggeredEvents = [];
    if (daysPassed > 0) {
      for (let i = 0; i < daysPassed; i++) {
        this._advanceOneDayInternal();
        if (triggerDateEvents) {
          triggeredEvents.push(...this.triggerEventsForCurrentDate());
        }
      }
      this._notifyDayChange();
    }

    this.sync();
    this._notifyTimeChange();

    return {
      time: this.getTime(),
      timeString: this.getTimeString(),
      daysPassed,
      dayChanged: daysPassed > 0,
      calendar: this.getCalendar(),
      dateString: this.getShortDateString(),
      triggeredEvents
    };
  }

  onTimeChange(callback) {
    if (typeof callback === "function") {
      this.timeChangeListeners.push(callback);
    }
  }

  _notifyTimeChange() {
    const info = {
      time: this.getTime(),
      timeString: this.getTimeString(),
      calendar: this.getCalendar(),
      shortDate: this.getShortDateString()
    };
    for (const listener of this.timeChangeListeners) {
      listener(info, this);
    }
  }

  /* ========================================================================
     SISTEM TANGGAL & KALENDER (DIMULAI DARI 4 APRIL 2004)
     ======================================================================== */
  getCalendar() {
    return { ...this.state.calendar };
  }

  getISODate(cal = this.state.calendar) {
    const y = String(cal.year).padStart(4, "0");
    const m = String(cal.month).padStart(2, "0");
    const d = String(cal.date).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  getDayNameShort() {
    const { date, month, year } = this.state.calendar;
    const jsDate = new Date(year, month - 1, date);
    return this.DAY_NAMES_SHORT[jsDate.getDay()] || "SUN";
  }

  getShortDateString() {
    const { date, month, year } = this.state.calendar;
    const dStr = String(date).padStart(2, "0");
    const mStr = this.MONTH_SHORT[month - 1] || "APR";
    return `${dStr} ${mStr} ${year}`;
  }

  getFullDateString() {
    const { date, month, year } = this.state.calendar;
    const mStr = this.MONTH_NAMES[month - 1] || "APRIL";
    return `${date} ${mStr} ${year}`;
  }

  _getDaysInMonth(month, year) {
    return new Date(year, month, 0).getDate();
  }

  _advanceOneDayInternal() {
    const cal = this.state.calendar;
    const maxDays = this._getDaysInMonth(cal.month, cal.year);

    cal.date += 1;
    cal.dayCount += 1;

    if (cal.date > maxDays) {
      cal.date = 1;
      cal.month += 1;
      if (cal.month > 12) {
        cal.month = 1;
        cal.year += 1;
      }
    }
  }

  nextDay() {
    this._advanceOneDayInternal();
    this.sync();

    const triggered = this.triggerEventsForCurrentDate();
    this._notifyDayChange();

    return {
      calendar: this.getCalendar(),
      dateString: this.getShortDateString(),
      triggeredEvents: triggered
    };
  }

  jumpDay(days = 1, triggerIntermediateEvents = false) {
    const steps = Math.max(1, Math.round(days));
    const allTriggered = [];

    for (let i = 0; i < steps; i++) {
      this._advanceOneDayInternal();
      if (triggerIntermediateEvents || i === steps - 1) {
        const events = this.triggerEventsForCurrentDate();
        allTriggered.push(...events);
      }
    }

    this.sync();
    this._notifyDayChange();

    return {
      calendar: this.getCalendar(),
      dateString: this.getShortDateString(),
      triggeredEvents: allTriggered
    };
  }

  setDate(date, month, year) {
    this.state.calendar.date = Math.max(1, Math.min(31, Math.round(date)));
    this.state.calendar.month = Math.max(1, Math.min(12, Math.round(month)));
    this.state.calendar.year = Math.round(year);
    this.sync();

    const triggered = this.triggerEventsForCurrentDate();
    this._notifyDayChange();

    return {
      calendar: this.getCalendar(),
      dateString: this.getShortDateString(),
      triggeredEvents: triggered
    };
  }

  /* ========================================================================
     SISTEM EVENT REGISTER TIAP TANGGAL
     ======================================================================== */
  registerDateEvent(date, month, year, callback, options = {}) {
    const dStr = String(date).padStart(2, "0");
    const mStr = String(month).padStart(2, "0");
    const yStr = year === null || year === undefined ? "*" : String(year).padStart(4, "0");
    const key = `${yStr}-${mStr}-${dStr}`;

    if (!this.dateEvents.has(key)) {
      this.dateEvents.set(key, []);
    }

    const entry = {
      id: options.id || `evt_${key}_${this.dateEvents.get(key).length + 1}`,
      title: options.title || `EVENT ${key}`,
      once: options.once !== undefined ? Boolean(options.once) : true,
      callback
    };

    this.dateEvents.get(key).push(entry);
    return entry.id;
  }

  onDayChange(callback) {
    if (typeof callback === "function") {
      this.dayChangeListeners.push(callback);
    }
  }

  _notifyDayChange() {
    const info = {
      calendar: this.getCalendar(),
      shortDate: this.getShortDateString(),
      fullDate: this.getFullDateString()
    };
    for (const listener of this.dayChangeListeners) {
      listener(info, this);
    }
  }

  triggerEventsForCurrentDate() {
    const { date, month, year } = this.state.calendar;
    const dStr = String(date).padStart(2, "0");
    const mStr = String(month).padStart(2, "0");
    const yStr = String(year).padStart(4, "0");

    const exactKey = `${yStr}-${mStr}-${dStr}`;
    const recurringKey = `*-${mStr}-${dStr}`;

    const candidates = [
      ...(this.dateEvents.get(exactKey) || []),
      ...(this.dateEvents.get(recurringKey) || [])
    ];

    const executed = [];

    for (const evt of candidates) {
      if (evt.once && this.state.triggeredEventIds.includes(evt.id)) {
        continue;
      }

      if (evt.once) {
        this.state.triggeredEventIds.push(evt.id);
      }

      if (typeof evt.callback === "function") {
        evt.callback(this, this.getCalendar());
      }

      executed.push({ id: evt.id, title: evt.title, date: exactKey });
    }

    if (executed.length > 0) {
      this.sync();
    }

    return executed;
  }
}
