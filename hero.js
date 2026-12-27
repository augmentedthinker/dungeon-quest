// Hero classes, starting traits, weapons, armor, and persistent pack/inventory state.
(function (global) {
  'use strict';

  const HERO_SAVE_KEY = 'dungeon_quest_hero_v1';

  const WEAPONS = {
    broadsword: {
      id: 'broadsword',
      name: 'Sunforged Broadsword',
      slot: 'main',
      kind: 'Melee · Slashing',
      die: '1d8',
      stat: 'STR',
      bonusHit: 0,
      note: 'Balanced steel etched with the Lantern crest. Pairs cleanly with a Heater Shield.',
      classes: ['fighter'],
    },
    warhammer: {
      id: 'warhammer',
      name: 'Oathbreaker Maul',
      slot: 'main',
      kind: 'Heavy · Bludgeoning',
      die: '1d10',
      stat: 'STR',
      bonusHit: 0,
      twoHanded: true,
      note: 'Brutal banded iron head on ashwood haft. Crushes shields and ogre ribs alike.',
      classes: ['fighter'],
    },
    daggers: {
      id: 'daggers',
      name: 'Twin Runed Daggers',
      slot: 'main',
      kind: 'Finesse · Piercing',
      die: '1d4 + 1d4',
      stat: 'DEX',
      bonusHit: 1,
      note: 'Paired curved blades etched with ember runes. Lethal from shadow with Sneak Attack.',
      classes: ['rogue'],
    },
    shortbow: {
      id: 'shortbow',
      name: 'Yew Shortbow',
      slot: 'main',
      kind: 'Ranged · Piercing',
      die: '1d6',
      stat: 'DEX',
      bonusHit: 0,
      twoHanded: true,
      note: 'Laminated ridge yew with linen string. Strikes sentries before they spot your boots.',
      classes: ['rogue'],
    },
    staff: {
      id: 'staff',
      name: 'Ashwood Lantern-Staff',
      slot: 'main',
      kind: 'Arcane · Fire',
      die: '1d6',
      stat: 'INT',
      bonusHit: 1,
      note: 'Crowned with a living brass lantern cage. Focuses Fire Bolt and guides dark halls.',
      classes: ['wizard'],
    },
    spellblade: {
      id: 'spellblade',
      name: 'Crescent Spellblade',
      slot: 'main',
      kind: 'Finesse · Arcane',
      die: '1d6',
      stat: 'INT',
      bonusHit: 0,
      note: 'Moon-silver blade humming with blue wards. Blends quick steel with crisp incantation.',
      classes: ['wizard'],
    },
    shield: {
      id: 'shield',
      name: 'Heater Shield',
      slot: 'off',
      kind: 'Defense · +2 AC',
      acBonus: 2,
      note: 'Iron-rimmed crimson shield embossed with the gilded sun boss.',
    },
  };

  const CLASSES = {
    fighter: {
      id: 'fighter',
      name: 'Fighter',
      epithet: 'Iron Vanguard',
      baseHp: 12,
      armor: 'Chain Mail',
      baseAc: 14,
      defaultWeapon: 'broadsword',
      defaultOff: 'shield',
      weaponChoices: ['broadsword', 'warhammer'],
      stats: { STR: 16, DEX: 12, CON: 14, INT: 10, WIS: 11, CHA: 10 },
      feature: 'Second Wind (bonus-action heal, 1d10+1 HP)',
      packItem: { id: 'whetstone', name: 'Oil Whetstone', qty: 1, desc: 'Sharpens steel between bouts.' },
    },
    rogue: {
      id: 'rogue',
      name: 'Rogue',
      epithet: 'Night Strider',
      baseHp: 9,
      armor: 'Shadow Leather',
      baseAc: 13,
      defaultWeapon: 'daggers',
      defaultOff: null,
      weaponChoices: ['daggers', 'shortbow'],
      stats: { STR: 10, DEX: 16, CON: 12, INT: 13, WIS: 12, CHA: 12 },
      feature: 'Sneak Attack (+1d6 dmg with Advantage)',
      packItem: { id: 'picks', name: 'Thieves’ Picks', qty: 1, desc: 'Slips rusted barrow latches silently.' },
    },
    wizard: {
      id: 'wizard',
      name: 'Wizard',
      epithet: 'Lantern Scholar',
      baseHp: 7,
      armor: 'Ember Weave',
      baseAc: 12,
      defaultWeapon: 'staff',
      defaultOff: null,
      weaponChoices: ['staff', 'spellblade'],
      stats: { STR: 8, DEX: 12, CON: 12, INT: 16, WIS: 14, CHA: 11 },
      feature: 'Fire Bolt & Shield (+5 AC reaction)',
      packItem: { id: 'scroll', name: 'Vow Scroll', qty: 1, desc: 'Translated runes hinting at the Oath Vault.' },
    },
  };

  const TRAITS = {
    oathbound: {
      id: 'oathbound',
      name: 'Oathbound',
      desc: '+1 STR, +1 CON · Unshaken when holding the line.',
      mods: { STR: 1, CON: 1 },
    },
    fleetfoot: {
      id: 'fleetfoot',
      name: 'Fleetfoot',
      desc: '+1 DEX, +1 WIS · Quiet boots and sharp eyes in the dark.',
      mods: { DEX: 1, WIS: 1 },
    },
    starlit: {
      id: 'starlit',
      name: 'Starlit',
      desc: '+1 INT, +1 CHA · Reads hidden glyphs and wins wavering hearts.',
      mods: { INT: 1, CHA: 1 },
    },
  };

  const NAMES = {
    fighter: ['Alden', 'Rowan', 'Briar'],
    rogue:   ['Vesper', 'Kestrel', 'Sable'],
    wizard:  ['Caelum', 'Maren', 'Solis'],
  };

  const mod = (score) => Math.floor((score - 10) / 2);
  const fmtMod = (m) => (m >= 0 ? `+${m}` : `${m}`);

  class HeroState {
    constructor() {
      this.data = this._load() || this._blank();
    }

    _blank() {
      return {
        forged: false,
        name: 'Traveler',
        classId: 'fighter',
        traitId: 'oathbound',
        weaponId: 'broadsword',
        offHandId: 'shield',
        gold: 10,
        pack: [],
        questStage: 'sanctuary',
        questNote: '',
        trialCleared: false,
      };
    }

    _load() {
      try {
        const raw = localStorage.getItem(HERO_SAVE_KEY);
        return raw ? { ...this._blank(), ...JSON.parse(raw) } : null;
      } catch { return null; }
    }

    save() {
      try { localStorage.setItem(HERO_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    }

    setClass(classId) {
      if (!CLASSES[classId]) return;
      const cls = CLASSES[classId];
      this.data.classId = classId;
      this.data.weaponId = cls.defaultWeapon;
      this.data.offHandId = cls.defaultOff;
      this.data.name = NAMES[classId][0];
      this.data.pack = [
        { id: 'draught', name: 'Crimson Draught', qty: 2, desc: 'Restores 1d8 + 2 HP in battle.' },
        { id: 'torch', name: 'Tallow Torch', qty: 2, desc: 'Pushes back deep barrow dark.' },
        { id: 'compass', name: 'Brass Compass', qty: 1, desc: 'Always trembles faintly toward Blackwood.' },
        { ...cls.packItem },
      ];
      this.save();
    }

    setWeapon(weaponId) {
      const w = WEAPONS[weaponId];
      if (!w || w.slot !== 'main') return;
      this.data.weaponId = weaponId;
      // Two-handed weapons automatically unequip off-hand shield
      if (w.twoHanded) this.data.offHandId = null;
      else if (this.data.classId === 'fighter' && weaponId === 'broadsword') this.data.offHandId = 'shield';
      this.save();
    }

    setTrait(traitId) {
      if (!TRAITS[traitId]) return;
      this.data.traitId = traitId;
      this.save();
    }

    sealOath(name) {
      if (name && name.trim()) this.data.name = name.trim().slice(0, 22);
      this.data.forged = true;
      if (!this.data.pack.length) this.setClass(this.data.classId);
      this.save();
    }

    setQuest(stage, note, trialCleared) {
      if (stage) this.data.questStage = stage;
      if (typeof note === 'string') this.data.questNote = note;
      if (typeof trialCleared === 'boolean') this.data.trialCleared = trialCleared;
      this.save();
    }

    resetJourney() {
      this.data = this._blank();
      try { localStorage.removeItem(HERO_SAVE_KEY); } catch {}
    }

    getComputed() {
      const cls = CLASSES[this.data.classId] || CLASSES.fighter;
      const trait = TRAITS[this.data.traitId] || TRAITS.oathbound;
      const main = WEAPONS[this.data.weaponId] || WEAPONS[cls.defaultWeapon];
      const off = this.data.offHandId ? WEAPONS[this.data.offHandId] : null;

      const stats = {};
      for (const k of ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA']) {
        stats[k] = cls.stats[k] + (trait.mods[k] || 0);
      }
      const hp = cls.baseHp + Math.max(0, mod(stats.CON) - mod(cls.stats.CON));
      const ac = cls.baseAc + (off?.acBonus || 0) + (this.data.classId !== 'fighter' ? Math.max(0, mod(stats.DEX) - 1) : 0);
      const silverEdge = (this.data.pack || []).some(p => p.id === 'silver-edge') ? 1 : 0;
      const atkMod = 2 + mod(stats[main.stat]) + (main.bonusHit || 0) + silverEdge;

      return { ...this.data, cls, trait, main, off, stats, hp, ac, atkMod, silverEdge: !!silverEdge };
    }
  }

  global.DQ_WEAPONS = WEAPONS;
  global.DQ_CLASSES = CLASSES;
  global.DQ_TRAITS = TRAITS;
  global.DQ_NAMES = NAMES;
  global.DQ_MOD = mod;
  global.DQ_FMT_MOD = fmtMod;
  global.HeroState = HeroState;
})(window);
