import * as THREE from 'three';
import { VRDialoguePanel } from './vr-ui.js';

// ---------- State & Refs ----------
const Audio = window.CorridorAudio;
const brain = new window.DMBrain();

const state = {
  awake: false,
  talking: false,
  autoWalking: false,
  modal: null,         // 'tome' | 'settings' | null
  tomeTab: 'core',
  asking: false,
  inputMode: 'pointer',
  padConnected: false,
  yaw: 0,
  pitch: 0.02,
  pos: new THREE.Vector3(0, 1.65, 2.2),
  bobPhase: 0,
  stepAccum: 0,
  dieSpinBoost: 0,
  dieLastVal: null,
  focusIdx: 0,
};

const DM_POS = new THREE.Vector3(0, 0, -23.6);
const TABLE_Z = -21.7;
const TALK_STOP_Z = -18.8;
const INTERACT_DIST = 6.2;

const keys = new Set();
const $ = (id) => document.getElementById(id);

let renderer, scene, camera, playerRig;
let torchLights = [];
let flameMeshes = [];
let dmGroup, dmEyes = [], leftHand, rightHand;
let heroD20, diceOrbit = [];
let lanternLight, dustPoints;
let isDragging = false, lastDragX = 0, lastDragY = 0;

// WebXR (Meta Quest 2) state
let vrSupported = false;
let xrSession = null;
let vrPanel = null;
let vrControllers = [];
let vrRaycaster = new THREE.Raycaster();
let vrTempMat = new THREE.Matrix4();
let vrSnapCooldown = 0;
let vrPrevButtons = new Map();
let vrMoveVec = new THREE.Vector3();
let vrFwdVec = new THREE.Vector3();
let vrRightVec = new THREE.Vector3();
let vrLastHovered = null;

// Gamepad edge memory & multi-console detection
let prevPadButtons = [];
let padRepeatDir = null, padRepeatAt = 0;
let padFamily = 'xbox';
let touchHold = { fwd: false, left: false, right: false };

function detectGamepadFamily(id) {
  const s = String(id || '').toLowerCase();
  if (/dualsense|dualshock|playstation|sony|054c/.test(s)) return 'playstation';
  if (/nintendo|switch|pro controller|joy-con|057e/.test(s)) return 'switch';
  if (/steam|valve|28de/.test(s)) return 'steamdeck';
  if (/xbox|xinput|microsoft|045e/.test(s)) return 'xbox';
  return 'generic';
}

function applyGamepadUI(pad) {
  const family = detectGamepadFamily(pad?.id);
  padFamily = family;
  document.body.dataset.padFamily = family;
  const labelMap = {
    xbox:        { pill: 'Xbox Pad',    a: 'A', b: 'B', x: 'X', y: 'Y' },
    playstation: { pill: 'PlayStation', a: '✕', b: '○', x: '□', y: '△' },
    switch:      { pill: 'Switch Pad',  a: 'A', b: 'B', x: 'X', y: 'Y' },
    steamdeck:   { pill: 'Steam Deck',  a: 'A', b: 'B', x: 'X', y: 'Y' },
    generic:     { pill: 'Gamepad',     a: 'A', b: 'B', x: 'X', y: 'Y' },
  };
  const info = labelMap[family] || labelMap.xbox;
  const pill = $('pad-pill');
  pill.classList.add('is-live');
  $('pad-label').textContent = info.pill;
  pill.title = pad?.id || info.pill;

  // Refresh glyph labels in-place across the HUD, veil, drawer, and settings
  document.querySelectorAll('.glyph-a').forEach(el => { el.textContent = info.a; });
  document.querySelectorAll('.glyph-b').forEach(el => { el.textContent = info.b; });
  document.querySelectorAll('.glyph-x').forEach(el => { el.textContent = info.x; });
  document.querySelectorAll('.glyph-y').forEach(el => { el.textContent = info.y; });
}

