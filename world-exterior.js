// Act III: Storm-Lashed Blackwood Ridge & The Weary Traveler Exterior 3D World.
// Zero-CDN moody twilight sky dome, cratered pale moon sprite, lightning flashes,
// slanted rain, swaying pines, wet cobblestone trail, timber-framed tavern inn with
// symmetrical gable roof, mullioned leaded windows & painted sign, and distant Barrow Mouth!
import * as THREE from 'three';
import { makeMasonryMaps, makeFlameTexture, makeGlowTexture } from './world-fx.js';

function makeMoonTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  // Outer soft halo
  const halo = ctx.createRadialGradient(128, 128, 36, 128, 128, 126);
  halo.addColorStop(0.0, 'rgba(205, 226, 255, 0.55)');
  halo.addColorStop(0.45, 'rgba(130, 165, 225, 0.16)');
  halo.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 256, 256);

  // Clean lunar disc + subtle craters
  ctx.save();
  ctx.beginPath();
  ctx.arc(128, 128, 52, 0, Math.PI * 2);
  ctx.clip();
  const disc = ctx.createRadialGradient(112, 112, 10, 128, 128, 58);
  disc.addColorStop(0, '#f2f7ff');
  disc.addColorStop(0.75, '#cadbf7');
  disc.addColorStop(1, '#98b2dc');
  ctx.fillStyle = disc;
  ctx.fillRect(70, 70, 116, 116);
  ctx.fillStyle = 'rgba(120,142,178,0.22)';
  [[108, 118, 14], [142, 134, 18], [130, 102, 10], [116, 148, 11]].forEach(([x, y, r]) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 72, 6, 64, 64, 80);
  g.addColorStop(0, '#fff0b8');
  g.addColorStop(0.55, '#f2b14c');
  g.addColorStop(1, '#9c561a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle diamond lead lines
  ctx.strokeStyle = 'rgba(42,26,14,0.45)';
  ctx.lineWidth = 2;
  for (let i = -128; i < 256; i += 28) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 128, 128); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i + 128, 0); ctx.lineTo(i, 128); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTavernSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#23160f';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#c89a4e';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 140);
  ctx.strokeStyle = 'rgba(200,154,78,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 220, 124);
  // Small glowing lantern emblem
  const lg = ctx.createRadialGradient(128, 52, 4, 128, 52, 26);
  lg.addColorStop(0, '#ffe9a8'); lg.addColorStop(0.6, 'rgba(240,168,66,0.4)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(128, 52, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c872'; ctx.fillRect(120, 42, 16, 20);
  ctx.strokeStyle = '#785626'; ctx.lineWidth = 2; ctx.strokeRect(120, 42, 16, 20);
  ctx.fillStyle = '#f2dfb8';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE WEARY', 128, 98);
  ctx.fillText('TRAVELER', 128, 124);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BlackwoodExterior {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.pines = [];
    this.lanternFlames = [];
    this.smoke = [];
    this.rainGeo = null;
    this.lightning = null;
    this.nextFlash = 6 + Math.random() * 5;
    this.flashAmt = 0;

    this.spawnPos = new THREE.Vector3(0, 1.65, 16.5);
    this.tavernDoor = new THREE.Vector3(0, 0, -5.2);
    this.sanctuaryArch = new THREE.Vector3(0, 0, 19.8);

    this._build();
  }

  _makeSkyTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#060a16');
    g.addColorStop(0.55, '#121c34');
    g.addColorStop(0.86, '#23314f');
    g.addColorStop(1, '#101624');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 22; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(64,88,132,0.16)' : 'rgba(8,12,24,0.3)';
      ctx.beginPath();
      ctx.ellipse(Math.random() * 512, 65 + Math.random() * 115, 65 + Math.random() * 110, 12 + Math.random() * 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _build() {
    const glowTex = makeGlowTexture();
    const flameTex = makeFlameTexture();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x352218, roughness: 0.9, metalness: 0.04 });
    const plasterMat = new THREE.MeshStandardMaterial({ color: 0x5c5042, roughness: 0.92, metalness: 0.02 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1b212e, roughness: 0.86, metalness: 0.14 });
    const stoneMaps = makeMasonryMaps({ cols: 6, rows: 10, repX: 5, repY: 9, dampFloor: true });

    // Twilight Storm Sky Dome + Clean Cratered Moon Sprite (zero seam clipping!)
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(75, 24, 16),
      new THREE.MeshBasicMaterial({ map: this._makeSkyTexture(), side: THREE.BackSide, fog: false })
    );
    this.group.add(sky);

    const moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeMoonTexture(), transparent: true, depthWrite: false, fog: false
    }));
    moonSprite.position.set(-16, 22, -48);
    moonSprite.scale.set(16, 16, 1);
    this.group.add(moonSprite);

    // Distant lightning fill light
    this.lightning = new THREE.DirectionalLight(0xa8c8ff, 0.22);
    this.lightning.position.set(-20, 35, -35);
    this.group.add(this.lightning);

    // Wet Mud & Cobblestone Ridge Ground
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 110),
      new THREE.MeshStandardMaterial({ map: stoneMaps.map, bumpMap: stoneMaps.bumpMap, bumpScale: 0.06, roughnessMap: stoneMaps.roughnessMap, color: 0x525a68, roughness: 0.78, metalness: 0.2 })
    );
    ground.rotation.x = -Math.PI / 2;
    this.group.add(ground);

    // Wet winding cobblestone path leading straight to The Weary Traveler
    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 28),
      new THREE.MeshStandardMaterial({ map: stoneMaps.map, bumpMap: stoneMaps.bumpMap, bumpScale: 0.08, color: 0x767d8b, roughness: 0.44, metalness: 0.32 })
    );
    path.rotation.x = -Math.PI / 2; path.position.set(0, 0.02, 6.2);
    this.group.add(path);

    // Cool moonlight + warm bounce hemisphere
    this.group.add(new THREE.HemisphereLight(0x6484bc, 0x1a1510, 1.05));

    // Return Sanctuary Archway behind player spawn
    const archMat = new THREE.MeshStandardMaterial({ color: 0x303647, roughness: 0.78, metalness: 0.2 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.45, 10, 20, Math.PI), archMat);
    arch.position.set(0, 1.4, 20.0);
    this.group.add(arch);

    // Flickering Wooden Lantern Posts lining the trail
    for (const z of [13.2, 8.2, 3.0, -2.0]) {
      for (const side of [-1, 1]) {
        const px = side * 2.55;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.75, 8), woodMat);
        post.position.set(px, 1.37, z); this.group.add(post);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.08), woodMat);
        arm.position.set(px - side * 0.3, 2.65, z); this.group.add(arm);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.24), archMat);
        cap.position.set(px - side * 0.54, 2.58, z); this.group.add(cap);
        const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        fl.position.set(px - side * 0.54, 2.38, z); fl.scale.set(0.32, 0.4, 1); this.group.add(fl);
        this.lanternFlames.push({ sprite: fl, phase: Math.random() * 10 });
        const hl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb354, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }));
        hl.position.set(px - side * 0.54, 2.38, z); hl.scale.set(1.5, 1.5, 1); this.group.add(hl);
        if (z === 8.2 || z === -2.0) {
          const pt = new THREE.PointLight(0xffa947, 13, 15, 1.4);
          pt.position.set(px - side * 0.54, 2.5, z); this.group.add(pt);
        }
      }
    }

    // ---------- The Weary Traveler Medieval Timber Tavern ----------
    const inn = new THREE.Group();
    inn.position.set(0, 0, -9.8);
    const W = 9.8, H = 4.2, D = 6.2;

    // Stone foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.48, D + 0.4), archMat);
    plinth.position.y = 0.24; inn.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), plasterMat);
    body.position.y = H / 2 + 0.24; inn.add(body);

    // Dark timber framing beams (vertical + horizontal + upper sill)
    for (const bx of [-W / 2, -1.7, 1.7, W / 2]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, H + 0.1, D + 0.22), woodMat);
      beam.position.set(bx, H / 2 + 0.24, 0); inn.add(beam);
    }
    for (const by of [2.85, H + 0.22]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(W + 0.34, 0.26, D + 0.26), woodMat);
      cross.position.y = by; inn.add(cross);
    }

    // Symmetrical Pitched Gable Roof (two angled shingle planes + ridge + gable triangles!)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-W / 2 - 0.1, 0);
    gableShape.lineTo(W / 2 + 0.1, 0);
    gableShape.lineTo(0, 3.0);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: D, bevelEnabled: false });
    const gable = new THREE.Mesh(gableGeo, plasterMat);
    gable.position.set(0, H + 0.24, -D / 2);
    inn.add(gable);

    // Central dark timber king-post & ridge beam
    const kingPost = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.85, 0.2), woodMat);
    kingPost.position.set(0, H + 1.66, D / 2 + 0.08);
    inn.add(kingPost);
    const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, D + 1.3), woodMat);
    ridgeBeam.position.set(0, H + 3.28, 0);
    inn.add(ridgeBeam);

    // Two symmetrical slate shingle roof slopes overhanging eaves cleanly
    const slopeLen = Math.hypot(W / 2 + 0.72, 3.22);
    const slopeAng = Math.atan2(3.22, W / 2 + 0.72);
    const slopeGeo = new THREE.BoxGeometry(slopeLen, 0.24, D + 1.15);
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(slopeGeo, roofMat);
      slope.position.set(side * (W / 4 + 0.22), H + 1.78, 0);
      slope.rotation.z = -side * slopeAng;
      inn.add(slope);
    }

    // Upper gable attic window (leaded glass glow)
    const winTex = makeWindowTexture();
    const winMat = new THREE.MeshBasicMaterial({ map: winTex });
    const atticWin = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.0), winMat);
    atticWin.position.set(0, H + 1.25, D / 2 + 0.06);
    inn.add(atticWin);
    const atticFrame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 0.14), woodMat);
    atticFrame.position.set(0, H + 0.72, D / 2 + 0.09); inn.add(atticFrame);

    // Stone Chimney + Rising Smoke
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), archMat);
    chimney.position.set(3.2, 6.2, -1.2); inn.add(chimney);
    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 1.36), archMat);
    chimCap.position.set(3.2, 8.45, -1.2); inn.add(chimCap);

    // Warm Glowing Leaded Mullioned Windows
    for (const wx of [-3.3, 3.3]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2), winMat);
      win.position.set(wx, 1.75, D / 2 + 0.05); inn.add(win);
      // Dark timber frame + mullion crossbars + stone sill
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 0.26), archMat);
      sill.position.set(wx, 1.1, D / 2 + 0.1); inn.add(sill);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 0.16), woodMat);
      topBar.position.set(wx, 2.38, D / 2 + 0.08); inn.add(topBar);
      const vMul = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.26, 0.14), woodMat);
      vMul.position.set(wx, 1.75, D / 2 + 0.09); inn.add(vMul);
      const hMul = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.1, 0.14), woodMat);
      hMul.position.set(wx, 1.75, D / 2 + 0.09); inn.add(hMul);

      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb347, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.position.set(wx, 1.75, D / 2 + 0.35); glow.scale.set(3.6, 2.8, 1); inn.add(glow);
    }

    // Arched Oak Door + Iron Strap Hinges + Stone Entry Steps
    const doorStep = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 1.1), archMat);
    doorStep.position.set(0, 0.12, D / 2 + 0.45); inn.add(doorStep);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.62, 2.42, 0.2), woodMat);
    door.position.set(0, 1.32, D / 2 + 0.06); inn.add(door);
    const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.28), woodMat);
    doorFrameTop.position.set(0, 2.58, D / 2 + 0.1); inn.add(doorFrameTop);
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1c1f28, roughness: 0.45, metalness: 0.85 });
    for (const hy of [0.95, 1.95]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.05), ironMat);
      strap.position.set(-0.34, hy, D / 2 + 0.18); inn.add(strap);
    }
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 8, 16), new THREE.MeshStandardMaterial({ color: 0xe0b25a, roughness: 0.28, metalness: 0.9 }));
    handle.position.set(0.54, 1.24, D / 2 + 0.19); inn.add(handle);

    const porchLight = new THREE.PointLight(0xffb454, 20, 17, 1.35);
    porchLight.position.set(0, 2.9, D / 2 + 1.8); inn.add(porchLight);

    // Painted Hanging Oak Sign ("The Weary Traveler") on Iron Bracket
    const signArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 1.25), ironMat);
    signArm.position.set(1.78, 3.22, D / 2 + 0.58); inn.add(signArm);
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.86, 0.08),
      new THREE.MeshBasicMaterial({ map: makeTavernSignTexture() })
    );
    signBoard.position.set(1.78, 2.66, D / 2 + 1.0); inn.add(signBoard);

    // Rising chimney smoke puffs
    const smokeTex = makeGlowTexture('rgba(160,170,190,0.4)', 'rgba(90,100,120,0.18)');
    for (let i = 0; i < 8; i++) {
      const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0.45, depthWrite: false }));
      sm.position.set(3.2, 8.6 + i * 0.9, -1.2);
      sm.scale.set(1.2 + i * 0.25, 1.2 + i * 0.25, 1);
      inn.add(sm);
      this.smoke.push({ sprite: sm, off: i * 0.8 });
    }
    this.group.add(inn);

    // ---------- Distant Green-Torched Barrow Mouth (quest sightline!) ----------
    const hill = new THREE.Mesh(new THREE.ConeGeometry(16, 11, 14), new THREE.MeshStandardMaterial({ color: 0x0f1420, roughness: 0.96 }));
    hill.position.set(-16, 3.2, -34);
    this.group.add(hill);
    const bArch = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.48, 8, 16, Math.PI), archMat);
    bArch.position.set(-13.2, 0.6, -24.5);
    this.group.add(bArch);
    const barrowGlow = new THREE.PointLight(0x4ef09c, 28, 26, 1.3);
    barrowGlow.position.set(-13.2, 2.1, -24.0);
    this.group.add(barrowGlow);
    const barrowHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowTexture('rgba(130,255,190,0.92)', 'rgba(42,200,120,0.38)'),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    barrowHalo.position.set(-13.2, 2.1, -24.0); barrowHalo.scale.set(6.4, 6.4, 1);
    this.group.add(barrowHalo);

    // ---------- Swaying Dark Pine Silhouettes ----------
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x101c18, roughness: 0.96 });
    const spots = [
      [-8, 12], [-12, 5], [-9, -1], [-14, -10], [8, 11], [11, 4], [9, -2], [14, -9],
      [-6.5, 18], [7, 17], [-16, 14], [16, 15], [6, -18], [-3, -24], [15, -22],
    ];
    spots.forEach(([x, z]) => {
      const p = new THREE.Group();
      p.position.set(x, 0, z);
      const s = 0.8 + Math.random() * 0.55;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.0, 6), woodMat);
      trunk.position.y = 1.0; p.add(trunk);
      for (let tier = 0; tier < 3; tier++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1 - tier * 0.45, 3.2 - tier * 0.4, 7), pineMat);
        cone.position.y = 2.6 + tier * 1.65;
        p.add(cone);
      }
      p.scale.setScalar(s);
      this.group.add(p);
      this.pines.push({ mesh: p, phase: Math.random() * 10 });
    });

    // ---------- Slanted Rain / Sleet Streaks ----------
    const rainCount = 380;
    const rPos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 34;
      const ry = Math.random() * 16;
      const rz = -14 + Math.random() * 34;
      const idx = i * 6;
      rPos[idx] = rx; rPos[idx + 1] = ry; rPos[idx + 2] = rz;
      rPos[idx + 3] = rx - 0.14; rPos[idx + 4] = ry - 0.85; rPos[idx + 5] = rz;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    const rain = new THREE.LineSegments(
      this.rainGeo,
      new THREE.LineBasicMaterial({ color: 0x9ec0f0, transparent: true, opacity: 0.34 })
    );
    this.group.add(rain);
  }

  update(dt, t, onThunder) {
    if (!this.group.visible) return;

    const attr = this.rainGeo.attributes.position;
    for (let i = 0; i < attr.count; i += 2) {
      let y = attr.getY(i) - dt * 15;
      if (y < 0.2) y = 15 + Math.random() * 3;
      const x = attr.getX(i);
      const z = attr.getZ(i);
      attr.setY(i, y);
      attr.setXYZ(i + 1, x - 0.14, y - 0.85, z);
    }
    attr.needsUpdate = true;

    this.pines.forEach(p => { p.mesh.rotation.z = Math.sin(t * 1.1 + p.phase) * 0.032; });
    this.lanternFlames.forEach(lf => {
      const s = 0.92 + Math.sin(t * 9 + lf.phase) * 0.14;
      lf.sprite.scale.set(0.32 * s, 0.4 * s, 1);
    });
    this.smoke.forEach(sm => {
      const y = 8.6 + ((t * 1.1 + sm.off) % 7);
      sm.sprite.position.y = y;
      sm.sprite.position.x = 3.2 + (y - 8.6) * 0.35;
      sm.sprite.material.opacity = Math.max(0, 0.48 - (y - 8.6) * 0.065);
    });

    this.nextFlash -= dt;
    if (this.nextFlash <= 0) {
      this.flashAmt = 1.0;
      this.nextFlash = 8 + Math.random() * 9;
      if (onThunder) onThunder();
    }
    if (this.flashAmt > 0) {
      this.flashAmt = Math.max(0, this.flashAmt - dt * 3.4);
      this.lightning.intensity = 0.22 + this.flashAmt * 4.2;
    } else {
      this.lightning.intensity = 0.22;
    }
  }
}
