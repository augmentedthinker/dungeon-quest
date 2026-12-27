// 5e Turn-Based Combat Engine & 3D Attack VFX for Act II: The Trial of Steel.
import * as THREE from 'three';

const roll = (sides) => Math.floor(Math.random() * sides) + 1;

export function rollDiceExpr(expr) {
  // Supports e.g. '1d8', '1d10', '1d4 + 1d4', '2d4+2'
  let total = 0;
  const parts = String(expr).replace(/\s+/g, '').split('+');
  for (const part of parts) {
    const m = part.match(/^(\d+)d(\d+)$/i);
    if (m) {
      const cnt = parseInt(m[1], 10);
      const sd = parseInt(m[2], 10);
      for (let i = 0; i < cnt; i++) total += roll(sd);
    } else if (/^\d+$/.test(part)) {
      total += parseInt(part, 10);
    }
  }
  return Math.max(1, total);
}

export class CombatFX {
  constructor(scene) {
    this.scene = scene;
    this.active = []; // [{ mesh, age, life, update }]
  }

  _spawn(mesh, life, update) {
    this.scene.add(mesh);
    this.active.push({ mesh, age: 0, life, update });
  }

  slashArc(color = 0xffe09c, pos = new THREE.Vector3(0, 1.75, -19.8)) {
    // Double-layered crisp white-gold core + outer ember glow sweep
    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.042, 8, 28, Math.PI * 0.85),
      new THREE.MeshBasicMaterial({ color: 0xfff8e2, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    inner.position.copy(pos);
    inner.rotation.set(0.45, 0.38, -0.8);
    this._spawn(inner, 0.32, (m, p) => {
      m.rotation.z = -1.4 + p * 2.6;
      m.scale.setScalar(0.85 + p * 0.45);
      m.material.opacity = 1 - p;
    });

    const outer = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.11, 8, 28, Math.PI * 0.88),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    outer.position.copy(pos);
    outer.rotation.set(0.25, 0.1, -0.8);
    this._spawn(outer, 0.38, (m, p) => {
      m.rotation.z = -1.3 + p * 2.5;
      m.scale.setScalar(0.82 + p * 0.56);
      m.material.opacity = (1 - p) * 0.6;
    });
  }

  shockwave(color = 0xffb858, pos = new THREE.Vector3(0, 0.36, -20.2)) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.25, 0.5, 32),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(pos);
    this._spawn(mesh, 0.46, (m, p) => {
      m.scale.setScalar(1 + p * 4.8);
      m.material.opacity = (1 - p) * 0.9;
    });
  }

  projectile(color = 0xff9b32, from = new THREE.Vector3(0.4, 1.45, -16.8), to = new THREE.Vector3(0, 1.85, -20.2), isArrow = false) {
    const geo = isArrow ? new THREE.CylinderGeometry(0.02, 0.02, 0.85, 6) : new THREE.SphereGeometry(0.16, 12, 10);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }));
    if (isArrow) mesh.rotation.x = Math.PI / 2;
    mesh.position.copy(from);
    this._spawn(mesh, 0.24, (m, p) => {
      m.position.lerpVectors(from, to, p);
      if (!isArrow) m.scale.setScalar(1 + Math.sin(p * Math.PI) * 0.6);
      if (p > 0.88) m.material.opacity = (1 - p) / 0.12;
    });
  }

  sparks(color = 0xffd27a, origin = new THREE.Vector3(0, 1.75, -19.8), count = 18) {
    const geo = new THREE.OctahedronGeometry(0.055, 0);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending }));
      m.position.copy(origin);
      const vel = new THREE.Vector3((Math.random() - 0.5) * 5.2, 0.8 + Math.random() * 3.8, (Math.random() - 0.5) * 3.6);
      this._spawn(m, 0.45 + Math.random() * 0.2, (mesh, p, dt) => {
        vel.y -= 7.5 * dt;
        mesh.position.addScaledVector(vel, dt);
        mesh.material.opacity = 1 - p;
        mesh.scale.setScalar(1 - p * 0.7);
      });
    }
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i];
      fx.age += dt;
      const p = Math.min(1, fx.age / fx.life);
      fx.update(fx.mesh, p, dt);
      if (p >= 1) {
        this.scene.remove(fx.mesh);
        fx.mesh.geometry?.dispose?.();
        fx.mesh.material?.dispose?.();
        this.active.splice(i, 1);
      }
    }
  }
}