// ---------- Procedural Stone Textures (Zero External Assets) ----------
function makeStoneTexture(opts = {}) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const base = opts.base || '#1d222d';
  const line = opts.line || '#0c0f15';
  const cols = opts.cols || 4;
  const rows = opts.rows || 8;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = (Math.random() - 0.5) * 26;
      const br = Math.max(8, Math.min(90, 30 + shade));
      const bg = Math.max(10, Math.min(95, 34 + shade));
      const bb = Math.max(14, Math.min(110, 44 + shade));
      ctx.fillStyle = `rgb(${br | 0},${bg | 0},${bb | 0})`;
      const x = col * cw + offset;
      const y = r * rh;
      ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      // subtle mineral speckle
      for (let s = 0; s < 14; s++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(x + 4 + Math.random() * (cw - 8), y + 4 + Math.random() * (rh - 8), 3 + Math.random() * 8, 2 + Math.random() * 4);
      }
    }
  }
  ctx.strokeStyle = line;
  ctx.lineWidth = 3;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(512, r * rh); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(opts.repX || 1, opts.repY || 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlowTexture(inner = 'rgba(255,220,145,1)', mid = 'rgba(255,165,65,0.45)') {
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

// ---------- Build 3D World ----------
function initScene() {
  const canvas = $('scene-canvas');
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    $('awake-veil').innerHTML = `<div class="awake-eyebrow">WebGL Unavailable</div><h1 class="awake-title">Dark Hallway</h1><p class="awake-sub">Your browser did not provide WebGL for the 3D scene. Try opening directly in Xbox Edge or Chrome.</p>`;
    return false;
  }

  renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.xr.enabled = true;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.FogExp2(0x060810, 0.056);

  // Player rig separates locomotion/snap-turn from Quest headset head-tracking
  playerRig = new THREE.Group();
  playerRig.position.set(state.pos.x, 0, state.pos.z);
  scene.add(playerRig);

  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 80);
  camera.position.set(0, 1.65, 0);
  playerRig.add(camera);

  setupVRControllers();

  // Base cool moon-slate dream ambient so silhouettes & stonework stay readable
  const hemi = new THREE.HemisphereLight(0x6c88ba, 0x261f1a, 1.05);
  scene.add(hemi);

  const floorTex = makeStoneTexture({ base: '#2c3240', cols: 4, rows: 6, repX: 2, repY: 11 });
  const wallTex = makeStoneTexture({ base: '#2c3342', cols: 3, rows: 7, repX: 9, repY: 2 });

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex, roughness: 0.48, metalness: 0.18, bumpMap: floorTex, bumpScale: 0.05
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex, roughness: 0.85, metalness: 0.08, bumpMap: wallTex, bumpScale: 0.08
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x3b4254, roughness: 0.72, metalness: 0.22
  });

  // Floor & Ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 34), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -12.5);
  scene.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 34), trimMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, 5.2, -12.5);
  scene.add(ceil);

  // Left & Right corridor walls + subtle runner carpet toward the DM
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 5.4), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-3.2, 2.7, -12.5);
  scene.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 5.4), wallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(3.2, 2.7, -12.5);
  scene.add(rightWall);

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.6), wallMat);
  backWall.position.set(0, 2.8, 4.4);
  backWall.rotation.y = Math.PI;
  scene.add(backWall);

  // Sanctuary apse wall behind DM
  const apseMat = new THREE.MeshStandardMaterial({
    map: wallTex, color: 0x3b4152, roughness: 0.82, metalness: 0.08
  });
  const farWall = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 5.6, 18, 1, true, Math.PI * 0.5, Math.PI), apseMat);
  farWall.position.set(0, 2.8, -24.2);
  farWall.material.side = THREE.DoubleSide;
  scene.add(farWall);

  // Worn deep-crimson & amber woven runner strip guiding the eye forward
  const runner = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 25),
    new THREE.MeshStandardMaterial({ color: 0x3a1c1a, roughness: 0.94, metalness: 0.02 })
  );
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.012, -9.5);
  scene.add(runner);

  const goldEdgeMat = new THREE.MeshStandardMaterial({ color: 0xb98c44, roughness: 0.65, metalness: 0.35 });
  for (const sx of [-0.71, 0.71]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 25), goldEdgeMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(sx, 0.015, -9.5);
    scene.add(strip);
  }

  // Vaulted stone arches + pillars + iron torches
  const archGeo = new THREE.TorusGeometry(3.15, 0.28, 8, 22, Math.PI);
  const pillarGeo = new THREE.BoxGeometry(0.56, 3.8, 0.56);
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1d1e24, roughness: 0.55, metalness: 0.78 });

  const archZs = [1.5, -3.0, -7.5, -12.0, -16.5, -20.8];
  archZs.forEach((z, idx) => {
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(pillarGeo, trimMat);
      pillar.position.set(side * 2.95, 1.9, z);
      scene.add(pillar);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.76), trimMat);
      cap.position.set(side * 2.95, 3.7, z);
      scene.add(cap);

      // Wall sconces on alternating ribs so the corridor breathes between shadow and firelight
      if (idx >= 1 && idx <= 4) {
        addSconce(side * 2.62, 2.35, z, side, ironMat, idx === 2 || idx === 4 || (idx === 3 && side === 1));
      }
    }
    const arch = new THREE.Mesh(archGeo, trimMat);
    arch.position.set(0, 3.45, z);
    arch.scale.set(0.95, 0.55, 1);
    scene.add(arch);
  });

  // Raised circular Sanctuary Dais at the end
  const dais = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.45, 0.22, 28),
    new THREE.MeshStandardMaterial({ color: 0x222633, roughness: 0.62, metalness: 0.16 })
  );
  dais.position.set(0, 0.11, -23.0);
  scene.add(dais);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.72, 2.86, 40),
    new THREE.MeshBasicMaterial({ color: 0xdca752, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.23, -23.0);
  scene.add(ring);

  // Carved Stone DM Table
  const tableTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 0.14, 1.15),
    new THREE.MeshStandardMaterial({ color: 0x1e2029, roughness: 0.42, metalness: 0.28 })
  );
  tableTop.position.set(0, 1.06, TABLE_Z);
  scene.add(tableTop);

  for (const lx of [-0.95, 0.95]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.86, 0.72), trimMat);
    leg.position.set(lx, 0.58, TABLE_Z);
    scene.add(leg);
  }

  // Brass Lantern on the table (warm hero light!)
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 12), goldEdgeMat);
  lBase.position.set(-0.78, 1.17, TABLE_Z + 0.1);
  scene.add(lBase);
  const lGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.24, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd27a })
  );
  lGlass.position.set(-0.78, 1.32, TABLE_Z + 0.1);
  scene.add(lGlass);
  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 10), ironMat);
  lCap.position.set(-0.78, 1.49, TABLE_Z + 0.1);
  scene.add(lCap);

  lanternLight = new THREE.PointLight(0xffb95c, 22, 18, 1.35);
  lanternLight.position.set(-0.45, 2.0, TABLE_Z + 0.55);
  scene.add(lanternLight);

  // Soft overhead sanctuary beacon so the DM & floating dice beckon from the entrance
  const sanctuaryGlow = new THREE.PointLight(0xffc878, 16, 16, 1.4);
  sanctuaryGlow.position.set(0, 3.8, -22.2);
  scene.add(sanctuaryGlow);

  const glowTex = makeGlowTexture();
  const lanternHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffc870, transparent: true, opacity: 0.65,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  lanternHalo.position.set(-0.78, 1.34, TABLE_Z + 0.1);
  lanternHalo.scale.set(1.15, 1.15, 1);
  scene.add(lanternHalo);

  // Cool dramatic indigo-cerulean rim light behind the Dungeon Master
  const rimLight = new THREE.PointLight(0x74a8eb, 14, 14, 1.35);
  rimLight.position.set(0, 3.1, -25.8);
  scene.add(rimLight);

  // Open glowing Rules Tome on the table
  const cover = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.05, 0.44),
    new THREE.MeshStandardMaterial({ color: 0x452218, roughness: 0.72, metalness: 0.15 })
  );
  cover.position.set(0.55, 1.15, TABLE_Z + 0.08);
  cover.rotation.y = -0.22;
  scene.add(cover);
  const pages = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.04, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xf2e3c2, emissive: 0x4a3114, emissiveIntensity: 0.45, roughness: 0.9 })
  );
  pages.position.set(0.55, 1.18, TABLE_Z + 0.08);
  pages.rotation.y = -0.22;
  scene.add(pages);

  // Hovering 3D polyhedral dice above the table!
  heroD20 = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.18, 0),
    new THREE.MeshStandardMaterial({
      color: 0xf0be67, emissive: 0x8a4d12, emissiveIntensity: 0.52,
      roughness: 0.24, metalness: 0.52, flatShading: true
    })
  );
  heroD20.position.set(0.02, 1.44, TABLE_Z + 0.14);
  scene.add(heroD20);

  const wire = new THREE.LineSegments(
    new THREE.EdgesGeometry(heroD20.geometry),
    new THREE.LineBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.58 })
  );
  heroD20.add(wire);

  const smallDefs = [
    { geo: new THREE.DodecahedronGeometry(0.085, 0), color: 0x62a8e8, r: 0.46, speed: 0.8, yOff: 0.04, phase: 0 },
    { geo: new THREE.OctahedronGeometry(0.08, 0),    color: 0xe06a46, r: 0.46, speed: 0.8, yOff: -0.05, phase: Math.PI },
  ];
  smallDefs.forEach(d => {
    const m = new THREE.Mesh(
      d.geo,
      new THREE.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: 0.28, roughness: 0.3, metalness: 0.4, flatShading: true })
    );
    scene.add(m);
    diceOrbit.push({ mesh: m, ...d });
  });

  // Build articulated Hooded Dungeon Master NPC
  buildDungeonMaster();

  // Diegetic 3D dialogue panel for Meta Quest 2 WebXR
  vrPanel = new VRDialoguePanel(window.DM_PROMPTS);
  vrPanel.group.position.set(0, 1.92, TABLE_Z + 0.95);
  vrPanel.group.rotation.x = -0.06;
  scene.add(vrPanel.group);

  // Drifting golden embers / dust motes
  const count = 240;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 6.0;
    positions[i * 3 + 1] = 0.2 + Math.random() * 4.5;
    positions[i * 3 + 2] = 2.8 - Math.random() * 29.0;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      map: makeGlowTexture('rgba(255,236,185,1)', 'rgba(245,190,98,0.42)'),
      color: 0xf8d898, size: 0.14, transparent: true, opacity: 0.72,
      blending: THREE.AdditiveBlending, depthWrite: false
    })
  );
  scene.add(dustPoints);

  // Subtle opening sky-slit glow behind the starting point so the hall reads softly
  const startLight = new THREE.PointLight(0x4b6a9a, 4.5, 11, 1.8);
  startLight.position.set(0, 2.8, 3.0);
  scene.add(startLight);

  window.addEventListener('resize', onResize);
  checkWebXRSupport();
  return true;
}

