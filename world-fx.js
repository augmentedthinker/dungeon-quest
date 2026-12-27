// Zero-CDN procedural environment reflections, multi-map PBR textures,
// volumetric god-ray shaft, swaying banners, and layered billboard flames.
import * as THREE from 'three';

export function buildWarmTwilightPMREM(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b0f1b);

  // Overhead cool moon-slate zenith glow
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(12, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x1b2740, side: THREE.BackSide })
  );
  envScene.add(skyDome);

  // Warm hearth amber light panels along lower sides (makes brass/steel gleam!)
  const warmMat = new THREE.MeshBasicMaterial({ color: 0xffb354 });
  const hotMat = new THREE.MeshBasicMaterial({ color: 0xffe09c });
  const coolMat = new THREE.MeshBasicMaterial({ color: 0x6ea6f0 });

  for (const x of [-6, 6]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.2), warmMat);
    panel.position.set(x, -0.5, 0);
    panel.lookAt(0, 0, 0);
    envScene.add(panel);
  }
  // Overhead golden altar bounce + back rim accent
  const topWarm = new THREE.Mesh(new THREE.CircleGeometry(2.8, 16), hotMat);
  topWarm.position.set(0, 5.5, -2.5);
  topWarm.rotation.x = Math.PI / 2;
  envScene.add(topWarm);

  const backCool = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 4), coolMat);
  backCool.position.set(0, 1.5, -7);
  backCool.lookAt(0, 0, 0);
  envScene.add(backCool);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

// Paired color + bump + roughness maps for damp worn flagstones & chiseled walls
export function makeMasonryMaps(opts = {}) {
  const size = 512;
  const cols = opts.cols || 4;
  const rows = opts.rows || 6;
  const dampFloor = !!opts.dampFloor;

  const cCol = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  [cCol, cBump, cRough].forEach(c => { c.width = size; c.height = size; });

  const colCtx = cCol.getContext('2d');
  const bumpCtx = cBump.getContext('2d');
  const roughCtx = cRough.getContext('2d');

  // Mortar base
  colCtx.fillStyle = '#0e1118';
  colCtx.fillRect(0, 0, size, size);
  bumpCtx.fillStyle = '#141414';
  bumpCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#e8e8e8';
  roughCtx.fillRect(0, 0, size, size);

  const cw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const s = (Math.random() - 0.5) * 26;
      const rr = Math.max(18, Math.min(82, (dampFloor ? 44 : 42) + s));
      const rg = Math.max(20, Math.min(86, (dampFloor ? 48 : 45) + s));
      const rb = Math.max(26, Math.min(98, (dampFloor ? 60 : 56) + s));

      const x = c * cw + off;
      const y = r * rh;
      const pad = 4;

      // Chiseled beveled stone face
      colCtx.fillStyle = `rgb(${rr | 0},${rg | 0},${rb | 0})`;
      colCtx.fillRect(x + pad, y + pad, cw - pad * 2, rh - pad * 2);

      // Subtle warm-edge highlight bevel
      colCtx.fillStyle = 'rgba(255,245,225,0.05)';
      colCtx.fillRect(x + pad, y + pad, cw - pad * 2, 4);
      colCtx.fillStyle = 'rgba(0,0,0,0.16)';
      colCtx.fillRect(x + pad, y + rh - pad - 5, cw - pad * 2, 5);

      const bv = Math.max(120, Math.min(235, 175 + s * 1.4)) | 0;
      bumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bumpCtx.fillRect(x + pad, y + pad, cw - pad * 2, rh - pad * 2);

      const rv = dampFloor
        ? (Math.random() < 0.35 ? 65 + Math.random() * 45 : 135 + Math.random() * 55) | 0
        : (185 + Math.random() * 48) | 0;
      roughCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      roughCtx.fillRect(x + pad, y + pad, cw - pad * 2, rh - pad * 2);

      // Mineral grain & micro-cracks
      for (let k = 0; k < 20; k++) {
        const px = x + pad + Math.random() * (cw - pad * 2);
        const py = y + pad + Math.random() * (rh - pad * 2);
        colCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.036)' : 'rgba(0,0,0,0.11)';
        colCtx.fillRect(px, py, 3 + Math.random() * 10, 2 + Math.random() * 4);
        bumpCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.18)';
        bumpCtx.fillRect(px, py, 4 + Math.random() * 8, 2 + Math.random() * 4);
      }
      // Faint hairline fracture on occasional stones
      if (Math.random() < 0.28) {
        colCtx.strokeStyle = 'rgba(0,0,0,0.28)';
        colCtx.lineWidth = 1.5;
        colCtx.beginPath();
        colCtx.moveTo(x + pad + cw * 0.2, y + pad + rh * Math.random());
        colCtx.lineTo(x + pad + cw * 0.55, y + pad + rh * Math.random());
        colCtx.stroke();
      }
    }
  }

  // Soft dark damp streaks on floor center
  if (dampFloor) {
    for (let i = 0; i < 6; i++) {
      const gx = Math.random() * size;
      const gy = Math.random() * size;
      const rg = roughCtx.createRadialGradient(gx, gy, 8, gx, gy, 95);
      rg.addColorStop(0, 'rgba(35,35,35,0.75)');
      rg.addColorStop(1, 'rgba(35,35,35,0)');
      roughCtx.fillStyle = rg;
      roughCtx.fillRect(0, 0, size, size);
    }
  }

  const wrap = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repX || 1, opts.repY || 1);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: wrap(cCol, true),
    bumpMap: wrap(cBump, false),
    roughnessMap: wrap(cRough, false),
  };
}