export class TrialEngine {
  constructor(heroState) {
    this.heroState = heroState;
    this.active = false;
    this.cleared = false;
    this.reset();
  }

  reset() {
    const h = this.heroState.getComputed();
    this.heroMax = h.hp;
    this.heroHp = h.hp;
    this.heroAc = h.ac;
    this.enemyMax = 30;
    this.enemyHp = 30;
    this.enemyAc = 13;
    this.guarding = false;
    this.enemyGuarding = false;
    this.advantageNext = false;
    this.arcaneWard = false;
    this.classArtUsed = false;
    this.turn = 'hero';
    this.round = 1;
    this.intent = this._pickIntent(1);
    this.over = false;
    this.victory = false;
  }

  _pickIntent(round) {
    if (round % 3 === 0) return { kind: 'heavy', label: 'The Sentinel raises its jagged cleaver — Heavy Cleave incoming' };
    if (round % 3 === 2) return { kind: 'guard', label: 'The Sentinel braces behind its buckler — Iron Guard' };
    return { kind: 'slash', label: 'The Sentinel eyes your footing — Swift Slash' };
  }

  rollInitiative() {
    const h = this.heroState.getComputed();
    const d20 = roll(20);
    const mod = window.DQ_MOD(h.stats.DEX);
    const total = d20 + mod;
    const enemyInit = roll(20) + 1;
    this.turn = total >= enemyInit ? 'hero' : 'enemy';
    return { d20, mod, total, enemyInit, heroFirst: this.turn === 'hero' };
  }

  heroStrike() {
    const h = this.heroState.getComputed();
    const r1 = roll(20);
    const r2 = this.advantageNext ? roll(20) : r1;
    const chosen = this.advantageNext ? Math.max(r1, r2) : r1;
    const hadAdv = this.advantageNext;
    this.advantageNext = false;

    const total = chosen + h.atkMod;
    const targetAc = this.enemyAc + (this.enemyGuarding ? 2 : 0);
    const isCrit = chosen === 20;
    const isHit = isCrit || (chosen !== 1 && total >= targetAc);
    let dmg = 0;

    if (isHit) {
      dmg = rollDiceExpr(h.main.die) + window.DQ_MOD(h.stats[h.main.stat]);
      if (isCrit) dmg += rollDiceExpr(h.main.die);
      if (hadAdv && h.classId === 'rogue') dmg += roll(6); // Sneak Attack!
      dmg = Math.max(2, dmg);
      this.enemyHp = Math.max(0, this.enemyHp - dmg);
    }
    this.enemyGuarding = false;

    if (this.enemyHp <= 0) { this.over = true; this.victory = true; }
    else this.turn = 'enemy';

    return { chosen, r1, r2, hadAdv, mod: h.atkMod, total, isCrit, isHit, dmg, weaponId: h.weaponId };
  }