// ---------- Meta Quest 2 WebXR Setup ----------
function setupVRControllers() {
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x1a1e28, roughness: 0.45, metalness: 0.5 });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf0be67, transparent: true, opacity: 0.72 });

  for (let i = 0; i < 2; i++) {
    const ctrl = renderer.xr.getController(i);
    // Sleek minimal Quest Touch silhouette + warm brass halo ring
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.12, 10), gripMat);
    body.rotation.x = Math.PI * 0.42;
    body.position.set(0, -0.02, 0.04);
    ctrl.add(body);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.004, 8, 20), ringMat);
    ring.position.set(0, 0.018, -0.015);
    ring.rotation.x = Math.PI * 0.35;
    ctrl.add(ring);

    // Subtle amber laser pointer ray (shown in VR)
    const rayGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -4.5),
    ]);
    const ray = new THREE.Line(
      rayGeo,
      new THREE.LineBasicMaterial({ color: 0xf5cb76, transparent: true, opacity: 0.55 })
    );
    ray.name = 'laser';
    ctrl.add(ray);

    ctrl.addEventListener('selectstart', () => handleVRSelect(ctrl));
    ctrl.addEventListener('squeezestart', () => {
      if (state.talking) closeConversation();
    });

    ctrl.visible = false;
    playerRig.add(ctrl);
    vrControllers.push(ctrl);
  }
}

async function checkWebXRSupport() {
  const note = $('vr-support-note');
  if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
    try {
      vrSupported = await navigator.xr.isSessionSupported('immersive-vr');
    } catch { vrSupported = false; }
  }
  if (vrSupported) {
    $('btn-enter-vr').hidden = false;
    $('btn-wake-vr').hidden = false;
    if (note) note.textContent = 'WebXR Ready: click Enter VR on your Meta Quest 2 Browser (Trigger asks DM, Grip/B closes, Left Stick walks, Right Stick snap-turns).';
  } else if (note) {
    note.textContent = 'Meta Quest 2 WebXR support is built in (playerRig locomotion, 30° snap-turn, Touch laser rays, and 3D Dialogue Tablet). Open via HTTPS (e.g. GitHub Pages) in Quest Browser to enable Enter VR.';
  }
}

async function toggleVRSession() {
  Audio.unlock();
  if (xrSession) {
    await xrSession.end().catch(() => {});
    return;
  }
  if (!vrSupported || !navigator.xr) return;
  try {
    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
    });
    xrSession = session;
    session.addEventListener('end', () => {
      xrSession = null;
      vrControllers.forEach(c => { c.visible = false; });
      $('btn-enter-vr').textContent = 'Enter VR';
      if (vrPanel) vrPanel.group.visible = false;
      camera.position.set(0, 1.65, 0);
    });
    renderer.xr.setReferenceSpaceType('local-floor');
    await renderer.xr.setSession(session);
    vrControllers.forEach(c => { c.visible = true; });
    $('btn-enter-vr').textContent = 'Exit VR';
    if (!state.awake) wakeUp();
    if (state.talking && vrPanel) vrPanel.group.visible = true;
  } catch (err) {
    console.warn('Could not start VR session:', err);
  }
}

function handleVRSelect(ctrl) {
  if (!xrSession) return;
  Audio.unlock();
  if (state.talking && vrPanel && vrPanel.group.visible) {
    vrTempMat.identity().extractRotation(ctrl.matrixWorld);
    vrRaycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
    vrRaycaster.ray.direction.set(0, 0, -1).applyMatrix4(vrTempMat);
    const hits = vrRaycaster.intersectObject(vrPanel.mesh, false);
    if (hits.length) {
      const zone = vrPanel.hitTestUV(hits[0].uv);
      if (zone) {
        if (zone.key === 'close') closeConversation();
        else askDM(zone.label, zone.key);
        return;
      }
    }
    return;
  }
  // If near the DM (or pointing at the DM/dais), open conversation tablet!
  const distToDM = Math.abs(state.pos.z - DM_POS.z);
  if (distToDM <= INTERACT_DIST + 2.2) {
    openConversation();
  }
}

function pulseVRControllers(strength = 0.35, ms = 60) {
  if (!xrSession) return;
  for (const src of xrSession.inputSources) {
    const h = src.gamepad?.hapticActuators?.[0];
    if (h && typeof h.pulse === 'function') {
      h.pulse(strength, ms).catch(() => {});
    }
  }
}

