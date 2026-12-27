// Act III: Storm-Lashed Blackwood Ridge & The Weary Traveler Exterior 3D World.
// Zero-CDN moody twilight sky dome (follows player so it never clips!),
// matte organic mud/moss terrain, split-rail fences, boulders, knee-braced wrought-iron
// lantern posts, timber-framed inn with weathered plaster, barrels & firewood,
// crackling roadside campfire + fork signpost, return sanctuary arch, and explorable Barrow Mouth!
import * as THREE from 'three';
import { makeMasonryMaps, makeFlameTexture, makeGlowTexture } from './world-fx.js';

function makeMoonTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const halo = ctx.createRadialGradient(128, 128, 36, 128, 128, 126);
  halo.addColorStop(0.0, 'rgba(205, 226, 255, 0.52)');
  halo.addColorStop(0.45, 'rgba(130, 165, 225, 0.16)');
  halo.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 256, 256);

  ctx.save();
  ctx.beginPath(); ctx.arc(128, 128, 52, 0, Math.PI * 2); ctx.clip();
  const disc = ctx.createRadialGradient(112, 112, 10, 128, 128, 58);
  disc.addColorStop(0, '#f2f7ff');
  disc.addColorStop(0.75, '#cadbf7');
  disc.addColorStop(1, '#98b2dc');
  ctx.fillStyle = disc; ctx.fillRect(70, 70, 116, 116);
  ctx.fillStyle = 'rgba(120,142,178,0.24)';
  [[108, 118, 14], [142, 134, 18], [130, 102, 10], [116, 148, 11]].forEach(([x, y, r]) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTerrainTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  // Dark damp forest loam base
  ctx.fillStyle = '#171b16';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle peat / mud / moss blotches
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 10 + Math.random() * 38;
    const pick = i % 3;
    ctx.fillStyle = pick === 0
      ? 'rgba(26, 36, 22, 0.32)' // dark moss
      : pick === 1
        ? 'rgba(34, 27, 20, 0.34)' // wet earth
        : 'rgba(16, 20, 24, 0.28)'; // damp slate soil
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Fine grit, fallen pine needles & pebble noise
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(62, 74, 52, 0.24)' : 'rgba(12, 14, 12, 0.38)';
    ctx.fillRect(x, y, 2, 2 + (i % 3));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlasterTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#635647';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 4 + Math.random() * 20;
    ctx.fillStyle = i % 2 ? 'rgba(48, 38, 28, 0.14)' : 'rgba(128, 112, 92, 0.11)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = 'rgba(28, 22, 16, 0.15)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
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
  ctx.fillStyle = '#23160f'; ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#c89a4e'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, 236, 140);
  ctx.strokeStyle = 'rgba(200,154,78,0.45)'; ctx.lineWidth = 2; ctx.strokeRect(18, 18, 220, 124);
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

function makeTrailSignTexture(label) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2c1e14'; ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#8b6e45'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#eed9ad';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 33);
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
    this.campFlames = [];
    this.campLight = null;
    this.smoke = [];
    this.rainGeo = null;
    this.lightning = null;
    this.sky = null;
    this.nextFlash = 6 + Math.random() * 5;
    this.flashAmt = 0;

    this.spawnPos = new THREE.Vector3(0, 1.65, 16.5);
    this.tavernDoor = new THREE.Vector3(0, 0, -5.2);
    this.campfirePos = new THREE.Vector3(-5.0, 0, -1.6);
    this.barrowPos = new THREE.Vector3(-12.2, 0, -21.2);
    this.sanctuaryArch = new THREE.Vector3(0, 0, 19.8);

    this._build();
  }

  _makeSkyTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#070b18');
    g.addColorStop(0.55, '#131d36');
    g.addColorStop(0.86, '#23314f');
    g.addColorStop(1, '#101624');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(64,88,132,0.18)' : 'rgba(8,12,24,0.32)';
      ctx.beginPath();
      ctx.ellipse(Math.random() * 512, 60 + Math.random() * 115, 65 + Math.random() * 115, 12 + Math.random() * 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  clampWalk(x, z) {
    let cx = Math.max(-16.2, Math.min(16.2, x));
    let cz = Math.max(-21.2, Math.min(19.4, z));
    // AABB collision box around The Weary Traveler footprint (walk cleanly around west/east side!)
    const minX = -5.55, maxX = 5.55, minZ = -13.6, maxZ = -6.0;
    if (cx > minX && cx < maxX && cz > minZ && cz < maxZ) {
      const dLeft = Math.abs(cx - minX);
      const dRight = Math.abs(maxX - cx);
      const dFront = Math.abs(maxZ - cz);
      const dBack = Math.abs(cz - minZ);
      const m = Math.min(dLeft, dRight, dFront, dBack);
      if (m === dFront) cz = maxZ;
      else if (m === dBack) cz = minZ;
      else if (m === dLeft) cx = minX;
      else cx = maxX;
    }
    return { x: cx, z: cz };
  }

  _build() {
    const glowTex = makeGlowTexture();
    const flameTex = makeFlameTexture();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x352218, roughness: 0.9, metalness: 0.04 });
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x453123, roughness: 0.95, metalness: 0.02 });
    const plasterMat = new THREE.MeshStandardMaterial({ map: makePlasterTexture(), roughness: 0.92, metalness: 0.02 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1b212e, roughness: 0.86, metalness: 0.14 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1b1e28, roughness: 0.48, metalness: 0.84 });
    const archMat = new THREE.MeshStandardMaterial({ color: 0x303647, roughness: 0.8, metalness: 0.18 });
    const stoneMaps = makeMasonryMaps({ cols: 6, rows: 10, repX: 5, repY: 9, dampFloor: true });

    // Twilight Storm Sky Dome (synced to player XZ so it never clips!)
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(95, 24, 16),
      new THREE.MeshBasicMaterial({ map: this._makeSkyTexture(), side: THREE.BackSide, fog: false })
    );
    this.group.add(this.sky);

    // Pale Cratered Moon Sprite
    const moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeMoonTexture(), transparent: true, depthWrite: false, fog: false
    }));
    moonSprite.position.set(-18, 25, -56);
    moonSprite.scale.set(17, 17, 1);
    this.group.add(moonSprite);

    this.lightning = new THREE.DirectionalLight(0xa8c8ff, 0.22);
    this.lightning.position.set(-20, 35, -35);
    this.group.add(this.lightning);

    // Matte Organic Mud, Peat & Moss Ridge Ground (NO giant glowing patio tiles!)
    const terrainTex = makeTerrainTexture();
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshStandardMaterial({ map: terrainTex, roughness: 0.94, metalness: 0.04 })
    );
    ground.rotation.x = -Math.PI / 2;
    this.group.add(ground);

    // Wet Cobblestone Road strictly down the trail to The Weary Traveler
    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 28),
      new THREE.MeshStandardMaterial({ map: stoneMaps.map, bumpMap: stoneMaps.bumpMap, bumpScale: 0.08, color: 0x767d8b, roughness: 0.44, metalness: 0.32 })
    );
    path.rotation.x = -Math.PI / 2; path.position.set(0, 0.025, 6.2);
    this.group.add(path);

    // Secondary mossy dirt branch leading west around the inn toward Barrow Mouth
    const barrowTrail = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 24),
      new THREE.MeshStandardMaterial({ map: terrainTex, color: 0x454038, roughness: 0.88, metalness: 0.08 })
    );
    barrowTrail.rotation.x = -Math.PI / 2;
    barrowTrail.rotation.z = 0.36;
    barrowTrail.position.set(-9.2, 0.02, -11.5);
    this.group.add(barrowTrail);

    this.group.add(new THREE.HemisphereLight(0x6484bc, 0x1a1510, 1.05));

    // Return Sanctuary Archway behind player spawn
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.45, 10, 20, Math.PI), archMat);
    arch.position.set(0, 1.4, 20.0);
    this.group.add(arch);
    const archLantern = new THREE.PointLight(0x74a8eb, 14, 14, 1.4);
    archLantern.position.set(0, 2.8, 19.2);
    this.group.add(archLantern);

    // Split-rail wooden fences bordering the cobblestone road
    for (const side of [-1, 1]) {
      for (const zStart of [14.0, 5.2]) {
        const fx = side * 3.85;
        for (const dz of [0, 3.4]) {
          const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.05, 6), barkMat);
          fp.position.set(fx, 0.52, zStart - dz); this.group.add(fp);
        }
        for (const ry of [0.42, 0.78]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 3.55), barkMat);
          rail.position.set(fx, ry, zStart - 1.7); this.group.add(rail);
        }
      }
    }

    // Mossy stone boulders scattered organically
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x353c3a, roughness: 0.94, metalness: 0.06, flatShading: true });
    [[-6.2, 11.5, 0.9], [6.8, 9.0, 1.15], [7.2, -3.5, 0.85], [-8.5, 2.8, 1.0], [-7.4, -15.5, 1.2], [9.5, -13.5, 1.3]].forEach(([x, z, s]) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
      rock.scale.set(1.2, 0.72, 1.0);
      rock.position.set(x, s * 0.28, z);
      rock.rotation.y = x * 1.1;
      this.group.add(rock);
    });

    // Medieval Knee-Braced Lantern Posts with Wrought-Iron Cages!
    for (const z of [13.2, 8.2, 3.0, -2.0]) {
      for (const side of [-1, 1]) {
        const px = side * 2.55;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 2.85, 8), woodMat);
        post.position.set(px, 1.42, z); this.group.add(post);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.085, 0.09), woodMat);
        arm.position.set(px - side * 0.34, 2.75, z); this.group.add(arm);

        // Diagonal wooden knee-brace supporting the cross-arm
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.07), woodMat);
        brace.position.set(px - side * 0.2, 2.52, z);
        brace.rotation.z = side * 0.78;
        this.group.add(brace);

        // Wrought-iron hanging lantern cage (top cap, 4 struts, base plate)
        const lx = px - side * 0.6;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 4), ironMat);
        cap.rotation.y = Math.PI / 4; cap.position.set(lx, 2.58, z); this.group.add(cap);
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.24), ironMat);
        base.position.set(lx, 2.22, z); this.group.add(base);
        for (const ox of [-0.1, 0.1]) {
          for (const oz of [-0.1, 0.1]) {
            const strut = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.34, 0.02), ironMat);
            strut.position.set(lx + ox, 2.4, z + oz); this.group.add(strut);
          }
        }
        const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        fl.position.set(lx, 2.38, z); fl.scale.set(0.24, 0.32, 1); this.group.add(fl);
        this.lanternFlames.push({ sprite: fl, phase: Math.random() * 10 });
        const hl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb354, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }));
        hl.position.set(lx, 2.38, z); hl.scale.set(1.45, 1.45, 1); this.group.add(hl);
        if (z === 8.2 || z === -2.0) {
          const pt = new THREE.PointLight(0xffa947, 13, 15, 1.4);
          pt.position.set(lx, 2.5, z); this.group.add(pt);
        }
      }
    }

    // ---------- Roadside Campfire & Wooden Trail Signpost ----------
    const cf = new THREE.Group();
    cf.position.copy(this.campfirePos);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), rockMat);
      st.position.set(Math.cos(a) * 0.68, 0.08, Math.sin(a) * 0.68);
      cf.add(st);
    }
    for (const rot of [0.3, -0.5, 1.2]) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.9, 6), barkMat);
      log.rotation.z = Math.PI / 2; log.rotation.y = rot; log.position.y = 0.1; cf.add(log);
    }
    // Seating log bench beside campfire
    const bench = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.7, 7), barkMat);
    bench.rotation.z = Math.PI / 2; bench.rotation.y = 0.35; bench.position.set(-1.35, 0.18, 0.45); cf.add(bench);
    for (let i = 0; i < 3; i++) {
      const fm = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      fm.position.set((i - 1) * 0.12, 0.44 + (i === 1 ? 0.14 : 0), (i - 1) * 0.08);
      fm.scale.set(0.45, i === 1 ? 0.72 : 0.52, 1);
      cf.add(fm);
      this.campFlames.push({ sprite: fm, baseH: i === 1 ? 0.72 : 0.52, phase: i * 2.1 });
    }
    this.campLight = new THREE.PointLight(0xff9238, 16, 13, 1.45);
    this.campLight.position.set(0, 0.9, 0);
    cf.add(this.campLight);
    this.group.add(cf);

    // Fork Trail Signpost (boards mounted cleanly in front of post with full margin)
    const sp = new THREE.Group();
    sp.position.set(-3.45, 0, -2.6);
    const spPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.35, 6), woodMat);
    spPost.position.y = 1.17; sp.add(spPost);
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.34, 0.06), new THREE.MeshBasicMaterial({ map: makeTrailSignTexture('← BARROW MOUTH') }));
    s1.position.set(-0.74, 2.04, 0.09); s1.rotation.y = 0.22; sp.add(s1);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.32, 0.06), new THREE.MeshBasicMaterial({ map: makeTrailSignTexture('TAVERN →') }));
    s2.position.set(0.76, 1.66, 0.14); s2.rotation.y = -0.14; sp.add(s2);
    this.group.add(sp);

    // ---------- The Weary Traveler Medieval Timber Tavern ----------
    const inn = new THREE.Group();
    inn.position.set(0, 0, -9.8);
    const W = 9.8, H = 4.2, D = 6.2;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.48, D + 0.4), archMat);
    plinth.position.y = 0.24; inn.add(plinth);
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), plasterMat);
    body.position.y = H / 2 + 0.24; inn.add(body);

    for (const bx of [-W / 2, -1.7, 1.7, W / 2]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, H + 0.1, D + 0.22), woodMat);
      beam.position.set(bx, H / 2 + 0.24, 0); inn.add(beam);
    }
    for (const by of [2.85, H + 0.22]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(W + 0.34, 0.26, D + 0.26), woodMat);
      cross.position.y = by; inn.add(cross);
    }

    const gableShape = new THREE.Shape();
    gableShape.moveTo(-W / 2 - 0.1, 0);
    gableShape.lineTo(W / 2 + 0.1, 0);
    gableShape.lineTo(0, 3.0);
    gableShape.closePath();
    const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(gableShape, { depth: D, bevelEnabled: false }), plasterMat);
    gable.position.set(0, H + 0.24, -D / 2); inn.add(gable);

    const kingPost = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.85, 0.2), woodMat);
    kingPost.position.set(0, H + 1.66, D / 2 + 0.08); inn.add(kingPost);
    const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, D + 1.3), woodMat);
    ridgeBeam.position.set(0, H + 3.28, 0); inn.add(ridgeBeam);

    const slopeLen = Math.hypot(W / 2 + 0.72, 3.22);
    const slopeAng = Math.atan2(3.22, W / 2 + 0.72);
    const slopeGeo = new THREE.BoxGeometry(slopeLen, 0.24, D + 1.15);
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(slopeGeo, roofMat);
      slope.position.set(side * (W / 4 + 0.22), H + 1.78, 0);
      slope.rotation.z = -side * slopeAng;
      inn.add(slope);
    }

    const winTex = makeWindowTexture();
    const winMat = new THREE.MeshBasicMaterial({ map: winTex });
    const atticWin = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.0), winMat);
    atticWin.position.set(0, H + 1.25, D / 2 + 0.06); inn.add(atticWin);
    const atticFrame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 0.14), woodMat);
    atticFrame.position.set(0, H + 0.72, D / 2 + 0.09); inn.add(atticFrame);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), archMat);
    chimney.position.set(3.2, 6.2, -1.2); inn.add(chimney);
    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 1.36), archMat);
    chimCap.position.set(3.2, 8.45, -1.2); inn.add(chimCap);

    for (const wx of [-3.3, 3.3]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2), winMat);
      win.position.set(wx, 1.75, D / 2 + 0.05); inn.add(win);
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

    const doorStep = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 1.1), archMat);
    doorStep.position.set(0, 0.12, D / 2 + 0.45); inn.add(doorStep);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.62, 2.42, 0.2), woodMat);
    door.position.set(0, 1.32, D / 2 + 0.06); inn.add(door);
    const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.28), woodMat);
    doorFrameTop.position.set(0, 2.58, D / 2 + 0.1); inn.add(doorFrameTop);
    for (const hy of [0.95, 1.95]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.05), ironMat);
      strap.position.set(-0.34, hy, D / 2 + 0.18); inn.add(strap);
    }
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 8, 16), new THREE.MeshStandardMaterial({ color: 0xe0b25a, roughness: 0.28, metalness: 0.9 }));
    handle.position.set(0.54, 1.24, D / 2 + 0.19); inn.add(handle);

    // Oak rain-barrels & stacked hearth firewood beside the tavern steps!
    for (const [bx, bz] of [[-1.65, D / 2 + 0.55], [-2.28, D / 2 + 0.36]]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.72, 10), woodMat);
      barrel.position.set(bx, 0.48, bz); inn.add(barrel);
      for (const ry of [0.3, 0.64]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.018, 6, 14), ironMat);
        hoop.rotation.x = Math.PI / 2; hoop.position.set(bx, ry, bz); inn.add(hoop);
      }
    }
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3 - row; col++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.65, 6), barkMat);
        log.rotation.x = Math.PI / 2;
        log.position.set(1.62 + col * 0.18 + row * 0.09, 0.32 + row * 0.14, D / 2 + 0.46);
        inn.add(log);
      }
    }

    const porchLight = new THREE.PointLight(0xffb454, 20, 17, 1.35);
    porchLight.position.set(0, 2.9, D / 2 + 1.8); inn.add(porchLight);

    const signArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 1.25), ironMat);
    signArm.position.set(1.78, 3.22, D / 2 + 0.58); inn.add(signArm);
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.86, 0.08),
      new THREE.MeshBasicMaterial({ map: makeTavernSignTexture() })
    );
    signBoard.position.set(1.78, 2.66, D / 2 + 1.0); inn.add(signBoard);

    const smokeTex = makeGlowTexture('rgba(160,170,190,0.4)', 'rgba(90,100,120,0.18)');
    for (let i = 0; i < 8; i++) {
      const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0.45, depthWrite: false }));
      sm.position.set(3.2, 8.6 + i * 0.9, -1.2);
      sm.scale.set(1.2 + i * 0.25, 1.2 + i * 0.25, 1);
      inn.add(sm);
      this.smoke.push({ sprite: sm, off: i * 0.8 });
    }
    this.group.add(inn);

    // ---------- Explorable Green-Torched Barrow Mouth (low rounded mossy tumulus!) ----------
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(14, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0x111a18, roughness: 0.96, metalness: 0.02 })
    );
    hill.scale.set(1.22, 0.44, 0.68);
    hill.position.set(this.barrowPos.x - 0.3, -0.35, this.barrowPos.z - 12.6);
    this.group.add(hill);
    // Flanking mossy boulders hugging the arch shoulders
    for (const [ox, os] of [[-3.3, 1.05], [3.4, 0.95]]) {
      const br = new THREE.Mesh(new THREE.DodecahedronGeometry(os, 0), rockMat);
      br.scale.set(1.25, 0.78, 1.0);
      br.position.set(this.barrowPos.x + ox, os * 0.35, this.barrowPos.z - 2.4);
      this.group.add(br);
    }
    const bArch = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.5, 8, 16, Math.PI), archMat);
    bArch.position.set(this.barrowPos.x, 0.6, this.barrowPos.z - 2.6);
    this.group.add(bArch);
    const mouthVoid = new THREE.Mesh(new THREE.CircleGeometry(2.0, 16), new THREE.MeshBasicMaterial({ color: 0x030607 }));
    mouthVoid.position.set(this.barrowPos.x, 0.85, this.barrowPos.z - 2.68);
    this.group.add(mouthVoid);
    const bStep = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.28, 1.4), archMat);
    bStep.position.set(this.barrowPos.x, 0.14, this.barrowPos.z - 2.1);
    this.group.add(bStep);
    const barrowGlow = new THREE.PointLight(0x4ef09c, 28, 24, 1.3);
    barrowGlow.position.set(this.barrowPos.x, 2.0, this.barrowPos.z - 1.2);
    this.group.add(barrowGlow);
    const barrowHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowTexture('rgba(130,255,190,0.92)', 'rgba(42,200,120,0.38)'),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    barrowHalo.position.set(this.barrowPos.x, 2.0, this.barrowPos.z - 1.6); barrowHalo.scale.set(6.4, 6.4, 1);
    this.group.add(barrowHalo);

    // Flanking green-flame braziers outside the Barrow Mouth
    for (const bx of [-2.4, 2.4]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.15, 7), ironMat);
      stand.position.set(this.barrowPos.x + bx, 0.58, this.barrowPos.z - 1.4);
      this.group.add(stand);
      const gf = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowTexture('rgba(180,255,216,1)', 'rgba(54,224,148,0.52)'),
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
      }));
      gf.position.set(this.barrowPos.x + bx, 1.32, this.barrowPos.z - 1.4);
      gf.scale.set(0.95, 1.15, 1);
      this.group.add(gf);
    }

    // ---------- Swaying Dark Pine Silhouettes ----------
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x101c18, roughness: 0.96 });
    const spots = [
      [-8.5, 12], [-12.5, 5], [-10.5, -1], [-15.5, -10], [8.5, 11], [11.5, 4], [9.5, -2], [14.5, -9],
      [-6.8, 18], [7, 17], [-16, 14], [16, 15], [7, -18], [-2.5, -25], [15, -22],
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

    // ---------- Distant Misty Pine-Ridge Silhouette Ring (softens flat horizon!) ----------
    const farPineMat = new THREE.MeshBasicMaterial({ color: 0x0b121e, transparent: true, opacity: 0.88 });
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const dist = 46 + (i % 3) * 5;
      const fp = new THREE.Mesh(new THREE.ConeGeometry(3.2 + (i % 4) * 0.6, 9 + (i % 5) * 1.8, 6), farPineMat);
      fp.position.set(Math.sin(ang) * dist, 4.2 + (i % 3) * 0.8, Math.cos(ang) * dist);
      this.group.add(fp);
    }

    // ---------- Slanted Rain / Sleet Streaks ----------
    const rainCount = 420;
    const rPos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 40;
      const ry = Math.random() * 16;
      const rz = -22 + Math.random() * 44;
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

  update(dt, t, onThunder, playerPos) {
    if (!this.group.visible) return;
    if (this.sky && playerPos) {
      this.sky.position.set(playerPos.x, 0, playerPos.z);
    }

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
      lf.sprite.scale.set(0.24 * s, 0.32 * s, 1);
    });
    this.campFlames.forEach(cf => {
      const f = 1 + Math.sin(t * 10.5 + cf.phase) * 0.18;
      cf.sprite.scale.set(0.45 * (0.94 + Math.sin(t * 7 + cf.phase) * 0.08), cf.baseH * f, 1);
    });
    if (this.campLight) {
      this.campLight.intensity = 15 + Math.sin(t * 8.4) * 2.1 + Math.cos(t * 14.2) * 0.9;
    }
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