  heroClassArt() {
    const h = this.heroState.getComputed();
    this.classArtUsed = true;
    if (h.classId === 'fighter') {
      const heal = roll(10) + 2;
      this.heroHp = Math.min(this.heroMax, this.heroHp + heal);
      this.turn = 'enemy';
      return { kind: 'heal', name: 'Second Wind', amount: heal, text: `Second Wind surges through your lungs (+${heal} HP).` };
    }
    if (h.classId === 'rogue') {
      this.advantageNext = true;
      return { kind: 'feint', name: 'Shadow Feint', text: 'You vanish into lantern-smoke! Next Strike has Advantage + Sneak Attack.' };
    }
    // Wizard: Arcane Shield + Force Bolt guaranteed 2d4+2
    this.arcaneWard = true;
    const dmg = rollDiceExpr('2d4+2');
    this.enemyHp = Math.max(0, this.enemyHp - dmg);
    if (this.enemyHp <= 0) { this.over = true; this.victory = true; }
    else this.turn = 'enemy';
    return { kind: 'arcane', name: 'Arcane Ward & Lance', dmg, text: `A blue ward rises (+5 AC) as force bolts strike for ${dmg}!` };
  }

  heroGuard() {
    this.guarding = true;
    this.turn = 'enemy';
    return { text: 'You raise your guard (+2 AC · Enemy swings at Disadvantage).' };
  }

  useDraught() {
    const pack = this.heroState.data.pack || [];
    const item = pack.find(p => (p.id === 'draught' || p.id === 'sunstone') && p.qty > 0);
    if (!item) return null;
    item.qty--;
    if (item.qty <= 0) {
      const idx = pack.indexOf(item);
      if (idx >= 0) pack.splice(idx, 1);
    }
    this.heroState.save();
    const heal = item.id === 'sunstone' ? (roll(8) + 6) : (roll(8) + 2);
    this.heroHp = Math.min(this.heroMax, this.heroHp + heal);
    if (!this.over) this.turn = 'enemy';
    return { name: item.name, heal };
  }

  enemyTurn() {
    if (this.over) return null;
    const h = this.heroState.getComputed();
    const intent = this.intent;
    this.round++;
    this.intent = this._pickIntent(this.round);

    if (intent.kind === 'guard') {
      this.enemyGuarding = true;
      this.guarding = false;
      this.arcaneWard = false;
      this.turn = 'hero';
      return { kind: 'guard', isHit: false, text: 'The Barrow Sentinel locks its buckler across its chest (+2 AC).' };
    }

    const dis = this.guarding;
    const r1 = roll(20), r2 = dis ? roll(20) : r1;
    const chosen = dis ? Math.min(r1, r2) : r1;
    const hitMod = intent.kind === 'heavy' ? 4 : 3;
    const total = chosen + hitMod;
    const targetAc = h.ac + (this.guarding ? 2 : 0) + (this.arcaneWard ? 5 : 0);
    const isCrit = chosen === 20;
    const isHit = isCrit || (chosen !== 1 && total >= targetAc);
    let dmg = 0;

    if (isHit) {
      dmg = intent.kind === 'heavy' ? (roll(8) + 3) : (roll(6) + 2);
      if (isCrit) dmg += roll(6);
      this.heroHp = Math.max(0, this.heroHp - dmg);
    }

    this.guarding = false;
    this.arcaneWard = false;

    if (this.heroHp <= 0) { this.over = true; this.victory = false; }
    else this.turn = 'hero';

    return { kind: intent.kind, chosen, total, targetAc, isHit, isCrit, dmg, blocked: !isHit && (targetAc > h.ac) };
  }

  grantVictoryLoot() {
    if (this.cleared) return;
    this.cleared = true;
    const d = this.heroState.data;
    d.gold = (d.gold || 0) + 15;
    if (!d.pack.find(p => p.id === 'barrow-key')) {
      d.pack.push({ id: 'barrow-key', name: 'Silvered Barrow Key', qty: 1, desc: 'Unlocks the Iron Threshold Gate toward Blackwood Ridge.' });
    }
    const sun = d.pack.find(p => p.id === 'sunstone');
    if (sun) sun.qty++;
    else d.pack.push({ id: 'sunstone', name: 'Sunstone Tonic', qty: 1, desc: 'Radiant draft restoring 1d8 + 6 HP.' });
    this.heroState.save();
  }
}