function updateVRFrame(dt) {
  if (!xrSession) return;
  vrSnapCooldown = Math.max(0, vrSnapCooldown - dt);

  // Laser hover test on the floating 3D dialogue panel
  if (state.talking && vrPanel && vrPanel.group.visible) {
    let foundHover = null;
    for (const ctrl of vrControllers) {
      vrTempMat.identity().extractRotation(ctrl.matrixWorld);
      vrRaycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
      vrRaycaster.ray.direction.set(0, 0, -1).applyMatrix4(vrTempMat);
      const hits = vrRaycaster.intersectObject(vrPanel.mesh, false);
      const ray = ctrl.getObjectByName('laser');
      if (hits.length) {
        const zone = vrPanel.hitTestUV(hits[0].uv);
        if (zone) foundHover = zone.key;
        if (ray) ray.scale.z = Math.min(1, hits[0].distance / 4.5);
      } else if (ray) {
        ray.scale.z = 1;
      }
    }
    if (foundHover !== vrLastHovered) {
      vrLastHovered = foundHover;
      vrPanel.setHovered(foundHover);
      if (foundHover) {
        Audio.uiTick();
        pulseVRControllers(0.18, 28);
      }
    }
  }

  // Quest Touch thumbstick locomotion & comfort 30° snap-turn
  for (const src of xrSession.inputSources) {
    const gp = src.gamepad;
    if (!gp) continue;
    const key = src.handedness || 'unknown';
    const prev = vrPrevButtons.get(key) || [];
    const pressed = (i) => !!(gp.buttons[i]?.pressed) && !prev[i];

    // Right controller A (btn 4) / B (btn 5), Left controller X (btn 4) / Y (btn 5)
    if (src.handedness === 'right') {
      if (pressed(4) && !state.talking && Math.abs(state.pos.z - DM_POS.z) <= INTERACT_DIST + 2.2) {
        openConversation();
      }
      if (pressed(5) && state.talking) {
        closeConversation();
      }
      const rx = gp.axes[2] || 0;
      if (Math.abs(rx) > 0.62 && vrSnapCooldown <= 0) {
        state.yaw += (rx > 0 ? -1 : 1) * (Math.PI / 6); // 30° crisp snap turn
        vrSnapCooldown = 0.28;
        Audio.uiTick();
      }
    } else if (src.handedness === 'left') {
      if (pressed(4)) {
        if (state.talking) askDM('Roll a floating d20 to show me.', 'roll');
        else triggerTableRoll();
      }
      if (!state.talking) {
        const lx = Math.abs(gp.axes[2] || 0) > 0.16 ? gp.axes[2] : 0;
        const ly = Math.abs(gp.axes[3] || 0) > 0.16 ? gp.axes[3] : 0;
        if (lx || ly) {
          camera.getWorldDirection(vrFwdVec);
          vrFwdVec.y = 0;
          vrFwdVec.normalize();
          vrRightVec.crossVectors(vrFwdVec, camera.up).normalize();
          vrMoveVec.set(0, 0, 0)
            .addScaledVector(vrFwdVec, -ly)
            .addScaledVector(vrRightVec, lx);
          const speed = 2.6;
          state.pos.x = Math.max(-2.15, Math.min(2.15, state.pos.x + vrMoveVec.x * speed * dt));
          state.pos.z = Math.max(TALK_STOP_Z - 0.1, Math.min(3.2, state.pos.z + vrMoveVec.z * speed * dt));
          state.stepAccum += Math.hypot(vrMoveVec.x, vrMoveVec.z) * speed * dt;
          if (state.stepAccum >= 1.85) {
            state.stepAccum = 0;
            Audio.step();
          }
        }
      }
    }
    vrPrevButtons.set(key, gp.buttons.map(b => !!b.pressed));
  }

  playerRig.position.set(state.pos.x, 0, state.pos.z);
  playerRig.rotation.y = state.yaw;
}

function addSconce(x, y, z, side, ironMat, withLight) {
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.06), ironMat);
  bracket.position.set(x + side * 0.14, y - 0.16, z);
  scene.add(bracket);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.16, 8), ironMat);
  cup.position.set(x, y - 0.08, z);
  scene.add(cup);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.24, 7),
    new THREE.MeshBasicMaterial({ color: 0xffd27a })
  );
  flame.position.set(x, y + 0.08, z);
  scene.add(flame);
  flameMeshes.push({ mesh: flame, phase: Math.random() * 10 });

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture(), color: 0xffad48, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  halo.position.set(x, y + 0.12, z);
  halo.scale.set(0.95, 0.95, 1);
  scene.add(halo);

  if (withLight) {
    const pt = new THREE.PointLight(0xffa445, 10.5, 12, 1.45);
    pt.position.set(x - side * 0.3, y + 0.18, z);
    scene.add(pt);
    torchLights.push({ light: pt, base: 10.5, phase: Math.random() * 10 });
  }
}

function buildDungeonMaster() {
  dmGroup = new THREE.Group();
  dmGroup.position.copy(DM_POS);
  dmGroup.position.y = 0.22; // On top of dais

  const robeMat = new THREE.MeshStandardMaterial({ color: 0x161b29, roughness: 0.9, metalness: 0.08 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x9e7535, roughness: 0.55, metalness: 0.4 });
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x05060b });

  // Flowing cloak body
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.85, 14), robeMat);
  body.position.y = 0.92;
  dmGroup.add(body);

  // Mantle & shoulders
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.58, 0.46, 12), robeMat);
  mantle.position.y = 1.48;
  dmGroup.add(mantle);

  // Gold embroidered stole down front
  const stole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.06), trimMat);
  stole.position.set(0, 1.16, 0.44);
  stole.rotation.x = -0.18;
  dmGroup.add(stole);

  // Sculpted hood & face void
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), robeMat);
  hood.scale.set(1.0, 1.12, 1.18);
  hood.position.set(0, 1.88, 0.02);
  dmGroup.add(hood);

  const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.36, 10), robeMat);
  hoodPeak.position.set(0, 1.98, -0.22);
  hoodPeak.rotation.x = -0.85;
  dmGroup.add(hoodPeak);

  const faceVoid = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 12), shadowMat);
  faceVoid.scale.set(0.95, 1.05, 0.72);
  faceVoid.position.set(0, 1.84, 0.25);
  dmGroup.add(faceVoid);

  // Subtle dark cowl rim arching forward over the shadow void
  const brim = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.055, 8, 16, Math.PI * 1.15),
    robeMat
  );
  brim.position.set(0, 1.87, 0.27);
  brim.rotation.z = -Math.PI * 0.075;
  brim.rotation.x = 0.22;
  dmGroup.add(brim);

  // Warm glinting eyes clearly peeking out from under the cowl
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd178 });
  for (const ex of [-0.064, 0.064]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), eyeMat.clone());
    eye.position.set(ex, 1.86, 0.39);
    dmGroup.add(eye);
    dmEyes.push(eye);
  }

  // Draped forearms/hands resting toward the stone table
  leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), new THREE.MeshStandardMaterial({ color: 0xc2aa90, roughness: 0.72 }));
  leftHand.position.set(-0.32, 1.32, 0.62);
  dmGroup.add(leftHand);

  rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), new THREE.MeshStandardMaterial({ color: 0xc2aa90, roughness: 0.72 }));
  rightHand.position.set(0.32, 1.32, 0.62);
  dmGroup.add(rightHand);

  scene.add(dmGroup);
}

