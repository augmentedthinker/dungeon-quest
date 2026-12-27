// Mythic Dark-Fantasy Opponent: Floating Barrow Wraith-Knight.
// Sculpted with tapered angular gothic plate, vertical emerald soul-fissure,
// stacked swept pauldrons, jagged tattered hovering shroud over feathered mist,
// Nazgul-style hooded war-helm with slanted glowing eye slits, curved runed falchion,
// and beveled octagonal buckler.
import * as THREE from 'three';
import { makeGlowTexture } from './world-fx.js';

function makeSoftMistTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  g.addColorStop(0.0, 'rgba(72, 224, 154, 0.34)');
  g.addColorStop(0.35, 'rgba(32, 92, 78, 0.24)');
  g.addColorStop(0.7, 'rgba(18, 28, 44, 0.08)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BarrowSentinel {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.shards = [];
    this.strips = [];
    this.state = 'idle'; // 'idle' | 'windup' | 'attack' | 'hit' | 'guard' | 'dead'
    this.timer = 0;
    this.flash = 0;
    this.basePos = new THREE.Vector3(0, 0.34, -20.2);

    this.armorMat = new THREE.MeshStandardMaterial({ color: 0x2a3142, roughness: 0.44, metalness: 0.82, flatShading: true });
    this.darkIron = new THREE.MeshStandardMaterial({ color: 0x1a1f2c, roughness: 0.56, metalness: 0.74, flatShading: true });
    this.cloakMat = new THREE.MeshStandardMaterial({ color: 0x12151f, roughness: 0.94, metalness: 0.06, side: THREE.DoubleSide });
    this.brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a454, roughness: 0.34, metalness: 0.86 });
    this.bladeMat = new THREE.MeshStandardMaterial({ color: 0xbac6da, roughness: 0.2, metalness: 0.95 });
    this.soulMat = new THREE.MeshBasicMaterial({ color: 0x62f5ae });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0x7effc2 });

    this._buildBody();
    this.group.position.copy(this.basePos);
  }

  _buildBody() {
    this.rig = new THREE.Group();
    this.group.add(this.rig);

    const glowTex = makeGlowTexture('rgba(160,255,212,1)', 'rgba(42,208,136,0.4)');
    this.mistTex = makeSoftMistTexture();

    // Soft feathered ethereal mist pooling beneath the hovering shroud
    this.mistRing = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({ map: this.mistTex, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.mistRing.rotation.x = -Math.PI / 2;
    this.mistRing.position.y = 0.04;
    this.group.add(this.mistRing);

    // Core dark shroud column (narrower waist -> drifting hem)
    const shroudPts = [
      new THREE.Vector2(0.46, 0.0),
      new THREE.Vector2(0.40, 0.36),
      new THREE.Vector2(0.28, 0.84),
      new THREE.Vector2(0.24, 1.25),
    ];
    const innerShroud = new THREE.Mesh(new THREE.LatheGeometry(shroudPts, 8), this.cloakMat);
    innerShroud.position.y = 0.14;
    this.rig.add(innerShroud);

    // Jagged tattered hanging robe panels around circumference (breaks cone silhouette!)
    const stripShape = new THREE.Shape();
    stripShape.moveTo(-0.14, 0);
    stripShape.lineTo(0.14, 0);
    stripShape.lineTo(0.18, -0.78);
    stripShape.lineTo(0.05, -1.16);
    stripShape.lineTo(-0.02, -0.88);
    stripShape.lineTo(-0.12, -1.24);
    stripShape.lineTo(-0.18, -0.74);
    stripShape.closePath();
    const stripGeo = new THREE.ShapeGeometry(stripShape);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const st = new THREE.Mesh(stripGeo, this.cloakMat);
      st.position.set(Math.sin(ang) * 0.34, 1.32, Math.cos(ang) * 0.28);
      st.rotation.y = ang;
      st.rotation.x = 0.1 + (i % 2) * 0.08;
      this.rig.add(st);
      this.strips.push({ mesh: st, baseRx: st.rotation.x, phase: i * 0.9 });
    }

    // Long flowing back mantle cape
    const capeShape = new THREE.Shape();
    capeShape.moveTo(-0.48, 0);
    capeShape.lineTo(0.48, 0);
    capeShape.lineTo(0.68, -1.65);
    capeShape.lineTo(0.32, -1.42);
    capeShape.lineTo(0.06, -1.84);
    capeShape.lineTo(-0.28, -1.45);
    capeShape.lineTo(-0.62, -1.72);
    capeShape.closePath();
    const cape = new THREE.Mesh(new THREE.ShapeGeometry(capeShape), this.cloakMat);
    cape.position.set(0, 2.02, -0.26);
    cape.rotation.x = 0.16;
    this.rig.add(cape);
    this.strips.push({ mesh: cape, baseRx: 0.16, phase: 0.4 });

    // Angular faceted Gothic Cuirass (NOT a round teal ball!)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.27, 0.88, 6), this.armorMat);
    torso.scale.set(1.06, 1, 0.68);
    torso.position.y = 1.62;
    this.rig.add(torso);

    // Dark iron central tabard sash hanging down the front
    const tabard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.92, 0.06), this.darkIron);
    tabard.position.set(0, 1.06, 0.24);
    this.rig.add(tabard);
    const tabardTip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 4), this.darkIron);
    tabardTip.rotation.z = Math.PI;
    tabardTip.rotation.y = Math.PI / 4;
    tabardTip.position.set(0, 0.52, 0.24);
    this.rig.add(tabardTip);

    // Vertical Gothic Soul-Fissure & angled rib-plates glowing softly from within
    this.soulCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), this.soulMat);
    this.soulCore.scale.set(0.7, 1.45, 0.5);
    this.soulCore.position.set(0, 1.68, 0.27);
    this.rig.add(this.soulCore);

    this.soulHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x62f5ae, transparent: true, opacity: 0.62,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this.soulHalo.position.set(0, 1.68, 0.34);
    this.soulHalo.scale.set(0.78, 1.05, 1);
    this.rig.add(this.soulHalo);

    for (const side of [-1, 1]) {
      // Angled armor chest-flank plates framing the soul fissure
      const flank = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.54, 0.14), this.darkIron);
      flank.position.set(side * 0.21, 1.66, 0.24);
      flank.rotation.y = -side * 0.32;
      flank.rotation.z = -side * 0.14;
      this.rig.add(flank);

      const brassTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.58, 0.16), this.brassMat);
      brassTrim.position.set(side * 0.11, 1.66, 0.26);
      brassTrim.rotation.z = -side * 0.14;
      this.rig.add(brassTrim);

      // Menacing layered angular gothic pauldrons (2 stacked plates + subtle brass spur)
      const pTop = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.36, 5), this.armorMat);
      pTop.scale.set(1.25, 0.85, 0.95);
      pTop.position.set(side * 0.56, 2.04, 0.02);
      pTop.rotation.z = -side * 0.68;
      this.rig.add(pTop);

      const pLow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.36), this.darkIron);
      pLow.position.set(side * 0.64, 1.84, 0.02);
      pLow.rotation.z = -side * 0.52;
      this.rig.add(pLow);

      const spur = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.22, 4), this.brassMat);
      spur.position.set(side * 0.62, 2.18, -0.02);
      spur.rotation.z = -side * 0.34;
      this.rig.add(spur);
    }

    // Tall pointed Nazgul-style Hooded Cowl + Void Face + Slanted Glowing Eye Slits
    this.head = new THREE.Group();
    this.head.position.set(0, 2.26, 0.06);

    const hoodPts = [
      new THREE.Vector2(0.32, -0.14),
      new THREE.Vector2(0.30, 0.12),
      new THREE.Vector2(0.24, 0.34),
      new THREE.Vector2(0.11, 0.54),
      new THREE.Vector2(0.0, 0.66),
    ];
    const hood = new THREE.Mesh(new THREE.LatheGeometry(hoodPts, 7), this.cloakMat);
    hood.scale.set(1.0, 1.0, 1.15);
    hood.position.set(0, 0.02, -0.08);
    hood.rotation.x = -0.22;
    this.head.add(hood);

    // Pitch-black shadow void inside the cowl (no frowny gold bar!)
    const voidFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.17, 0.36, 6),
      new THREE.MeshBasicMaterial({ color: 0x04050a })
    );
    voidFace.position.set(0, 0.02, 0.08);
    this.head.add(voidFace);

    // Angular dark iron crown circlet peeking under hood brow
    const crownBand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.06), this.brassMat);
    crownBand.position.set(0, 0.19, 0.22);
    crownBand.rotation.x = 0.12;
    this.head.add(crownBand);

    for (const hs of [-1, 1]) {
      // Narrow slanted spectral eye slits (far more menacing than round dots!)
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.019, 0.02), this.eyeMat);
      slit.position.set(hs * 0.068, 0.06, 0.24);
      slit.rotation.z = -hs * 0.24;
      this.head.add(slit);

      const eg = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: 0x7effc2, transparent: true, opacity: 0.65,
        blending: THREE.AdditiveBlending, depthWrite: false
      }));
      eg.position.set(hs * 0.068, 0.06, 0.27);
      eg.scale.set(0.22, 0.11, 1);
      this.head.add(eg);
    }
    this.rig.add(this.head);

    // Right Arm + Curved ExtrudeGeometry Runed Falchion
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(-0.62, 1.78, 0.08);
    const rGaunt = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.62, 6), this.darkIron);
    rGaunt.position.set(0, -0.28, 0.14);
    rGaunt.rotation.x = -0.5;
    this.rightArm.add(rGaunt);

    const falchion = new THREE.Group();
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.04, 0);
    bladeShape.lineTo(0.065, 0);
    bladeShape.quadraticCurveTo(0.21, 0.58, 0.04, 1.46);
    bladeShape.quadraticCurveTo(-0.09, 0.88, -0.04, 0);
    const fGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
    const fBlade = new THREE.Mesh(fGeo, this.bladeMat);
    fBlade.position.y = 0.08;
    falchion.add(fBlade);
    const fRune = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.82, 0.042), this.soulMat);
    fRune.position.set(0.032, 0.58, 0.013);
    falchion.add(fRune);
    const fGuard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.075), this.brassMat);
    fGuard.position.set(0.02, 0.06, 0.013);
    falchion.add(fGuard);
    const fGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.3, 8), this.cloakMat);
    fGrip.position.set(0.01, -0.1, 0.013);
    falchion.add(fGrip);
    falchion.position.set(0, -0.45, 0.38);
    falchion.rotation.x = 0.78;
    falchion.rotation.z = 0.16;
    this.rightArm.add(falchion);
    this.rig.add(this.rightArm);

    // Left Arm + Beveled Octagonal Iron Buckler
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(0.62, 1.78, 0.08);
    const lGaunt = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.62, 6), this.darkIron);
    lGaunt.position.set(0, -0.28, 0.14);
    lGaunt.rotation.x = -0.5;
    this.leftArm.add(lGaunt);
    const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.055, 8), this.armorMat);
    buckler.rotation.x = Math.PI / 2;
    buckler.position.set(0.08, -0.4, 0.42);
    const bRim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.024, 8, 8), this.brassMat);
    bRim.position.set(0.08, -0.4, 0.45);
    const bBoss = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.11, 6), this.brassMat);
    bBoss.rotation.x = Math.PI / 2;
    bBoss.position.set(0.08, -0.4, 0.49);
    this.leftArm.add(buckler, bRim, bBoss);
    this.rig.add(this.leftArm);
  }

  spawn() {
    this.clearShards();
    this.rig.visible = true;
    this.mistRing.visible = true;
    this.group.visible = true;
    this.group.position.copy(this.basePos);
    this.rig.rotation.set(0, 0, 0);
    this.state = 'idle';
    this.timer = 0;
    this.setTelegraph(false);
  }

  hide() {
    this.clearShards();
    this.group.visible = false;
  }

  setTelegraph(isHeavy) {
    const col = isHeavy ? 0xff7044 : 0x7effc2;
    this.eyeMat.color.setHex(col);
    this.soulMat.color.setHex(col);
    this.soulHalo.material.color.setHex(col);
    this.state = isHeavy ? 'windup' : 'idle';
  }

  triggerAttack() { this.state = 'attack'; this.timer = 0; }
  triggerHit()    { this.state = 'hit'; this.timer = 0; this.flash = 1; }
  triggerGuard()  { this.state = 'guard'; this.timer = 0; }

  triggerDefeat() {
    this.state = 'dead';
    this.timer = 0;
    this.rig.visible = false;
    this.mistRing.visible = false;
    this.clearShards();
    const shardGeo = new THREE.OctahedronGeometry(0.14, 0);
    for (let i = 0; i < 30; i++) {
      const mat = i % 3 === 0 ? this.brassMat : (i % 4 === 0 ? this.soulMat : this.armorMat);
      const m = new THREE.Mesh(shardGeo, mat);
      m.position.set((Math.random() - 0.5) * 0.9, 0.6 + Math.random() * 1.9, (Math.random() - 0.5) * 0.5);
      m.userData.vel = new THREE.Vector3((Math.random() - 0.5) * 4.4, 1.8 + Math.random() * 3.4, (Math.random() - 0.5) * 3.8);
      m.userData.rot = new THREE.Vector3(Math.random() * 7, Math.random() * 7, Math.random() * 7);
      this.group.add(m);
      this.shards.push(m);
    }
  }

  clearShards() {
    for (const s of this.shards) this.group.remove(s);
    this.shards = [];
  }

  update(dt, t) {
    if (!this.group.visible) return;
    this.timer += dt;

    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 5.2);
      this.armorMat.emissive.setHex(0xffffff);
      this.armorMat.emissiveIntensity = this.flash * 0.95;
    } else {
      this.armorMat.emissiveIntensity = 0;
    }

    if (this.state === 'dead') {
      for (const s of this.shards) {
        s.userData.vel.y -= 9.2 * dt;
        s.position.addScaledVector(s.userData.vel, dt);
        if (s.position.y < 0.05) { s.position.y = 0.05; s.userData.vel.y *= -0.3; s.userData.vel.x *= 0.7; s.userData.vel.z *= 0.7; }
        s.rotation.x += s.userData.rot.x * dt;
        s.rotation.y += s.userData.rot.y * dt;
      }
      return;
    }

    // Ethereal hovering sway, billowing shroud strips & soul-core pulse
    this.rig.position.y = 0.16 + Math.sin(t * 2.0) * 0.09;
    this.head.rotation.y = Math.sin(t * 0.85) * 0.12;
    this.soulCore.rotation.y += dt * 1.4;
    const hS = 0.78 + Math.sin(t * 3.8) * 0.12;
    this.soulHalo.scale.set(hS, hS * 1.32, 1);
    this.mistRing.rotation.z += dt * 0.25;
    this.strips.forEach(st => {
      st.mesh.rotation.x = st.baseRx + Math.sin(t * 2.4 + st.phase) * 0.07;
    });
    this.group.position.z = this.basePos.z;
    this.rig.rotation.x = 0;

    if (this.state === 'windup') {
      this.rightArm.rotation.x += (-1.38 - this.rightArm.rotation.x) * Math.min(1, dt * 6);
      this.leftArm.rotation.x += (-0.3 - this.leftArm.rotation.x) * Math.min(1, dt * 6);
      this.rig.rotation.x = -0.09 + Math.sin(t * 9) * 0.025;
    } else if (this.state === 'guard') {
      this.leftArm.rotation.x += (-0.98 - this.leftArm.rotation.x) * Math.min(1, dt * 7);
      this.rightArm.rotation.x += (0.1 - this.rightArm.rotation.x) * Math.min(1, dt * 7);
      if (this.timer > 1.2) this.state = 'idle';
    } else if (this.state === 'attack') {
      const p = this.timer / 0.52;
      if (p < 0.45) {
        const k = p / 0.45;
        this.group.position.z = this.basePos.z + k * 1.45;
        this.rightArm.rotation.x = -1.1 + k * 2.1;
        this.rig.rotation.x = k * 0.16;
      } else if (p < 1) {
        const k = (p - 0.45) / 0.55;
        this.group.position.z = this.basePos.z + (1 - k) * 1.45;
        this.rightArm.rotation.x = 1.0 * (1 - k);
        this.rig.rotation.x = 0.16 * (1 - k);
      } else this.state = 'idle';
    } else if (this.state === 'hit') {
      const p = this.timer / 0.36;
      this.group.position.z = this.basePos.z - Math.sin(p * Math.PI) * 0.42;
      this.rig.rotation.x = -Math.sin(p * Math.PI) * 0.18;
      if (p >= 1) this.state = 'idle';
    } else {
      this.rightArm.rotation.x += (Math.sin(t * 1.8) * 0.08 - this.rightArm.rotation.x) * Math.min(1, dt * 5);
      this.leftArm.rotation.x += (-Math.sin(t * 1.8) * 0.06 - this.leftArm.rotation.x) * Math.min(1, dt * 5);
    }
  }
}
