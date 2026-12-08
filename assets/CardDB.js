/* ==========================================================================
   CardDB.js — Database Kartu & Moves ("Polisodium 3")
   - attackAttempt: Biaya energi aksi (seperti SP di Persona)
   - Tier 1 (1–5 AA)  : Kartu dasar & barang sehari-hari
   - Tier 2 (6–12 AA) : Senjata modifikasi & elemen tingkat lanjut
   - Tier 3 (16–28 AA): Kartu mental & pamungkas (Boss Finisher)
   ========================================================================== */

export const CARD_DB = {
  /* ========================================================================
     TIER 1 (1 - 5 Attack Attempt)
     ======================================================================== */
  scissor: {
    id: "scissor",
    name: "Scissor",
    shortName: "SCISSOR",
    tier: 1,
    attackAttempt: 2,
    category: "ATTACK",
    element: "SLASH",
    power: 1.05,
    hits: 1,
    accuracy: 0.96,
    critRate: 0.25,
    effect: { type: "BLEED", chance: 0.25, value: 4, duration: 2 },
    desc: "Potongan cepat dengan peluang crit dan luka berdarah."
  },

  ice_pack: {
    id: "ice_pack",
    name: "Ice Pack",
    shortName: "ICE PACK",
    tier: 1,
    attackAttempt: 2,
    category: "HYBRID",
    element: "ICE",
    power: 0.85,
    hits: 1,
    accuracy: 0.95,
    critRate: 0.10,
    effect: { type: "CHILL_AND_COOL", chance: 0.45, selfHeal: 12, slowPct: 0.2, duration: 2 },
    desc: "Serangan dingin sekaligus mengompres MC (+12 HP)."
  },

  water_bottle: {
    id: "water_bottle",
    name: "Water Bottle",
    shortName: "WATER BTL",
    tier: 1,
    attackAttempt: 1,
    category: "ATTACK",
    element: "WATER",
    power: 0.75,
    hits: 1,
    accuracy: 0.98,
    critRate: 0.08,
    effect: { type: "WET", chance: 0.85, electricBonus: 1.5, duration: 3 },
    desc: "Membasahi musuh; serangan Listrik berikutnya +50%."
  },

  lighter: {
    id: "lighter",
    name: "Lighter",
    shortName: "LIGHTER",
    tier: 1,
    attackAttempt: 2,
    category: "ATTACK",
    element: "FIRE",
    power: 0.80,
    hits: 1,
    accuracy: 0.92,
    critRate: 0.12,
    effect: { type: "BURN", chance: 0.65, value: 6, duration: 3, igniteGas: true },
    desc: "Api kecil dengan Burn tinggi. Meledak jika musuh kena Gas!"
  },

  branch: {
    id: "branch",
    name: "Branch",
    shortName: "BRANCH",
    tier: 1,
    attackAttempt: 1,
    category: "ATTACK",
    element: "BLUNT",
    power: 0.85,
    hits: 1,
    accuracy: 0.94,
    critRate: 0.18,
    effect: { type: "POKE_EYE", chance: 0.25, accDown: 0.15, duration: 2 },
    desc: "Ranting murah 1 AA, bisa menurunkan akurasi musuh."
  },

  rock: {
    id: "rock",
    name: "Rock",
    shortName: "ROCK",
    tier: 1,
    attackAttempt: 2,
    category: "ATTACK",
    element: "BLUNT",
    power: 1.00,
    hits: 1,
    accuracy: 0.90,
    critRate: 0.15,
    effect: { type: "STUN", chance: 0.22, duration: 1 },
    desc: "Lemparan batu padat dengan peluang membuat musuh pusing."
  },

  gas: {
    id: "gas",
    name: "Gas",
    shortName: "GAS",
    tier: 1,
    attackAttempt: 3,
    category: "DEBUFF",
    element: "POISON",
    power: 0.60,
    hits: 1,
    accuracy: 0.95,
    critRate: 0.05,
    effect: { type: "GAS_COAT", chance: 0.90, defDown: 0.20, flammable: true, duration: 3 },
    desc: "Menurunkan DEF musuh dan memicu ledakan saat kena api."
  },

  shock_40v: {
    id: "shock_40v",
    name: "40V Shock",
    shortName: "40V SHOCK",
    tier: 1,
    attackAttempt: 3,
    category: "ATTACK",
    element: "ELECTRIC",
    power: 1.15,
    hits: 1,
    accuracy: 0.94,
    critRate: 0.15,
    effect: { type: "PARALYZE", chance: 0.30, duration: 1 },
    desc: "Sengatan listrik ringan berpeluang melumpuhkan 1 giliran."
  },

  hammer: {
    id: "hammer",
    name: "Hammer",
    shortName: "HAMMER",
    tier: 1,
    attackAttempt: 4,
    category: "ATTACK",
    element: "BLUNT",
    power: 1.35,
    hits: 1,
    accuracy: 0.90,
    critRate: 0.16,
    effect: { type: "ARMOR_CRACK", chance: 0.35, defDown: 0.15, duration: 2 },
    desc: "Hantaman palu berat yang meretakkan pertahanan musuh."
  },

  iron_pipe: {
    id: "iron_pipe",
    name: "Iron Pipe",
    shortName: "IRON PIPE",
    tier: 1,
    attackAttempt: 4,
    category: "ATTACK",
    element: "BLUNT",
    power: 1.40,
    hits: 1,
    accuracy: 0.92,
    critRate: 0.14,
    effect: { type: "WEAKEN", chance: 0.30, atkDown: 0.15, duration: 2 },
    desc: "Pipa besi kokoh yang meredam daya serang musuh."
  },

  hot_water: {
    id: "hot_water",
    name: "Hot Water",
    shortName: "HOT WATER",
    tier: 1,
    attackAttempt: 3,
    category: "ATTACK",
    element: "WATER",
    power: 1.20,
    hits: 1,
    accuracy: 0.95,
    critRate: 0.12,
    effect: { type: "SCALD", chance: 0.50, value: 5, duration: 2 },
    desc: "Siraman air mendidih dengan efek melepuh (Burn + Wet)."
  },

  wood_log: {
    id: "wood_log",
    name: "Wood Log",
    shortName: "WOOD LOG",
    tier: 1,
    attackAttempt: 5,
    category: "ATTACK",
    element: "BLUNT",
    power: 1.65,
    hits: 1,
    accuracy: 0.82,
    critRate: 0.20,
    effect: { type: "STUN", chance: 0.40, duration: 1 },
    desc: "Gelondongan kayu besar. Damage tinggi tapi agak berat."
  },

  shoes_throw: {
    id: "shoes_throw",
    name: "Shoes Throw",
    shortName: "SHOE THRW",
    tier: 1,
    attackAttempt: 1,
    category: "ATTACK",
    element: "BLUNT",
    power: 0.90,
    hits: 1,
    accuracy: 0.99,
    critRate: 0.30,
    effect: { type: "TAUNT", chance: 0.50, defDown: 0.12, duration: 2 },
    desc: "Lemparan sepatu akurat 99% yang bikin musuh emosi & lengah."
  },

  /* ========================================================================
     TIER 2 (6 - 12 Attack Attempt)
     ======================================================================== */
  hydrogen_peroxide: {
    id: "hydrogen_peroxide",
    name: "Hydrogen Peroxide",
    shortName: "H2O2 FOAM",
    tier: 2,
    attackAttempt: 6,
    category: "ATTACK",
    element: "POISON",
    power: 1.55,
    hits: 1,
    accuracy: 0.95,
    critRate: 0.15,
    effect: { type: "CORRODE", chance: 0.75, value: 10, dispelBuffs: true, duration: 3 },
    desc: "Reaksi busa kimia mengikis DEF dan menghapus buff musuh."
  },

  shock_220v: {
    id: "shock_220v",
    name: "220V Shock",
    shortName: "220V SHCK",
    tier: 2,
    attackAttempt: 8,
    category: "ATTACK",
    element: "ELECTRIC",
    power: 1.95,
    hits: 1,
    accuracy: 0.93,
    critRate: 0.22,
    effect: { type: "PARALYZE", chance: 0.55, duration: 1, wetCritGuaranteed: true },
    desc: "Tegangan rumah 220V! Auto-crit jika musuh dalam kondisi basah."
  },

  hot_iron_pipe: {
    id: "hot_iron_pipe",
    name: "Hot Iron Pipe",
    shortName: "HOT PIPE",
    tier: 2,
    attackAttempt: 8,
    category: "ATTACK",
    element: "FIRE",
    power: 2.00,
    hits: 1,
    accuracy: 0.91,
    critRate: 0.18,
    effect: { type: "BURN", chance: 0.80, value: 12, duration: 3 },
    desc: "Pipa besi membara yang memukul keras sekaligus membakar."
  },

  poisonous_sword: {
    id: "poisonous_sword",
    name: "Poisonous Sword",
    shortName: "PSN SWORD",
    tier: 2,
    attackAttempt: 9,
    category: "ATTACK",
    element: "POISON",
    power: 2.05,
    hits: 1,
    accuracy: 0.95,
    critRate: 0.28,
    effect: { type: "VENOM", chance: 0.85, value: 14, duration: 3 },
    desc: "Tebasan pedang beracun mematikan dengan crit rate tinggi."
  },

  big_axe: {
    id: "big_axe",
    name: "Big Axe",
    shortName: "BIG AXE",
    tier: 2,
    attackAttempt: 10,
    category: "ATTACK",
    element: "SLASH",
    power: 2.45,
    hits: 1,
    accuracy: 0.86,
    critRate: 0.24,
    effect: { type: "ARMOR_PIERCE", ignoreDefPct: 0.35 },
    desc: "Kapak raksasa yang menembus 35% pertahanan musuh."
  },

  thorned_hammer: {
    id: "thorned_hammer",
    name: "Thorned Hammer",
    shortName: "THORN HMR",
    tier: 2,
    attackAttempt: 10,
    category: "ATTACK",
    element: "BLUNT",
    power: 2.30,
    hits: 1,
    accuracy: 0.90,
    critRate: 0.20,
    effect: { type: "BLEED_AND_THORNS", chance: 0.70, bleedDmg: 10, reflectPct: 0.25, duration: 2 },
    desc: "Palu berduri: melukai musuh dan memantulkan 25% serangan."
  },

  shuriken: {
    id: "shuriken",
    name: "Shuriken",
    shortName: "SHURIKEN",
    tier: 2,
    attackAttempt: 7,
    category: "ATTACK",
    element: "PIERCE",
    power: 0.68,
    hits: 3, // Serang 3x berturut-turut
    accuracy: 0.94,
    critRate: 0.32,
    effect: { type: "MULTI_HIT", minHits: 2, maxHits: 4 },
    desc: "Lemparan 2-4 shuriken beruntun dengan peluang crit tinggi."
  },

  claw_glove: {
    id: "claw_glove",
    name: "Claw Glove",
    shortName: "CLAW GLV",
    tier: 2,
    attackAttempt: 8,
    category: "ATTACK",
    element: "SLASH",
    power: 1.05,
    hits: 2, // 2x cakaran cepat
    accuracy: 0.96,
    critRate: 0.30,
    effect: { type: "SHRED_DEF", chance: 0.60, defDown: 0.22, duration: 3 },
    desc: "Kombo 2x cakaran tajam yang merobek armor lawan."
  },

  laser_heat: {
    id: "laser_heat",
    name: "Laser Heat",
    shortName: "LASER HT",
    tier: 2,
    attackAttempt: 12,
    category: "ATTACK",
    element: "FIRE",
    power: 2.75,
    hits: 1,
    accuracy: 1.00,
    critRate: 0.25,
    effect: { type: "MELT_ARMOR", chance: 0.90, value: 15, ignoreDefPct: 0.50, duration: 3 },
    desc: "Sinar laser panas akurasi 100%, melelehkan 50% DEF musuh."
  },

  /* ========================================================================
     TIER 3 (High Attack Attempt - Kartu Pamungkas & Mental)
     ======================================================================== */
  relax: {
    id: "relax",
    name: "Relax",
    shortName: "RELAX",
    tier: 3,
    attackAttempt: 16,
    category: "SUPPORT",
    element: "SPIRIT",
    power: 0,
    hits: 1,
    accuracy: 1.00,
    critRate: 0,
    effect: { type: "FULL_HP_REVIVE", healPct: 1.0, autoReviveFull: true },
    desc: "Pulihkan 100% HP MC & beri status Auto-Revive Full HP."
  },

  courage: {
    id: "courage",
    name: "Courage",
    shortName: "COURAGE",
    tier: 3,
    attackAttempt: 18,
    category: "BUFF",
    element: "SPIRIT",
    power: 0,
    hits: 1,
    accuracy: 1.00,
    critRate: 0,
    effect: { type: "ATK_MULTIPLIER", multiplier: 2.5, duration: 3 },
    desc: "Tekad membara: meningkatkan Attack MC sebesar 2.5x."
  },

  patient: {
    id: "patient",
    name: "Patient",
    shortName: "PATIENT",
    tier: 3,
    attackAttempt: 20,
    category: "DEFENSE",
    element: "SPIRIT",
    power: 0,
    hits: 1,
    accuracy: 1.00,
    critRate: 0,
    effect: { type: "UNATTACKABLE", duration: 3 },
    desc: "Ketenangan mutlak: MC tidak dapat diserang selama 3 giliran."
  },

  deep_spirit: {
    id: "deep_spirit",
    name: "Deep Spirit",
    shortName: "D.SPIRIT",
    tier: 3,
    attackAttempt: 28,
    category: "ULTIMATE",
    element: "ALMIGHTY",
    power: 99.9,
    hits: 1,
    accuracy: 1.00,
    critRate: 1.00,
    effect: { type: "BEAT_THE_BOSS", trueDamage: 99999, instantBossFinish: true },
    desc: "Puncak jiwa: menumbangkan Boss secara mutlak."
  }
};

export const CARD_LIST = Object.values(CARD_DB);

/* ==========================================================================
   HELPER FUNCTIONS
   ========================================================================== */
export function getCardById(id) {
  return CARD_DB[String(id || "").toLowerCase()] || null;
}

export function getCardByName(name) {
  const target = String(name || "").trim().toLowerCase();
  return (
    CARD_LIST.find(
      (c) => c.name.toLowerCase() === target || c.shortName.toLowerCase() === target
    ) || null
  );
}

export function getCardsByTier(tier) {
  return CARD_LIST.filter((c) => c.tier === Number(tier));
}

export function canAffordCard(currentAttackAttempt, cardIdOrName) {
  const card = getCardById(cardIdOrName) || getCardByName(cardIdOrName);
  if (!card) return false;
  return currentAttackAttempt >= card.attackAttempt;
}