function onResize() {
  if (!renderer || !camera) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// ---------- UI Wiring ----------
function updateModePills() {
  const live = brain.isLiveConfigured();
  const label = live ? `DM · Gemini (${brain.getModel().replace('gemini-', '')})` : 'DM · Local Tome';
  [$('dm-mode-pill'), $('drawer-source-pill')].forEach(p => {
    p.classList.toggle('is-live', live);
    p.classList.toggle('is-local', !live);
  });
  $('dm-mode-label').textContent = label;
  $('drawer-source-label').textContent = live ? 'Gemini Live' : 'Local Tome';
}

function renderPromptChips() {
  const grid = $('prompt-grid');
  grid.innerHTML = '';
  window.DM_PROMPTS.forEach((p, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'prompt-chip' + (p.id === 'roll' ? ' prompt-chip--roll' : '');
    b.dataset.promptId = p.id;
    b.textContent = p.label;
    b.addEventListener('click', () => askDM(p.label, p.id));
    grid.appendChild(b);
  });
}

function openConversation() {
  if (state.talking) return;
  state.talking = true;
  state.autoWalking = false;
  Audio.chimeGreet();
  $('interact-cue').classList.remove('is-visible');
  $('explore-footer').classList.add('is-hidden');
  if (xrSession && vrPanel) {
    vrPanel.group.visible = true;
    vrPanel.setSpeech(
      'Step closer to the lantern, traveler. Point at any question below and pull Trigger—or press X to cast the floating die.',
      brain.isLiveConfigured() ? 'Gemini Live' : 'Local Tome'
    );
  } else {
    $('dm-drawer').classList.add('is-open');
  }
  updateModePills();
  setFocusList();
}

function closeConversation() {
  if (!state.talking) return;
  state.talking = false;
  $('dm-drawer').classList.remove('is-open');
  if (vrPanel) vrPanel.group.visible = false;
  $('explore-footer').classList.remove('is-hidden');
  clearPadFocus();
}

async function askDM(text, promptId = '') {
  if (state.asking || !text.trim()) return;
  state.asking = true;
  Audio.uiConfirm();

  let rolledVal = null;
  if (promptId === 'roll') {
    rolledVal = Math.floor(Math.random() * 20) + 1;
    triggerTableRoll(rolledVal);
  } else {
    state.dieSpinBoost = 1.6;
  }

  const speechEl = $('dm-speech');
  speechEl.classList.add('is-thinking');
  speechEl.textContent = 'The lantern brightens as the Dungeon Master weighs your words…';
  if (vrPanel && xrSession) vrPanel.setSpeech('The lantern brightens as the Dungeon Master weighs your words…', 'Thinking…');
  document.querySelectorAll('.prompt-chip').forEach(b => b.disabled = true);

  const res = await brain.ask(text.trim(), promptId, rolledVal);
  state.asking = false;
  document.querySelectorAll('.prompt-chip').forEach(b => b.disabled = false);

  speechEl.classList.remove('is-thinking');
  speechEl.textContent = `“${res.text}”`;

  const srcText = res.source === 'gemini' ? 'Gemini Live' : 'Local Tome';
  if (vrPanel) vrPanel.setSpeech(res.text, srcText);
  pulseVRControllers(0.28, 55);

  const srcPill = $('drawer-source-pill');
  srcPill.classList.toggle('is-live', res.source === 'gemini');
  srcPill.classList.toggle('is-local', res.source !== 'gemini');
  $('drawer-source-label').textContent = srcText;
}

function triggerTableRoll(forcedVal = null) {
  const val = forcedVal ?? (Math.floor(Math.random() * 20) + 1);
  state.dieLastVal = val;
  state.dieSpinBoost = 9.5;
  Audio.dieRoll(val >= 14);
  const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
  for (const p of pads) {
    if (p && p.connected && p.vibrationActuator?.playEffect) {
      p.vibrationActuator.playEffect('dual-rumble', { startDelay: 0, duration: 140, weakMagnitude: 0.35, strongMagnitude: val === 20 ? 0.65 : 0.25 }).catch(() => {});
      break;
    }
  }
  return val;
}

// ---------- Rules Tome Modal ----------
function openTome(tab) {
  if (tab) state.tomeTab = tab;
  state.modal = 'tome';
  renderTome();
  $('modal-tome').classList.add('is-open');
  Audio.uiConfirm();
  setFocusList();
}

function closeModals() {
  $('modal-tome').classList.remove('is-open');
  $('modal-settings').classList.remove('is-open');
  state.modal = null;
  clearPadFocus();
  if (state.talking) setFocusList();
}

function renderTome() {
  document.querySelectorAll('[data-tome-tab]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.tomeTab === state.tomeTab);
  });
  const body = $('tome-body');
  const r = brain.rules;
  const q = brain.quest;
  if (!r || !q) { body.textContent = 'Knowledge files loading…'; return; }

  if (state.tomeTab === 'core') {
    body.innerHTML = `
      <div class="tome-item"><strong>The Core Loop</strong><br>${r.coreLoop.join('<br>')}</div>
      <div class="tome-item"><strong>Ability Modifier:</strong> ${r.modifierFormula}</div>
      <div class="tome-grid">${r.abilities.map(a => `<div class="tome-item"><strong>${a.code} · ${a.name}</strong><br>${a.use}</div>`).join('')}</div>
      <div class="tome-item"><strong>Advantage &amp; Disadvantage</strong><br>${r.advantage.advantage}<br>${r.advantage.disadvantage}<br><em>${r.advantage.cancellation}</em></div>
      <p class="field-note">${r.attribution}</p>
    `;
  } else if (state.tomeTab === 'combat') {
    body.innerHTML = `
      <div class="tome-item"><strong>Initiative:</strong> ${r.combat.initiative}</div>
      <div class="tome-item"><strong>Your Turn</strong><br>${r.combat.turnEconomy.join('<br>')}</div>
      <div class="tome-item"><strong>Attack Roll:</strong> ${r.combat.attack}</div>
      <div class="tome-item"><strong>At 0 HP (Death Saves):</strong> ${r.combat.deathSaves}</div>
      <div class="tome-item"><strong>Resting</strong><br><strong>Short Rest:</strong> ${r.resting.shortRest}<br><strong>Long Rest:</strong> ${r.resting.longRest}</div>
    `;
  } else if (state.tomeTab === 'quest') {
    body.innerHTML = `
      <div class="tome-item"><strong>${q.questTitle}</strong> — <em>${q.premise}</em></div>
      ${q.rooms.map(rm => `<div class="tome-item"><strong>Room ${rm.number}: ${rm.name}</strong><br>${rm.goal}</div>`).join('')}
      <p class="field-note">${q.inspiration}</p>
    `;
  } else if (state.tomeTab === 'heroes') {
    body.innerHTML = `
      ${q.archetypes.map(h => `<div class="tome-item"><strong>${h.name}</strong> · ${h.hp} HP · AC ${h.ac}<br>${h.highlight}</div>`).join('')}
      <div class="tome-item"><strong>Known Foes</strong><br>${q.foes.map(f => `<strong>${f.name}</strong> (${f.hp} HP, AC ${f.ac}): ${f.note}`).join('<br>')}</div>
    `;
  }
}