// Woven crimson & gold brocade carpet runner texture
export function makeRunnerTexture() {
  const w = 256, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#3b1617';
  ctx.fillRect(0, 0, w, h);

  // Subtle weave striations
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,215,150,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, w, 1.5);
  }

  // Ornate double gold border bands
  ctx.fillStyle = '#c89643';
  ctx.fillRect(10, 0, 7, h);
  ctx.fillRect(w - 17, 0, 7, h);
  ctx.fillStyle = '#7d5620';
  ctx.fillRect(22, 0, 3, h);
  ctx.fillRect(w - 25, 0, 3, h);

  // Faint diamond tapestry motif down center
  ctx.strokeStyle = 'rgba(222, 174, 88, 0.24)';
  ctx.lineWidth = 2;
  for (let y = 64; y < h; y += 128) {
    ctx.beginPath();
    ctx.moveTo(w / 2, y - 38);
    ctx.lineTo(w / 2 + 34, y);
    ctx.lineTo(w / 2, y + 38);
    ctx.lineTo(w / 2 - 34, y);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w / 2, y - 16);
    ctx.lineTo(w / 2 + 14, y);
    ctx.lineTo(w / 2, y + 16);
    ctx.lineTo(w / 2 - 14, y);
    ctx.closePath();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft radial glow & contact shadow CanvasTextures
export function makeGlowTexture(inner = 'rgba(255,224,150,1)', mid = 'rgba(255,168,68,0.45)') {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function makeContactShadowTexture() {
  return makeGlowTexture('rgba(0,0,0,0.72)', 'rgba(0,0,0,0.34)');
}

// Flickering layered flame sprite texture (replaces primitive cones!)
export function makeFlameTexture() {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(48, 92, 4, 48, 72, 54);
  g.addColorStop(0, 'rgba(255,252,228,1)');
  g.addColorStop(0.28, 'rgba(255,204,92,0.92)');
  g.addColorStop(0.62, 'rgba(232,102,28,0.45)');
  g.addColorStop(1, 'rgba(180,42,10,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(48, 8);
  ctx.bezierCurveTo(80, 48, 88, 96, 48, 120);
  ctx.bezierCurveTo(8, 96, 16, 48, 48, 8);
  ctx.fill();
  return new THREE.CanvasTexture(c);
}

// Gently tattered crimson-and-gold banner texture
export function makeBannerTexture() {
  const w = 128, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  // Swallowtail banner cutout
  ctx.beginPath();
  ctx.moveTo(4, 0); ctx.lineTo(w - 4, 0);
  ctx.lineTo(w - 4, h - 42);
  ctx.lineTo(w / 2, h - 8);
  ctx.lineTo(4, h - 42);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#5a1e20');
  g.addColorStop(0.7, '#3d1416');
  g.addColorStop(1, '#240c0d');
  ctx.fillStyle = g;
  ctx.fill();

  ctx.strokeStyle = '#d9a64c';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Golden lantern emblem inside center
  ctx.strokeStyle = '#f2c872';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(w / 2, 108, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2, 72); ctx.lineTo(w / 2, 144);
  ctx.moveTo(w / 2 - 14, 108); ctx.lineTo(w / 2 + 14, 108);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft volumetric god-ray cone texture (vertical gradient, zero hard edges)
export function makeGodRayTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(255, 222, 152, 0.24)');
  g.addColorStop(0.55, 'rgba(255, 200, 118, 0.08)');
  g.addColorStop(1, 'rgba(255, 190, 98, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  return new THREE.CanvasTexture(c);
}

// Dark veined-obsidian altar top (eliminates blinding flat white PMREM glare)
export function makeObsidianTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#151821';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle smoky slate clouding
  for (let i = 0; i < 24; i++) {
    const x = Math.random() * 512, y = Math.random() * 256;
    const rg = ctx.createRadialGradient(x, y, 4, x, y, 50 + Math.random() * 80);
    rg.addColorStop(0, Math.random() > 0.4 ? 'rgba(42,48,66,0.34)' : 'rgba(10,12,18,0.4)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 512, 256);
  }

  // Delicate gold & quartz mineral veins
  for (let v = 0; v < 9; v++) {
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(218,174,96,0.22)' : 'rgba(140,158,192,0.16)';
    ctx.lineWidth = v % 3 === 0 ? 1.5 : 1.0;
    ctx.beginPath();
    let x = Math.random() * 512, y = Math.random() * 256;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.35) * 90;
      y += (Math.random() - 0.5) * 52;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
