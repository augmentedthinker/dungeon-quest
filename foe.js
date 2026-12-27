// Articulated 3D Armored Opponent: The Barrow Sentinel (Trial of Steel).
// Built from layered dark-forged plate silhouettes, glowing visor slit, cleaver, buckler,
// wind-up telegraph, lunge/slash animation, emissive hit-flash, and defeat shatter shards.
import * as THREE from 'three';

export class BarrowSentinel {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.shards = [];
    this.state = 'idle'; // 'idle' | 'windup' | 'attack' | 'hit' | 'guard' | 'dead'
    this.timer = 0;
    this.flash = 0;
    this.basePos = new THREE.Vector3(0, 0.28, -20.2);

    this.armorMat = new THREE.MeshStandardMaterial({ color: 0x3b4458, roughness: 0.3, metalness: 0.88 });
    this.darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.62, metalness: 0.55 });
    this.brassMat = new THREE.MeshStandardMaterial({ color: 0xe2b15d, roughness: 0.26, metalness: 0.9 });
    this.bladeMat = new THREE.MeshStandardMaterial({ color: 0xb7c2d6, roughness: 0.2, metalness: 0.96 });
    this.visorMat = new THREE.MeshBasicMaterial({ color: 0x70f8b4 });

    this._buildBody();
    this.group.position.copy(this.basePos);
  }

  _buildBody() {
    this.rig = new THREE.Group();
    this.group.add(this.rig);

    // Heavy armored greaves
    for (const lx of [-0.28, 0.28]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.84, 0.26), this.armorMat);
      leg.position.set(lx, 0.44, 0);
      this.rig.add(leg);
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.3), this.brassMat);
      knee.position.set(lx, 0.56, 0.03);
      this.rig.add(knee);
    }

    // Layered torso & waist tassets
    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.36, 8), this.darkMat);
    waist.position.y = 1.02;
    this.rig.add(waist);

    for (let i = -1; i <= 1; i++) {
      const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.06), this.armorMat);
      tasset.position.set(i * 0.24, 0.88, 0.34);
      tasset.rotation.x = -0.18;
      this.rig.add(tasset);
    }

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.78, 0.52), this.armorMat);
    chest.position.y = 1.54;
    this.rig.add(chest);

    const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 4), this.brassMat);
    chevron.rotation.x = Math.PI;
    chevron.rotation.y = Math.PI / 4;
    chevron.scale.set(1.2, 1, 0.24);
    chevron.position.set(0, 1.58, 0.28);
    this.rig.add(chevron);

    // Flared layered pauldrons
    for (const side of [-1, 1]) {
      const p1 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), this.armorMat);
      p1.scale.set(1.15, 0.78, 1.05);
      p1.position.set(side * 0.58, 1.84, 0);
      p1.rotation.z = -side * 0.32;
      this.rig.add(p1);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 18), this.brassMat);
      trim.position.set(side * 0.58, 1.8, 0.06);
      trim.rotation.x = Math.PI / 2 - 0.3;
      this.rig.add(trim);
    }

    // Crested horned greathelm with glowing visor slit
    this.head = new THREE.Group();
    this.head.position.set(0, 2.16, 0.02);
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.42, 8), this.armorMat);
    this.head.add(helm);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), this.armorMat);
    dome.position.y = 0.2;
    this.head.add(dome);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.36), this.brassMat);
    crest.position.set(0, 0.34, -0.02);
    this.head.add(crest);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.06), this.visorMat);
    visor.position.set(0, 0.04, 0.22);
    this.head.add(visor);
    for (const hs of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 6), this.brassMat);
      horn.position.set(hs * 0.22, 0.24, -0.02);
      horn.rotation.z = -hs * 0.72;
      this.head.add(horn);
    }
    this.rig.add(this.head);

    // Right Arm + Jagged Iron Cleaver
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(-0.62, 1.72, 0.08);
    const rFore = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.66, 0.2), this.darkMat);
    rFore.position.set(0, -0.32, 0.14);
    rFore.rotation.x = -0.5;
    this.rightArm.add(rFore);

    const cleaver = new THREE.Group();
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.9, 8), this.darkMat);
    haft.position.y = 0.24; cleaver.add(haft);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.92, 0.04), this.bladeMat);
    blade.position.set(0.08, 0.88, 0); cleaver.add(blade);
    const edge = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.38, 4), this.bladeMat);
    edge.rotation.y = Math.PI / 4; edge.scale.set(1.1, 1, 0.22); edge.position.set(0.08, 1.45, 0); cleaver.add(edge);
    cleaver.position.set(0, -0.45, 0.38);
    cleaver.rotation.x = 0.85;
    cleaver.rotation.z = 0.18;
    this.rightArm.add(cleaver);
    this.rig.add(this.rightArm);

    // Left Arm + Iron Buckler
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(0.62, 1.72, 0.08);
    const lFore = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.64, 0.2), this.darkMat);
    lFore.position.set(0, -0.3, 0.14);
    lFore.rotation.x = -0.5;
    this.leftArm.add(lFore);
    const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 8), this.armorMat);
    buckler.rotation.x = Math.PI / 2;
    buckler.position.set(0.08, -0.42, 0.42);
    const bBoss = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), this.brassMat);
    bBoss.scale.set(1, 1, 0.5);
    bBoss.position.set(0.08, -0.42, 0.46);
    this.leftArm.add(buckler, bBoss);
    this.rig.add(this.leftArm);
  }

  spawn() {
    this.clearShards();
    this.rig.visible = true;
    this.group.visible = true;
    this.group.position.copy(this.basePos);
    this.rig.rotation.set(0, 0, 0);
    this.rig.scale.setScalar(1);
    this.state = 'idle';
    this.timer = 0;
    this.visorMat.color.setHex(0x62f0a8);
  }

  hide() {
    this.clearShards();
    this.group.visible = false;
  }

  setTelegraph(isHeavy) {
    this.visorMat.color.setHex(isHeavy ? 0xff6b42 : 0x62f0a8);
    this.state = isHeavy ? 'windup' : 'idle';
  }

  triggerAttack() {
    this.state = 'attack';
    this.timer = 0;
  }

  triggerHit() {
    this.state = 'hit';
    this.timer = 0;
    this.flash = 1;
  }

  triggerGuard() {
    this.state = 'guard';
    this.timer = 0;
  }

  triggerDefeat() {
    this.state = 'dead';
    this.timer = 0;
    this.rig.visible = false;
    this.clearShards();
    const shardGeo = new THREE.OctahedronGeometry(0.14, 0);
    for (let i = 0; i < 28; i++) {
      const mat = i % 3 === 0 ? this.brassMat : (i % 4 === 0 ? this.visorMat : this.armorMat);
      const m = new THREE.Mesh(shardGeo, mat);
      m.position.set((Math.random() - 0.5) * 0.9, 0.6 + Math.random() * 1.8, (Math.random() - 0.5) * 0.5);
      m.userData.vel = new THREE.Vector3((Math.random() - 0.5) * 4.2, 1.8 + Math.random() * 3.4, (Math.random() - 0.5) * 3.8);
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

    // Idle breathing baseline
    this.rig.position.y = Math.sin(t * 2.1) * 0.04;
    this.head.rotation.y = Math.sin(t * 0.85) * 0.12;
    this.group.position.z = this.basePos.z;
    this.rig.rotation.x = 0;

    if (this.state === 'windup') {
      this.rightArm.rotation.x += (-1.35 - this.rightArm.rotation.x) * Math.min(1, dt * 6);
      this.leftArm.rotation.x += (-0.3 - this.leftArm.rotation.x) * Math.min(1, dt * 6);
      this.rig.rotation.x = -0.08 + Math.sin(t * 8) * 0.02;
    } else if (this.state === 'guard') {
      this.leftArm.rotation.x += (-0.95 - this.leftArm.rotation.x) * Math.min(1, dt * 7);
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
      } else {
        this.state = 'idle';
      }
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