function openSettings() {
  state.modal = 'settings';
  $('gemini-key-input').value = brain.getApiKey();
  $('gemini-model-select').value = brain.getModel();
  $('key-status').textContent = brain.isLiveConfigured()
    ? `Live key saved locally (${brain.getModel()}).`
    : 'No key saved — using Local Tome mode right now.';
  $('modal-settings').classList.add('is-open');
  Audio.uiConfirm();
  setFocusList();
}

// ---------- Gamepad / Keyboard Focus Helper (for drawer & modals) ----------
function getFocusTargets() {
  let root = null;
  if (state.modal === 'tome') root = $('modal-tome');
  else if (state.modal === 'settings') root = $('modal-settings');
  else if (state.talking) root = $('dm-drawer');
  else if (!state.awake) root = $('awake-veil');
  if (!root) return [];
  return Array.from(root.querySelectorAll('button:not(:disabled)')).filter(el => el.offsetParent !== null);
}

function clearPadFocus() {
  document.querySelectorAll('.pad-focus').forEach(el => el.classList.remove('pad-focus'));
}

function setFocusList(idx = 0) {
  clearPadFocus();
  if (state.inputMode === 'pointer') return;
  const list = getFocusTargets();
  if (!list.length) return;
  state.focusIdx = ((idx % list.length) + list.length) % list.length;
  const target = list[state.focusIdx];
  target.classList.add('pad-focus');
  try { target.focus({ preventScroll: true }); } catch {}
}

function moveMenuFocus(delta) {
  const list = getFocusTargets();
  if (!list.length) return;
  state.focusIdx = ((state.focusIdx + delta) % list.length + list.length) % list.length;
  clearPadFocus();
  const target = list[state.focusIdx];
  target.classList.add('pad-focus');
  try { target.focus({ preventScroll: true }); } catch {}
  try { target.scrollIntoView({ block: 'nearest' }); } catch {}
  Audio.uiTick();
}

// ---------- Input Events ----------
function wakeUp() {
  if (state.awake) return;
  state.awake = true;
  Audio.unlock();
  Audio.chimeGreet();
  $('awake-veil').classList.add('is-awake');
  clearPadFocus();
}

$('btn-wake').addEventListener('click', wakeUp);
$('btn-wake-vr').addEventListener('click', toggleVRSession);
$('btn-enter-vr').addEventListener('click', toggleVRSession);
$('btn-mute').addEventListener('click', () => {
  const m = Audio.toggleMute();
  $('btn-mute').textContent = m ? 'Muted' : 'Sound On';
});
$('btn-tome').addEventListener('click', () => openTome());
$('tome-close').addEventListener('click', closeModals);
$('btn-settings').addEventListener('click', openSettings);
$('settings-close').addEventListener('click', closeModals);
$('btn-step-back').addEventListener('click', closeConversation);
$('interact-cue').addEventListener('click', openConversation);
$('btn-walk-to-dm').addEventListener('click', () => {
  Audio.unlock();
  state.autoWalking = true;
});
$('btn-roll-table').addEventListener('click', () => askDM('Roll a floating d20 to show me.', 'roll'));

document.querySelectorAll('[data-tome-tab]').forEach(btn => {
  btn.addEventListener('click', () => {
    state.tomeTab = btn.dataset.tomeTab;
    renderTome();
    Audio.uiTick();
  });
});

$('ask-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = $('ask-input');
  const val = inp.value.trim();
  if (!val) return;
  inp.value = '';
  askDM(val, '');
});

$('btn-save-key').addEventListener('click', () => {
  brain.setApiKey($('gemini-key-input').value);
  brain.setModel($('gemini-model-select').value);
  updateModePills();
  $('key-status').textContent = brain.isLiveConfigured()
    ? `Saved! Live DM ready on ${brain.getModel()}.`
    : 'Key cleared — running in Local Tome mode.';
  Audio.uiConfirm();
});

$('btn-test-key').addEventListener('click', async () => {
  brain.setApiKey($('gemini-key-input').value);
  brain.setModel($('gemini-model-select').value);
  updateModePills();
  $('key-status').textContent = 'Testing connection to Google AI Studio…';
  const r = await brain.testConnection();
  $('key-status').textContent = r.ok ? `Connected (${r.model}): “${r.message}”` : `Error: ${r.message}`;
});

$('btn-clear-key').addEventListener('click', () => {
  brain.setApiKey('');
  $('gemini-key-input').value = '';
  updateModePills();
  $('key-status').textContent = 'Cleared. Running cleanly in Local Tome mode.';
});

// Pointer drag look
const canvas = $('scene-canvas');
canvas.addEventListener('pointerdown', (e) => {
  state.inputMode = 'pointer';
  document.body.dataset.input = 'pointer';
  isDragging = true;
  lastDragX = e.clientX;
  lastDragY = e.clientY;
  Audio.unlock();
});
window.addEventListener('pointermove', (e) => {
  if (!isDragging || !state.awake || state.modal) return;
  const dx = e.clientX - lastDragX;
  const dy = e.clientY - lastDragY;
  lastDragX = e.clientX;
  lastDragY = e.clientY;
  state.yaw -= dx * 0.004;
  state.pitch = Math.max(-0.42, Math.min(0.42, state.pitch - dy * 0.003));
  if (state.talking) state.yaw = Math.max(-0.35, Math.min(0.35, state.yaw));
});
window.addEventListener('pointerup', () => { isDragging = false; });

// Keyboard controls
window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (!state.awake && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    wakeUp();
    return;
  }

  state.inputMode = 'keyboard';
  document.body.dataset.input = 'keyboard';
  keys.add(e.key.toLowerCase());

  if (e.key === 'Escape') {
    if (state.modal) closeModals();
    else if (state.talking) closeConversation();
  } else if (e.key.toLowerCase() === 'y' && !state.modal) {
    openTome();
  } else if (e.key.toLowerCase() === 'x' && state.awake && !state.modal) {
    if (state.talking) askDM('Roll a floating d20 to show me.', 'roll');
    else triggerTableRoll();
  } else if (e.key === 'Enter' && state.awake && !state.modal && !state.talking) {
    if (Math.abs(state.pos.z - DM_POS.z) <= INTERACT_DIST + 1.2) openConversation();
    else state.autoWalking = true;
  } else if (state.talking && !state.modal) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); moveMenuFocus(1); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); moveMenuFocus(-1); }
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// Touch hold buttons for phones/tablets without a physical controller
function bindTouchHold(id, key) {
  const btn = $(id);
  if (!btn) return;
  const set = (on) => {
    touchHold[key] = on;
    btn.classList.toggle('is-held', on);
    if (on) Audio.unlock();
  };
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
  btn.addEventListener('pointerup', () => set(false));
  btn.addEventListener('pointercancel', () => set(false));
  btn.addEventListener('pointerleave', () => set(false));
}
bindTouchHold('touch-fwd', 'fwd');
bindTouchHold('touch-left', 'left');
bindTouchHold('touch-right', 'right');

// Gamepad connection status
window.addEventListener('gamepadconnected', (e) => {
  state.padConnected = true;
  state.inputMode = 'gamepad';
  document.body.dataset.input = 'gamepad';
  applyGamepadUI(e.gamepad);
});
window.addEventListener('gamepaddisconnected', () => {
  const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
  const next = Array.from(pads).find(p => p && p.connected);
  if (next) {
    applyGamepadUI(next);
  } else {
    state.padConnected = false;
    $('pad-pill').classList.remove('is-live');
    $('pad-label').textContent = 'Controller';
  }
});

// ---------- Main Render Loop ----------
const clock = new THREE.Clock();

function pollGamepad(dt, nowMs) {
  const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
  const pad = Array.from(pads).find(p => p && p.connected);
  if (!pad) return { moveZ: 0, moveX: 0, lookX: 0, lookY: 0 };

  if (!state.padConnected) {
    state.padConnected = true;
    applyGamepadUI(pad);
  }

  const b = (i) => !!(pad.buttons[i]?.pressed);
  const pressed = (i) => b(i) && !prevPadButtons[i];

  if (pressed(0)) { // A
    state.inputMode = 'gamepad'; document.body.dataset.input = 'gamepad';
    if (!state.awake) wakeUp();
    else if (state.modal || state.talking) {
      const list = getFocusTargets();
      if (list[state.focusIdx]) list[state.focusIdx].click();
    } else if (Math.abs(state.pos.z - DM_POS.z) <= INTERACT_DIST + 1.2) openConversation();
    else state.autoWalking = true;
  }
  if (pressed(1)) { // B
    if (state.modal) closeModals();
    else if (state.talking) closeConversation();
  }
  if (pressed(2)) { // X
    if (state.awake && !state.modal) {
      if (state.talking) askDM('Roll a floating d20 to show me.', 'roll');
      else triggerTableRoll();
    }
  }
  if (pressed(3)) { // Y
    if (state.modal === 'tome') closeModals();
    else if (!state.modal) openTome();
  }
  if (pressed(4) || pressed(5)) { // LB / RB
    if (state.modal === 'tome') {
      const tabs = ['core', 'combat', 'quest', 'heroes'];
      const cur = tabs.indexOf(state.tomeTab);
      const next = (cur + (pressed(5) ? 1 : -1) + tabs.length) % tabs.length;
      state.tomeTab = tabs[next];
      renderTome();
      Audio.uiTick();
    }
  }
  if (pressed(9)) { // Menu
    if (state.modal === 'settings') closeModals();
    else openSettings();
  }

  const lx = Math.abs(pad.axes[0] || 0) > 0.2 ? pad.axes[0] : 0;
  const ly = Math.abs(pad.axes[1] || 0) > 0.2 ? pad.axes[1] : 0;
  const rx = Math.abs(pad.axes[2] || 0) > 0.2 ? pad.axes[2] : 0;
  const ry = Math.abs(pad.axes[3] || 0) > 0.2 ? pad.axes[3] : 0;

  // Menu navigation inside drawer/modals
  if (state.modal || state.talking) {
    let dir = 0;
    if (b(14) || b(12) || lx < -0.55 || ly < -0.55) dir = -1;
    else if (b(15) || b(13) || lx > 0.55 || ly > 0.55) dir = 1;
    if (dir !== 0) {
      state.inputMode = 'gamepad'; document.body.dataset.input = 'gamepad';
      if (dir !== padRepeatDir) {
        padRepeatDir = dir;
        padRepeatAt = nowMs + 340;
        moveMenuFocus(dir);
      } else if (nowMs >= padRepeatAt) {
        padRepeatAt = nowMs + 145;
        moveMenuFocus(dir);
      }
    } else padRepeatDir = null;
  }

  prevPadButtons = pad.buttons.map(btn => !!btn.pressed);
  return { moveZ: ly, moveX: lx, lookX: rx, lookY: ry };
}

function animate(nowMs) {
  const dt = Math.min(0.12, clock.getDelta());
  const t = clock.elapsedTime;

  if (xrSession) {
    updateVRFrame(dt);
  } else {
    const gp = pollGamepad(dt, nowMs);

    // Movement & Camera (Desktop / Chromebook / Xbox One Edge)
    if (state.awake && !state.modal) {
      if (state.talking) {
        const targetPos = new THREE.Vector3(0, 1.82, TALK_STOP_Z - 0.15);
        state.pos.lerp(targetPos, Math.min(1, dt * 3.8));
        state.yaw += (0 - state.yaw) * Math.min(1, dt * 4);
        state.pitch += (-0.09 - state.pitch) * Math.min(1, dt * 4);
      } else {
        let forward = 0, strafe = 0, turn = 0;
        if (keys.has('w') || keys.has('arrowup') || touchHold.fwd) forward += 1;
        if (keys.has('s') || keys.has('arrowdown')) forward -= 1;
        if (keys.has('a')) strafe -= 1;
        if (keys.has('d')) strafe += 1;
        if (keys.has('q') || keys.has('arrowleft') || touchHold.left) turn += 1;
        if (keys.has('e') || keys.has('arrowright') || touchHold.right) turn -= 1;

        forward -= gp.moveZ;
        strafe += gp.moveX;
        turn -= gp.lookX * 1.3;
        state.pitch = Math.max(-0.42, Math.min(0.42, state.pitch - gp.lookY * dt * 1.3));

        if (Math.abs(forward) > 0.05 || Math.abs(strafe) > 0.05) state.autoWalking = false;

        if (state.autoWalking) {
          const dz = TALK_STOP_Z - state.pos.z;
          const dx = 0 - state.pos.x;
          const dist = Math.hypot(dx, dz);
          state.yaw += (0 - state.yaw) * Math.min(1, dt * 6);
          state.pitch += (-0.05 - state.pitch) * Math.min(1, dt * 5);
          if (dist < 0.65) {
            state.autoWalking = false;
            openConversation();
          } else {
            forward = 2.0;
            state.pos.x += (dx / dist) * dt * 3.0;
          }
        }

        state.yaw += turn * dt * 1.75;
        const speed = 3.8;
        const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
        const vx = (-sin * forward + cos * strafe) * speed * dt;
        const vz = (-cos * forward - sin * strafe) * speed * dt;
        state.pos.x = Math.max(-2.15, Math.min(2.15, state.pos.x + vx));
        state.pos.z = Math.max(TALK_STOP_Z - 0.1, Math.min(3.2, state.pos.z + vz));

        const moving = Math.hypot(vx, vz) / Math.max(dt, 0.001);
        if (moving > 0.35) {
          state.bobPhase += dt * 8.5;
          state.stepAccum += moving * dt;
          if (state.stepAccum >= 1.85) {
            state.stepAccum = 0;
            Audio.step();
          }
        }
        state.pos.y = 1.65 + Math.sin(state.bobPhase) * (moving > 0.35 ? 0.045 : 0.008);
      }

      const distToDM = Math.abs(state.pos.z - DM_POS.z);
      const prox = Math.max(0, Math.min(1, 1 - (distToDM - 4.5) / 22));
      Audio.setProximity(prox);
      $('interact-cue').classList.toggle('is-visible', !state.talking && distToDM <= INTERACT_DIST + 1.2);
    }

    playerRig.position.set(state.pos.x, 0, state.pos.z);
    playerRig.rotation.y = state.yaw;
    camera.position.set(0, state.pos.y, 0);
    camera.rotation.set(state.pitch, 0, 0, 'YXZ');
  }

  // Flickering sconces & lantern warmth
  torchLights.forEach(tl => {
    tl.light.intensity = tl.base + Math.sin(t * 7.2 + tl.phase) * 1.1 + Math.sin(t * 16.4 + tl.phase) * 0.55;
  });
  flameMeshes.forEach(fm => {
    fm.mesh.scale.y = 0.92 + Math.sin(t * 11 + fm.phase) * 0.16;
    fm.mesh.scale.x = 0.95 + Math.cos(t * 9 + fm.phase) * 0.08;
  });
  if (lanternLight) {
    lanternLight.intensity = 13.5 + Math.sin(t * 5.2) * 1.1 + Math.sin(t * 13.1) * 0.5;
  }

  // Dungeon Master breathing & speaking gestures
  if (dmGroup) {
    dmGroup.position.y = 0.22 + Math.sin(t * 1.4) * 0.015;
    const talkAmp = state.asking ? 0.09 : (state.talking ? 0.045 : 0.018);
    leftHand.position.y = 1.32 + Math.sin(t * 2.2) * talkAmp;
    rightHand.position.y = 1.32 + Math.sin(t * 2.2 + 1.4) * talkAmp;
    const eyeGlow = state.asking ? 0.95 : (state.talking ? 0.85 : 0.65);
    dmEyes.forEach(e => e.material.color.setHSL(0.11, 0.85, 0.58 * eyeGlow + 0.15));
  }

  // Floating 3D dice above the stone table (keeps DM's face & eyes unobstructed)
  if (heroD20) {
    state.dieSpinBoost = Math.max(0, state.dieSpinBoost - dt * 3.1);
    const spin = 0.45 + state.dieSpinBoost;
    heroD20.rotation.x += dt * spin * 0.8;
    heroD20.rotation.y += dt * spin * 1.1;
    heroD20.position.y = 1.44 + Math.sin(t * 2.1) * 0.045 + Math.min(0.14, state.dieSpinBoost * 0.02);
    heroD20.material.emissiveIntensity = 0.48 + Math.min(1.4, state.dieSpinBoost * 0.22);
  }
  diceOrbit.forEach(d => {
    const ang = t * d.speed + d.phase;
    d.mesh.position.set(Math.cos(ang) * d.r, 1.42 + d.yOff + Math.sin(t * 2.4 + d.phase) * 0.035, TABLE_Z + 0.14 + Math.sin(ang) * d.r * 0.48);
    d.mesh.rotation.x += dt * 0.9;
    d.mesh.rotation.y += dt * 1.1;
  });

  // Drifting golden embers
  if (dustPoints) {
    const attr = dustPoints.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) + dt * 0.11;
      if (y > 4.8) y = 0.15;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;
  }

  document.body.dataset.exploring = (state.awake && !state.talking && !state.modal && !xrSession) ? 'true' : 'false';
  renderer.render(scene, camera);
}

// ---------- Boot ----------
(async function boot() {
  renderPromptChips();
  await brain.loadKnowledge();
  updateModePills();
  renderTome();
  if (initScene()) {
    renderer.setAnimationLoop(animate);
  }
})();
