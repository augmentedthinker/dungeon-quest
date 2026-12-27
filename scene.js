import * as THREE from 'three';
import { VRDialoguePanel } from './vr-ui.js';

// ---------- State & Constants ----------
const Audio = window.CorridorAudio;
const brain = new window.DMBrain();

const state = {
  awake: false,
  talking: false,
  autoWalking: false,
  pauseOpen: false,
  gTab: 'pause',        // 'pause' | 'core' | 'combat' | 'quest' | 'heroes' | 'voice'
  asking: false,
  inputMode: 'pointer',
  padConnected: false,
  padFamily: 'xbox',
  padName: '',
  yaw: 0,
  pitch: 0.02,
  pos: new THREE.Vector3(0, 1.65, 2.2),
  bobPhase: 0,
  stepAccum: 0,
  dieSpinBoost: 0,
  voiceEnergy: 0,
  choiceIdx: 0,
  typingTimer: null,
  typingFull: '',
};

const VOICE_POS = new THREE.Vector3(0, 0, -23.4);
const TABLE_Z = -21.7;
const TALK_STOP_Z = -18.5;
const INTERACT_DIST = 6.6;

const keys = new Set();
const $ = (id) => document.getElementById(id);

let renderer, scene, camera, playerRig;
let torchLights = [];
let flameMeshes = [];
let astrolabeGroup, coreMesh, coreHalo, ringA, ringB, ringC, outerCrown;
let heroD20, diceOrbit = [];
let lanternLight, dustPoints, sanctuaryGlow;
let isDragging = false, lastDragX = 0, lastDragY = 0;

// WebXR (Meta Quest 2 / 3 / Pro)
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

// Gamepad edge memory
let prevPadButtons = [];
let padRepeatDir = null, padRepeatAt = 0;
let touchHold = { fwd: false, left: false, right: false };

const GLYPH_MAPS = {
  xbox:        { pill: 'Xbox Controller',        a: 'A', b: 'B', x: 'X', y: 'Y' },
  playstation: { pill: 'PlayStation Controller', a: '✕', b: '○', x: '□', y: '△' },
  switch:      { pill: 'Switch Pro Controller',  a: 'A', b: 'B', x: 'X', y: 'Y' },
  steamdeck:   { pill: 'Steam Deck',             a: 'A', b: 'B', x: 'X', y: 'Y' },
  generic:     { pill: 'Gamepad',                a: 'A', b: 'B', x: 'X', y: 'Y' },
};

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
  state.padFamily = family;
  state.padName = pad?.id || GLYPH_MAPS[family].pill;
  document.body.dataset.padFamily = family;
  const g = GLYPH_MAPS[family] || GLYPH_MAPS.xbox;
  document.querySelectorAll('[data-glyph="a"]').forEach(el => { el.textContent = g.a; });
  document.querySelectorAll('[data-glyph="b"]').forEach(el => { el.textContent = g.b; });
  document.querySelectorAll('[data-glyph="x"]').forEach(el => { el.textContent = g.x; });
  document.querySelectorAll('[data-glyph="y"]').forEach(el => { el.textContent = g.y; });
  updatePauseStatus();
}

function updatePauseStatus() {
  const parts = [];
  parts.push(brain.isLiveConfigured() ? `Gemini (${brain.getModel().replace('gemini-', '')})` : 'Local Tome');
  if (state.padConnected) parts.push(GLYPH_MAPS[state.padFamily]?.pill || 'Gamepad');
  $('pause-status').textContent = parts.join(' · ');
}

// ---------- Procedural Textures ----------
function makeStoneTexture(opts = {}) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = opts.base || '#282e3b';
  ctx.fillRect(0, 0, 512, 512);
  const cols = opts.cols || 4, rows = opts.rows || 8;
  const cw = 512 / cols, rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const s = (Math.random() - 0.5) * 24;
      ctx.fillStyle = `rgb(${(36 + s) | 0},${(40 + s) | 0},${(52 + s) | 0})`;
      const x = col * cw + off, y = r * rh;
      ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      for (let k = 0; k < 14; k++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(x + 4 + Math.random() * (cw - 8), y + 4 + Math.random() * (rh - 8), 3 + Math.random() * 8, 2 + Math.random() * 4);
      }
    }
  }
  ctx.strokeStyle = '#0c0f15';
  ctx.lineWidth = 3;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(512, r * rh); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(opts.repX || 1, opts.repY || 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlowTexture(inner = 'rgba(255,224,150,1)', mid = 'rgba(255,168,68,0.45)') {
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
  } catch {
    $('awake-veil').innerHTML = `<div class="title-stack"><h1 class="title-wordmark">WebGL Required</h1></div><p class="press-start">Open in Xbox Edge, Quest Browser, or Chrome</p>`;
    return false;
  }

  renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.xr.enabled = true;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.FogExp2(0x060811, 0.052);

  playerRig = new THREE.Group();
  playerRig.position.set(state.pos.x, 0, state.pos.z);
  scene.add(playerRig);

  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 80);
  camera.position.set(0, 1.65, 0);
  playerRig.add(camera);

  setupVRControllers();

  const hemi = new THREE.HemisphereLight(0x6b88bc, 0x261e18, 1.05);
  scene.add(hemi);

  const floorTex = makeStoneTexture({ cols: 4, rows: 6, repX: 2, repY: 11 });
  const wallTex = makeStoneTexture({ cols: 3, rows: 7, repX: 9, repY: 2 });

  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.46, metalness: 0.18, bumpMap: floorTex, bumpScale: 0.05 });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.84, metalness: 0.08, bumpMap: wallTex, bumpScale: 0.08 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b4254, roughness: 0.72, metalness: 0.22 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xdca752, roughness: 0.28, metalness: 0.85, emissive: 0x452b09, emissiveIntensity: 0.35 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1d1e24, roughness: 0.55, metalness: 0.78 });

  // Corridor envelope
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 34), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -12.5); scene.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 34), trimMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 5.2, -12.5); scene.add(ceil);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 5.4), wallMat);
  leftWall.rotation.y = Math.PI / 2; leftWall.position.set(-3.2, 2.7, -12.5); scene.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 5.4), wallMat);
  rightWall.rotation.y = -Math.PI / 2; rightWall.position.set(3.2, 2.7, -12.5); scene.add(rightWall);

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.6), wallMat);
  backWall.position.set(0, 2.8, 4.4); backWall.rotation.y = Math.PI; scene.add(backWall);

  const apseMat = new THREE.MeshStandardMaterial({ map: wallTex, color: 0x3b4356, roughness: 0.82, metalness: 0.08, side: THREE.DoubleSide });
  const farWall = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 5.8, 22, 1, true, Math.PI * 0.5, Math.PI), apseMat);
  farWall.position.set(0, 2.9, -24.2); scene.add(farWall);

  // Runner guiding eye toward the Voice
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 25), new THREE.MeshStandardMaterial({ color: 0x381919, roughness: 0.94 }));
  runner.rotation.x = -Math.PI / 2; runner.position.set(0, 0.012, -9.5); scene.add(runner);
  for (const sx of [-0.71, 0.71]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 25), brassMat);
    strip.rotation.x = -Math.PI / 2; strip.position.set(sx, 0.016, -9.5); scene.add(strip);
  }

  // Vaulted stone arches & sconces
  const archGeo = new THREE.TorusGeometry(3.15, 0.28, 8, 22, Math.PI);
  const pillarGeo = new THREE.BoxGeometry(0.56, 3.8, 0.56);
  const glowTex = makeGlowTexture();

  [1.5, -3.0, -7.5, -12.0, -16.5, -20.8].forEach((z, idx) => {
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(pillarGeo, trimMat);
      pillar.position.set(side * 2.95, 1.9, z); scene.add(pillar);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.76), trimMat);
      cap.position.set(side * 2.95, 3.7, z); scene.add(cap);
      if (idx >= 1 && idx <= 4) {
        addSconce(side * 2.62, 2.35, z, side, ironMat, glowTex, idx === 2 || idx === 4 || (idx === 3 && side === 1));
      }
    }
    const arch = new THREE.Mesh(archGeo, trimMat);
    arch.position.set(0, 3.45, z); arch.scale.set(0.95, 0.55, 1); scene.add(arch);
  });

  // Circular Sanctuary Dais
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.45, 0.22, 32), new THREE.MeshStandardMaterial({ color: 0x222633, roughness: 0.58, metalness: 0.2 }));
  dais.position.set(0, 0.11, -23.0); scene.add(dais);
  const daisRing = new THREE.Mesh(new THREE.RingGeometry(2.72, 2.86, 48), new THREE.MeshBasicMaterial({ color: 0xe6ba6c, side: THREE.DoubleSide, transparent: true, opacity: 0.58 }));
  daisRing.rotation.x = -Math.PI / 2; daisRing.position.set(0, 0.23, -23.0); scene.add(daisRing);

  // Carved obsidian altar table
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 1.15), new THREE.MeshStandardMaterial({ color: 0x1c1f28, roughness: 0.36, metalness: 0.36 }));
  tableTop.position.set(0, 1.04, TABLE_Z); scene.add(tableTop);
  for (const lx of [-0.96, 0.96]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.86, 0.72), trimMat);
    leg.position.set(lx, 0.58, TABLE_Z); scene.add(leg);
  }

  // Brass Lantern on table left
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 12), brassMat);
  lBase.position.set(-0.88, 1.15, TABLE_Z + 0.1); scene.add(lBase);
  const lGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 10), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  lGlass.position.set(-0.88, 1.3, TABLE_Z + 0.1); scene.add(lGlass);
  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 10), ironMat);
  lCap.position.set(-0.88, 1.47, TABLE_Z + 0.1); scene.add(lCap);
  const lHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc668, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }));
  lHalo.position.set(-0.88, 1.32, TABLE_Z + 0.1); lHalo.scale.set(1.15, 1.15, 1); scene.add(lHalo);

  // Open illuminated Rules Tome on table right
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.05, 0.44), new THREE.MeshStandardMaterial({ color: 0x452218, roughness: 0.72 }));
  cover.position.set(0.76, 1.13, TABLE_Z + 0.08); cover.rotation.y = -0.24; scene.add(cover);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.38), new THREE.MeshStandardMaterial({ color: 0xf2e3c2, emissive: 0x4a3114, emissiveIntensity: 0.45 }));
  pages.position.set(0.76, 1.16, TABLE_Z + 0.08); pages.rotation.y = -0.24; scene.add(pages);

  // Sanctuary lights
  lanternLight = new THREE.PointLight(0xffb858, 22, 18, 1.35);
  lanternLight.position.set(-0.55, 2.0, TABLE_Z + 0.6); scene.add(lanternLight);

  sanctuaryGlow = new THREE.PointLight(0xffcc78, 18, 18, 1.35);
  sanctuaryGlow.position.set(0, 3.0, -22.6); scene.add(sanctuaryGlow);

  const rimLight = new THREE.PointLight(0x74a8eb, 16, 15, 1.3);
  rimLight.position.set(0, 3.2, -25.8); scene.add(rimLight);

  // ---------- Abstract Mythic Entity: The Voice of the Lantern (NO primitive humanoid!) ----------
  buildVoiceAstrolabe(brassMat, glowTex);

  // Orbiting polyhedral dice above the altar
  heroD20 = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.15, 0),
    new THREE.MeshStandardMaterial({ color: 0xf0be67, emissive: 0x8a4d12, emissiveIntensity: 0.56, roughness: 0.22, metalness: 0.56, flatShading: true })
  );
  heroD20.position.set(0, 1.38, TABLE_Z + 0.22);
  heroD20.add(new THREE.LineSegments(new THREE.EdgesGeometry(heroD20.geometry), new THREE.LineBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.65 })));
  scene.add(heroD20);

  [
    { geo: new THREE.DodecahedronGeometry(0.072, 0), color: 0x62a8e8, r: 0.42, speed: 0.75, yOff: 0.04, phase: 0 },
    { geo: new THREE.OctahedronGeometry(0.068, 0),   color: 0xe06a46, r: 0.42, speed: 0.75, yOff: -0.04, phase: Math.PI },
  ].forEach(d => {
    const m = new THREE.Mesh(d.geo, new THREE.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: 0.32, roughness: 0.28, metalness: 0.45, flatShading: true }));
    scene.add(m);
    diceOrbit.push({ mesh: m, ...d });
  });

  // Soft glowing drifting embers
  const count = 240;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 6.0;
    positions[i * 3 + 1] = 0.2 + Math.random() * 4.6;
    positions[i * 3 + 2] = 2.8 - Math.random() * 29.0;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  dustPoints = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    map: makeGlowTexture('rgba(255,238,190,1)', 'rgba(245,190,98,0.42)'),
    color: 0xf8d898, size: 0.14, transparent: true, opacity: 0.72,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  scene.add(dustPoints);

  const startLight = new THREE.PointLight(0x4f70a2, 5.0, 11, 1.8);
  startLight.position.set(0, 2.8, 3.0); scene.add(startLight);

  // VR Diegetic Dialogue Tablet
  vrPanel = new VRDialoguePanel(window.DM_PROMPTS);
  vrPanel.group.position.set(0, 1.95, TABLE_Z + 0.95);
  vrPanel.group.rotation.x = -0.05;
  scene.add(vrPanel.group);

  window.addEventListener('resize', onResize);
  checkWebXRSupport();
  return true;
}

function addSconce(x, y, z, side, ironMat, glowTex, withLight) {
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.06), ironMat);
  bracket.position.set(x + side * 0.14, y - 0.16, z); scene.add(bracket);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.16, 8), ironMat);
  cup.position.set(x, y - 0.08, z); scene.add(cup);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 7), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  flame.position.set(x, y + 0.08, z); scene.add(flame);
  flameMeshes.push({ mesh: flame, phase: Math.random() * 10 });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffad48, transparent: true, opacity: 0.56, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.set(x, y + 0.12, z); halo.scale.set(0.95, 0.95, 1); scene.add(halo);
  if (withLight) {
    const pt = new THREE.PointLight(0xffa445, 10.5, 12, 1.45);
    pt.position.set(x - side * 0.3, y + 0.18, z); scene.add(pt);
    torchLights.push({ light: pt, base: 10.5, phase: Math.random() * 10 });
  }
}

function buildVoiceAstrolabe(brassMat, glowTex) {
  astrolabeGroup = new THREE.Group();
  astrolabeGroup.position.set(0, 2.48, VOICE_POS.z);

  // Inner living flame-heart icosahedron
  coreMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.26, 0),
    new THREE.MeshStandardMaterial({
      color: 0xffe4a8, emissive: 0xffa838, emissiveIntensity: 1.5,
      roughness: 0.18, metalness: 0.4, flatShading: true
    })
  );
  astrolabeGroup.add(coreMesh);

  // Radiant golden bloom halo
  coreHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,244,210,1)', 'rgba(255,172,62,0.52)'),
    color: 0xffcb72, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  coreHalo.scale.set(2.15, 2.15, 1);
  astrolabeGroup.add(coreHalo);

  // Three concentric counter-rotating brass gyroscope rings
  ringA = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.024, 12, 48), brassMat);
  ringA.rotation.x = 0.55;
  astrolabeGroup.add(ringA);

  ringB = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.028, 12, 56), brassMat);
  ringB.rotation.y = 0.7;
  astrolabeGroup.add(ringB);

  ringC = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.022, 10, 64), brassMat);
  // Subtle star-stud nodes around outer meridian ring
  const studGeo = new THREE.OctahedronGeometry(0.048, 0);
  const studMat = new THREE.MeshBasicMaterial({ color: 0xffe5ad });
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const st = new THREE.Mesh(studGeo, studMat);
    st.position.set(Math.cos(ang) * 1.16, Math.sin(ang) * 1.16, 0);
    ringC.add(st);
  }
  astrolabeGroup.add(ringC);

  // Dramatic cool-lit dark obsidian halo floating behind the astrolabe
  outerCrown = new THREE.Mesh(
    new THREE.TorusGeometry(1.52, 0.04, 10, 72),
    new THREE.MeshStandardMaterial({ color: 0x263248, emissive: 0x2a4e82, emissiveIntensity: 0.55, roughness: 0.4, metalness: 0.72 })
  );
  outerCrown.position.z = -0.35;
  astrolabeGroup.add(outerCrown);

  // Subtle floor sigil ring beneath the astrolabe
  const sigil = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 0.9, 40),
    new THREE.MeshBasicMaterial({ color: 0xf0be67, side: THREE.DoubleSide, transparent: true, opacity: 0.35 })
  );
  sigil.rotation.x = -Math.PI / 2;
  sigil.position.set(0, -2.23, 0);
  astrolabeGroup.add(sigil);

  scene.add(astrolabeGroup);
}

function onResize() {
  if (!renderer || !camera) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// ---------- WebXR Setup (Meta Quest 2 / 3 / Pro & compatible headsets) ----------
function setupVRControllers() {
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x1a1e28, roughness: 0.45, metalness: 0.5 });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf0be67, transparent: true, opacity: 0.72 });
  for (let i = 0; i < 2; i++) {
    const ctrl = renderer.xr.getController(i);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.12, 10), gripMat);
    body.rotation.x = Math.PI * 0.42; body.position.set(0, -0.02, 0.04); ctrl.add(body);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.004, 8, 20), ringMat);
    ring.position.set(0, 0.018, -0.015); ring.rotation.x = Math.PI * 0.35; ctrl.add(ring);
    const ray = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -4.5)]),
      new THREE.LineBasicMaterial({ color: 0xf5cb76, transparent: true, opacity: 0.55 })
    );
    ray.name = 'laser'; ctrl.add(ray);
    ctrl.addEventListener('selectstart', () => handleVRSelect(ctrl));
    ctrl.addEventListener('squeezestart', () => { if (state.talking) closeConversation(); });
    ctrl.visible = false;
    playerRig.add(ctrl);
    vrControllers.push(ctrl);
  }
}

async function checkWebXRSupport() {
  if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
    try { vrSupported = await navigator.xr.isSessionSupported('immersive-vr'); } catch { vrSupported = false; }
  }
  if (vrSupported) $('btn-wake-vr').hidden = false;
}

async function toggleVRSession() {
  Audio.unlock();
  if (xrSession) { await xrSession.end().catch(() => {}); return; }
  if (!vrSupported || !navigator.xr) return;
  try {
    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
    });
    xrSession = session;
    session.addEventListener('end', () => {
      xrSession = null;
      vrControllers.forEach(c => { c.visible = false; });
      if (vrPanel) vrPanel.group.visible = false;
      camera.position.set(0, 1.65, 0);
    });
    renderer.xr.setReferenceSpaceType('local-floor');
    await renderer.xr.setSession(session);
    vrControllers.forEach(c => { c.visible = true; });
    if (!state.awake) wakeUp();
    if (state.talking && vrPanel) vrPanel.group.visible = true;
    closePause();
  } catch (err) {
    console.warn('VR session failed:', err);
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
      }
    }
    return;
  }
  if (Math.abs(state.pos.z - VOICE_POS.z) <= INTERACT_DIST + 2.4) openConversation();
}

function pulseVR(strength = 0.35, ms = 60) {
  if (!xrSession) return;
  for (const src of xrSession.inputSources) {
    const h = src.gamepad?.hapticActuators?.[0];
    if (h?.pulse) h.pulse(strength, ms).catch(() => {});
  }
}

function updateVRFrame(dt) {
  if (!xrSession) return;
  vrSnapCooldown = Math.max(0, vrSnapCooldown - dt);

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
      } else if (ray) ray.scale.z = 1;
    }
    if (foundHover !== vrLastHovered) {
      vrLastHovered = foundHover;
      vrPanel.setHovered(foundHover);
      if (foundHover) { Audio.uiTick(); pulseVR(0.18, 28); }
    }
  }

  for (const src of xrSession.inputSources) {
    const gp = src.gamepad; if (!gp) continue;
    const key = src.handedness || 'u';
    const prev = vrPrevButtons.get(key) || [];
    const pressed = (i) => !!(gp.buttons[i]?.pressed) && !prev[i];

    if (src.handedness === 'right') {
      if (pressed(4) && !state.talking && Math.abs(state.pos.z - VOICE_POS.z) <= INTERACT_DIST + 2.4) openConversation();
      if (pressed(5) && state.talking) closeConversation();
      const rx = gp.axes[2] || 0;
      if (Math.abs(rx) > 0.62 && vrSnapCooldown <= 0) {
        state.yaw += (rx > 0 ? -1 : 1) * (Math.PI / 6);
        vrSnapCooldown = 0.28;
        Audio.uiTick();
      }
    } else if (src.handedness === 'left') {
      if (pressed(4)) {
        if (state.talking) askDM('Cast the twenty-sided die.', 'roll');
        else triggerTableRoll();
      }
      if (!state.talking) {
        const lx = Math.abs(gp.axes[2] || 0) > 0.16 ? gp.axes[2] : 0;
        const ly = Math.abs(gp.axes[3] || 0) > 0.16 ? gp.axes[3] : 0;
        if (lx || ly) {
          camera.getWorldDirection(vrFwdVec); vrFwdVec.y = 0; vrFwdVec.normalize();
          vrRightVec.crossVectors(vrFwdVec, camera.up).normalize();
          vrMoveVec.set(0, 0, 0).addScaledVector(vrFwdVec, -ly).addScaledVector(vrRightVec, lx);
          const speed = 2.6;
          state.pos.x = Math.max(-2.15, Math.min(2.15, state.pos.x + vrMoveVec.x * speed * dt));
          state.pos.z = Math.max(TALK_STOP_Z - 0.1, Math.min(3.2, state.pos.z + vrMoveVec.z * speed * dt));
          state.stepAccum += Math.hypot(vrMoveVec.x, vrMoveVec.z) * speed * dt;
          if (state.stepAccum >= 1.85) { state.stepAccum = 0; Audio.step(); }
        }
      }
    }
    vrPrevButtons.set(key, gp.buttons.map(b => !!b.pressed));
  }
  playerRig.position.set(state.pos.x, 0, state.pos.z);
  playerRig.rotation.y = state.yaw;
}

// ---------- BG3-Style Dialogue Choices & Typewriter ----------
function buildChoiceList() {
  const list = [
    ...window.DM_PROMPTS.slice(0, 5),
    { id: 'roll', label: 'Cast the twenty-sided die.' },
    { id: 'free', label: 'Whisper something else…' },
    { id: 'leave', label: 'Step back.' },
  ];
  const ol = $('prompt-grid');
  ol.innerHTML = '';
  list.forEach((c, idx) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'choice-item' + (c.id === 'leave' ? ' choice-item--leave' : '');
    b.dataset.choiceId = c.id;
    b.innerHTML = `<span class="choice-diamond">◆</span><span class="choice-num">${idx + 1}.</span><span>${c.label}</span>`;
    b.addEventListener('click', () => handleChoice(c));
    b.addEventListener('pointerenter', () => selectChoiceIndex(idx, true));
    li.appendChild(b);
    ol.appendChild(li);
  });
  selectChoiceIndex(0, true);
}

function choiceButtons() {
  return Array.from(document.querySelectorAll('#prompt-grid .choice-item'));
}

function selectChoiceIndex(idx, silent = false) {
  const btns = choiceButtons();
  if (!btns.length) return;
  state.choiceIdx = ((idx % btns.length) + btns.length) % btns.length;
  btns.forEach((b, i) => b.classList.toggle('is-selected', i === state.choiceIdx));
  if (!silent) Audio.uiTick();
}

function handleChoice(c) {
  if (c.id === 'leave') { closeConversation(); return; }
  if (c.id === 'free') {
    const form = $('ask-form');
    form.hidden = false;
    $('ask-input').focus();
    Audio.uiTick();
    return;
  }
  $('ask-form').hidden = true;
  askDM(c.label, c.id);
}

function typeSpeech(text) {
  clearInterval(state.typingTimer);
  const el = $('dm-speech');
  el.classList.remove('is-thinking');
  state.typingFull = `“${text}”`;
  el.textContent = '';
  let i = 0;
  state.typingTimer = setInterval(() => {
    i += 2;
    el.textContent = state.typingFull.slice(0, i);
    if (i >= state.typingFull.length) {
      el.textContent = state.typingFull;
      clearInterval(state.typingTimer);
      state.typingTimer = null;
    }
  }, 18);
}

function finishTypingInstant() {
  if (!state.typingTimer) return false;
  clearInterval(state.typingTimer);
  state.typingTimer = null;
  $('dm-speech').textContent = state.typingFull;
  return true;
}

function openConversation() {
  if (state.talking) return;
  state.talking = true;
  state.autoWalking = false;
  state.voiceEnergy = 1.1;
  document.body.classList.add('is-dialogue');
  $('interact-cue').classList.remove('is-visible');
  $('ask-form').hidden = true;
  Audio.chimeGreet();

  const greet = 'Step closer to the lantern, traveler. Before the storm claims the ridge, ask what you wish of the dice—or the Barrow waiting beyond this hall.';
  $('drawer-source-label').textContent = brain.isLiveConfigured() ? 'Gemini Live' : 'Local Tome';
  if (xrSession && vrPanel) {
    vrPanel.group.visible = true;
    vrPanel.setSpeech(greet, brain.isLiveConfigured() ? 'Gemini Live' : 'Local Tome');
  } else {
    $('dm-drawer').classList.add('is-open');
    typeSpeech(greet);
    selectChoiceIndex(0, true);
  }
}

function closeConversation() {
  if (!state.talking) return;
  state.talking = false;
  clearInterval(state.typingTimer);
  state.typingTimer = null;
  document.body.classList.remove('is-dialogue');
  $('dm-drawer').classList.remove('is-open');
  $('ask-form').hidden = true;
  if (vrPanel) vrPanel.group.visible = false;
}

async function askDM(text, promptId = '') {
  if (state.asking || !text.trim()) return;
  state.asking = true;
  state.voiceEnergy = 1.6;
  Audio.uiConfirm();

  let rolledVal = null;
  if (promptId === 'roll') {
    rolledVal = Math.floor(Math.random() * 20) + 1;
    triggerTableRoll(rolledVal);
  } else {
    state.dieSpinBoost = 2.0;
  }

  const speechEl = $('dm-speech');
  clearInterval(state.typingTimer); state.typingTimer = null;
  speechEl.classList.add('is-thinking');
  speechEl.textContent = 'The lantern brightens…';
  if (vrPanel && xrSession) vrPanel.setSpeech('The lantern brightens…', 'Listening');
  choiceButtons().forEach(b => b.disabled = true);

  const res = await brain.ask(text.trim(), promptId, rolledVal);
  state.asking = false;
  state.voiceEnergy = 1.25;
  choiceButtons().forEach(b => b.disabled = false);

  const srcText = res.source === 'gemini' ? 'Gemini Live' : 'Local Tome';
  $('drawer-source-label').textContent = srcText;
  if (vrPanel) vrPanel.setSpeech(res.text, srcText);
  if (!xrSession) typeSpeech(res.text);
  pulseVR(0.28, 55);
}

function triggerTableRoll(forcedVal = null) {
  const val = forcedVal ?? (Math.floor(Math.random() * 20) + 1);
  state.dieSpinBoost = 10.5;
  state.voiceEnergy = 2.2;
  Audio.dieRoll(val >= 14);
  const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
  for (const p of pads) {
    if (p?.connected && p.vibrationActuator?.playEffect) {
      p.vibrationActuator.playEffect('dual-rumble', { startDelay: 0, duration: 140, weakMagnitude: 0.35, strongMagnitude: val === 20 ? 0.65 : 0.25 }).catch(() => {});
      break;
    }
  }
  return val;
}

// ---------- Pause / Grimoire Menu (Select / Menu / Esc / Tab) ----------
function openPause(tab = 'pause') {
  state.pauseOpen = true;
  state.gTab = tab;
  updatePauseStatus();
  renderGrimoire();
  $('modal-pause').classList.add('is-open');
  Audio.uiConfirm();
}

function closePause() {
  state.pauseOpen = false;
  $('modal-pause').classList.remove('is-open');
}

function renderGrimoire() {
  document.querySelectorAll('[data-g-tab]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.gTab === state.gTab);
  });
  const pane = $('grimoire-pane');
  const r = brain.rules, q = brain.quest;
  const g = GLYPH_MAPS[state.padFamily] || GLYPH_MAPS.xbox;

  if (state.gTab === 'pause') {
    pane.innerHTML = `
      <h3 class="g-heading">Menu</h3>
      <button type="button" class="g-action" id="g-resume"><span>Resume</span><span>${g.b} / Esc</span></button>
      <button type="button" class="g-action" id="g-jump-dm"><span>Commune with The Voice</span><span>Walk</span></button>
      <button type="button" class="g-action" id="g-mute"><span>Audio</span><span>${Audio.muted ? 'Muted' : 'On'}</span></button>
      ${vrSupported ? `<button type="button" class="g-action" id="g-vr"><span>${xrSession ? 'Exit VR' : 'Enter VR (Quest)'}</span><span>WebXR</span></button>` : ''}
      <button type="button" class="g-action" id="g-fs"><span>Fullscreen</span><span>Toggle</span></button>
      <div class="g-grid" style="margin-top:12px;">
        <div><span class="keycap">LS / WASD</span> Walk</div>
        <div><span class="keycap">RS / Drag</span> Look / Snap-turn</div>
        <div><span class="keycap">${g.a}</span> Interact / Choose</div>
        <div><span class="keycap">${g.b}</span> Back / Close</div>
        <div><span class="keycap">${g.x}</span> Roll table d20</div>
        <div><span class="keycap">Menu / Select</span> Grimoire</div>
      </div>
      <p class="g-note" style="margin-top:6px;">Auto-detects Xbox, PlayStation, Switch Pro, Steam Deck &amp; Meta Quest 2/3 WebXR controllers.${vrSupported ? '' : ' Open over HTTPS in Quest Browser to unlock Enter VR.'}</p>
    `;
    $('g-resume').onclick = closePause;
    $('g-jump-dm').onclick = () => {
      closePause();
      if (!state.awake) wakeUp();
      state.autoWalking = true;
    };
    $('g-mute').onclick = () => { Audio.toggleMute(); renderGrimoire(); };
    if (vrSupported) $('g-vr').onclick = toggleVRSession;
    $('g-fs').onclick = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    };
    return;
  }

  if (state.gTab === 'voice') {
    pane.innerHTML = `
      <h3 class="g-heading">Live Voice · Google AI Studio</h3>
      <p class="g-note">By default, The Voice draws directly from local <code>knowledge/rules-srd.json</code> and <code>starter-quest.json</code>. Paste a free-tier Google AI Studio API key to let it improvise live—stored <em>only</em> in this browser’s <code>localStorage</code>.</p>
      <label class="g-label" for="g-key">Google AI Studio Key</label>
      <input type="password" class="g-input" id="g-key" placeholder="AIza…" value="${brain.getApiKey()}">
      <label class="g-label" for="g-model">Model</label>
      <select class="g-select" id="g-model">
        <option value="gemini-2.5-flash-lite">gemini-2.5-flash-lite (fastest free-tier default)</option>
        <option value="gemini-2.5-flash">gemini-2.5-flash (richer storytelling)</option>
        <option value="gemini-2.0-flash">gemini-2.0-flash (fallback)</option>
      </select>
      <div class="g-row">
        <button type="button" class="g-btn" id="g-save-key">Save Key</button>
        <button type="button" class="g-btn" id="g-test-key">Test Voice</button>
        <button type="button" class="g-btn" id="g-clear-key">Clear</button>
      </div>
      <p class="g-note" id="g-key-status">${brain.isLiveConfigured() ? `Active: ${brain.getModel()}` : 'Currently running on Local Tome.'}</p>
    `;
    $('g-model').value = brain.getModel();
    $('g-save-key').onclick = () => {
      brain.setApiKey($('g-key').value);
      brain.setModel($('g-model').value);
      updatePauseStatus();
      $('g-key-status').textContent = brain.isLiveConfigured() ? `Saved (${brain.getModel()}).` : 'Cleared — Local Tome active.';
      Audio.uiConfirm();
    };
    $('g-test-key').onclick = async () => {
      brain.setApiKey($('g-key').value);
      brain.setModel($('g-model').value);
      updatePauseStatus();
      $('g-key-status').textContent = 'Listening…';
      const res = await brain.testConnection();
      $('g-key-status').textContent = res.ok ? `Connected: “${res.message}”` : `Error: ${res.message}`;
    };
    $('g-clear-key').onclick = () => {
      brain.setApiKey(''); $('g-key').value = ''; updatePauseStatus();
      $('g-key-status').textContent = 'Cleared — Local Tome active.';
    };
    return;
  }

  if (!r || !q) { pane.innerHTML = `<p class="g-note">Loading tome…</p>`; return; }

  if (state.gTab === 'core') {
    pane.innerHTML = `
      <h3 class="g-heading">Core Rules</h3>
      <div class="g-entry"><strong>Core Loop</strong><br>${r.coreLoop.join('<br>')}</div>
      <div class="g-entry"><strong>Modifier Formula:</strong> ${r.modifierFormula}</div>
      ${r.abilities.map(a => `<div class="g-entry"><strong>${a.code} · ${a.name}</strong> — ${a.use}</div>`).join('')}
      <div class="g-entry"><strong>Advantage / Disadvantage</strong><br>${r.advantage.advantage}<br>${r.advantage.disadvantage}</div>
      <p class="g-note">${r.attribution}</p>
    `;
  } else if (state.gTab === 'combat') {
    pane.innerHTML = `
      <h3 class="g-heading">Combat</h3>
      <div class="g-entry"><strong>Initiative:</strong> ${r.combat.initiative}</div>
      <div class="g-entry"><strong>Your Turn</strong><br>${r.combat.turnEconomy.join('<br>')}</div>
      <div class="g-entry"><strong>Attack Roll:</strong> ${r.combat.attack}</div>
      <div class="g-entry"><strong>Death Saves:</strong> ${r.combat.deathSaves}</div>
      <div class="g-entry"><strong>Resting:</strong> ${r.resting.shortRest} ${r.resting.longRest}</div>
    `;
  } else if (state.gTab === 'quest') {
    pane.innerHTML = `
      <h3 class="g-heading">${q.questTitle}</h3>
      <div class="g-entry"><em>${q.premise}</em></div>
      ${q.rooms.map(rm => `<div class="g-entry"><strong>Room ${rm.number} · ${rm.name}</strong><br>${rm.goal}</div>`).join('')}
      <p class="g-note">${q.inspiration}</p>
    `;
  } else if (state.gTab === 'heroes') {
    pane.innerHTML = `
      <h3 class="g-heading">Starter Heroes</h3>
      ${q.archetypes.map(h => `<div class="g-entry"><strong>${h.name}</strong> · ${h.hp} HP · AC ${h.ac}<br>${h.highlight}</div>`).join('')}
      <div class="g-entry"><strong>Known Foes</strong><br>${q.foes.map(f => `<strong>${f.name}</strong> (${f.hp} HP, AC ${f.ac}): ${f.note}`).join('<br>')}</div>
    `;
  }
}

// ---------- Events ----------
function wakeUp() {
  if (state.awake) return;
  state.awake = true;
  Audio.unlock();
  Audio.chimeGreet();
  $('awake-veil').classList.add('is-awake');
}

$('awake-veil').addEventListener('click', (e) => {
  if (e.target.id === 'btn-wake-vr') return;
  wakeUp();
});
$('btn-wake-vr').addEventListener('click', toggleVRSession);
$('btn-pause').addEventListener('click', () => { state.pauseOpen ? closePause() : openPause('pause'); });
$('interact-cue').addEventListener('click', openConversation);

document.querySelectorAll('[data-g-tab]').forEach(btn => {
  btn.addEventListener('click', () => { state.gTab = btn.dataset.gTab; renderGrimoire(); Audio.uiTick(); });
});

$('ask-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = $('ask-input');
  const val = inp.value.trim();
  if (!val) return;
  inp.value = '';
  $('ask-form').hidden = true;
  askDM(val, '');
});

// Touch hold controls
function bindTouchHold(id, key) {
  const btn = $(id); if (!btn) return;
  const set = (on) => { touchHold[key] = on; btn.classList.toggle('is-held', on); if (on) Audio.unlock(); };
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => btn.addEventListener(ev, () => set(false)));
}
bindTouchHold('touch-fwd', 'fwd');
bindTouchHold('touch-left', 'left');
bindTouchHold('touch-right', 'right');

// Drag look
const canvas = $('scene-canvas');
canvas.addEventListener('pointerdown', (e) => {
  state.inputMode = 'pointer';
  isDragging = true; lastDragX = e.clientX; lastDragY = e.clientY;
  Audio.unlock();
});
window.addEventListener('pointermove', (e) => {
  if (!isDragging || !state.awake || state.pauseOpen) return;
  const dx = e.clientX - lastDragX, dy = e.clientY - lastDragY;
  lastDragX = e.clientX; lastDragY = e.clientY;
  state.yaw -= dx * 0.004;
  state.pitch = Math.max(-0.42, Math.min(0.42, state.pitch - dy * 0.003));
  if (state.talking) state.yaw = Math.max(-0.28, Math.min(0.28, state.yaw));
});
window.addEventListener('pointerup', () => { isDragging = false; });

// Keyboard
window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    if (e.key === 'Escape') { $('ask-form').hidden = true; e.target.blur(); }
    return;
  }

  if (e.key === 'Escape' || e.key === 'Tab') {
    e.preventDefault();
    if (state.pauseOpen) closePause();
    else if (state.talking && e.key === 'Escape') closeConversation();
    else openPause('pause');
    return;
  }

  if (!state.awake && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault(); wakeUp(); return;
  }

  keys.add(e.key.toLowerCase());

  if (state.talking && !state.pauseOpen) {
    if (e.key === 'ArrowDown' || e.key === 's') { e.preventDefault(); selectChoiceIndex(state.choiceIdx + 1); }
    else if (e.key === 'ArrowUp' || e.key === 'w') { e.preventDefault(); selectChoiceIndex(state.choiceIdx - 1); }
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!finishTypingInstant()) choiceButtons()[state.choiceIdx]?.click();
    } else if (/^[1-8]$/.test(e.key)) {
      const idx = parseInt(e.key, 10) - 1;
      selectChoiceIndex(idx, true);
      choiceButtons()[idx]?.click();
    } else if (e.key.toLowerCase() === 'x') {
      askDM('Cast the twenty-sided die.', 'roll');
    }
    return;
  }

  if (e.key === 'Enter' && state.awake && !state.pauseOpen) {
    if (Math.abs(state.pos.z - VOICE_POS.z) <= INTERACT_DIST + 1.2) openConversation();
  } else if (e.key.toLowerCase() === 'x' && state.awake && !state.pauseOpen) {
    triggerTableRoll();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// Gamepad connect/disconnect
window.addEventListener('gamepadconnected', (e) => {
  state.padConnected = true;
  applyGamepadUI(e.gamepad);
});
window.addEventListener('gamepaddisconnected', () => {
  const next = Array.from((navigator.getGamepads && navigator.getGamepads()) || []).find(p => p?.connected);
  if (next) applyGamepadUI(next);
  else { state.padConnected = false; updatePauseStatus(); }
});

// ---------- Gamepad Loop ----------
function pollGamepad(nowMs) {
  const pad = Array.from((navigator.getGamepads && navigator.getGamepads()) || []).find(p => p?.connected);
  if (!pad) return { moveZ: 0, moveX: 0, lookX: 0, lookY: 0 };
  if (!state.padConnected) { state.padConnected = true; applyGamepadUI(pad); }

  const b = (i) => !!(pad.buttons[i]?.pressed);
  const pressed = (i) => b(i) && !prevPadButtons[i];

  // Select / View (8) OR Menu / Start (9) opens the Grimoire / Pause Menu
  if (pressed(8) || pressed(9)) {
    if (state.pauseOpen) closePause();
    else openPause('pause');
  } else if (pressed(0)) { // A / Cross
    if (!state.awake) wakeUp();
    else if (state.talking && !state.pauseOpen) {
      if (!finishTypingInstant()) choiceButtons()[state.choiceIdx]?.click();
    } else if (!state.pauseOpen && Math.abs(state.pos.z - VOICE_POS.z) <= INTERACT_DIST + 1.2) {
      openConversation();
    }
  } else if (pressed(1)) { // B / Circle
    if (state.pauseOpen) closePause();
    else if (state.talking) closeConversation();
  } else if (pressed(2) && state.awake && !state.pauseOpen) { // X / Square
    if (state.talking) askDM('Cast the twenty-sided die.', 'roll');
    else triggerTableRoll();
  } else if (pressed(3) && state.awake) { // Y / Triangle opens Rules Tome tab
    if (state.pauseOpen && state.gTab === 'core') closePause();
    else openPause('core');
  } else if (state.pauseOpen && (pressed(4) || pressed(5))) { // LB / RB switch Grimoire tabs
    const tabs = ['pause', 'core', 'combat', 'quest', 'heroes', 'voice'];
    const next = (tabs.indexOf(state.gTab) + (pressed(5) ? 1 : -1) + tabs.length) % tabs.length;
    state.gTab = tabs[next];
    renderGrimoire();
    Audio.uiTick();
  }

  const lx = Math.abs(pad.axes[0] || 0) > 0.2 ? pad.axes[0] : 0;
  const ly = Math.abs(pad.axes[1] || 0) > 0.2 ? pad.axes[1] : 0;
  const rx = Math.abs(pad.axes[2] || 0) > 0.2 ? pad.axes[2] : 0;
  const ry = Math.abs(pad.axes[3] || 0) > 0.2 ? pad.axes[3] : 0;

  if (state.talking && !state.pauseOpen) {
    let dir = 0;
    if (b(12) || ly < -0.55) dir = -1;
    else if (b(13) || ly > 0.55) dir = 1;
    if (dir) {
      if (dir !== padRepeatDir) {
        padRepeatDir = dir; padRepeatAt = nowMs + 340; selectChoiceIndex(state.choiceIdx + dir);
      } else if (nowMs >= padRepeatAt) {
        padRepeatAt = nowMs + 145; selectChoiceIndex(state.choiceIdx + dir);
      }
    } else padRepeatDir = null;
  }

  prevPadButtons = pad.buttons.map(btn => !!btn.pressed);
  return { moveZ: ly, moveX: lx, lookX: rx, lookY: ry };
}

// ---------- Animation Loop ----------
const clock = new THREE.Clock();

function animate(nowMs) {
  const dt = Math.min(0.12, clock.getDelta());
  const t = clock.elapsedTime;

  if (xrSession) {
    updateVRFrame(dt);
  } else {
    const gp = pollGamepad(nowMs);
    if (state.awake && !state.pauseOpen) {
      if (state.talking) {
        state.pos.lerp(new THREE.Vector3(0, 1.78, TALK_STOP_Z - 0.1), Math.min(1, dt * 3.8));
        state.yaw += (0 - state.yaw) * Math.min(1, dt * 4);
        state.pitch += (0.04 - state.pitch) * Math.min(1, dt * 4);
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

        if (state.autoWalking) {
          const dz = TALK_STOP_Z - state.pos.z;
          const dx = 0 - state.pos.x;
          state.yaw += (0 - state.yaw) * Math.min(1, dt * 6);
          state.pitch += (0.03 - state.pitch) * Math.min(1, dt * 5);
          if (Math.hypot(dx, dz) < 0.65) {
            state.autoWalking = false;
            openConversation();
          } else {
            forward = 2.0;
            state.pos.x += (dx / Math.max(0.1, Math.hypot(dx, dz))) * dt * 3.0;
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
          if (state.stepAccum >= 1.85) { state.stepAccum = 0; Audio.step(); }
        }
        state.pos.y = 1.65 + Math.sin(state.bobPhase) * (moving > 0.35 ? 0.045 : 0.008);
      }

      const dist = Math.abs(state.pos.z - VOICE_POS.z);
      Audio.setProximity(Math.max(0, Math.min(1, 1 - (dist - 4.5) / 22)));
      $('interact-cue').classList.toggle('is-visible', !state.talking && dist <= INTERACT_DIST + 1.2);
    }

    playerRig.position.set(state.pos.x, 0, state.pos.z);
    playerRig.rotation.y = state.yaw;
    camera.position.set(0, state.pos.y, 0);
    camera.rotation.set(state.pitch, 0, 0, 'YXZ');
  }

  // Flickering torches
  torchLights.forEach(tl => {
    tl.light.intensity = tl.base + Math.sin(t * 7.2 + tl.phase) * 1.1 + Math.sin(t * 16.4 + tl.phase) * 0.55;
  });
  flameMeshes.forEach(fm => {
    fm.mesh.scale.y = 0.92 + Math.sin(t * 11 + fm.phase) * 0.16;
    fm.mesh.scale.x = 0.95 + Math.cos(t * 9 + fm.phase) * 0.08;
  });
  if (lanternLight) lanternLight.intensity = 20 + Math.sin(t * 5.2) * 1.4;

  // Abstract Living Brass Astrolabe animation (breathes & pulses when speaking!)
  state.voiceEnergy = Math.max(0, state.voiceEnergy - dt * 0.7);
  const pulse = 1 + state.voiceEnergy * 0.65;
  if (astrolabeGroup) {
    astrolabeGroup.position.y = 2.48 + Math.sin(t * 1.2) * 0.07;
    coreMesh.rotation.x += dt * 0.7 * pulse;
    coreMesh.rotation.y += dt * 0.95 * pulse;
    coreMesh.material.emissiveIntensity = 1.4 + Math.sin(t * 3.4) * 0.25 + state.voiceEnergy * 0.9;
    const hScale = 2.1 + Math.sin(t * 2.8) * 0.14 + state.voiceEnergy * 0.55;
    coreHalo.scale.set(hScale, hScale, 1);

    ringA.rotation.z += dt * 0.48 * pulse;
    ringA.rotation.x = 0.55 + Math.sin(t * 0.7) * 0.18;
    ringB.rotation.x -= dt * 0.34 * pulse;
    ringB.rotation.y += dt * 0.26 * pulse;
    ringC.rotation.z -= dt * 0.18 * pulse;
    ringC.rotation.y = Math.sin(t * 0.45) * 0.3;
    outerCrown.rotation.z += dt * 0.06;
  }
  if (sanctuaryGlow) {
    sanctuaryGlow.intensity = 17 + Math.sin(t * 3.0) * 1.5 + state.voiceEnergy * 8;
  }

  // Orbiting dice above the altar
  if (heroD20) {
    state.dieSpinBoost = Math.max(0, state.dieSpinBoost - dt * 3.1);
    const spin = 0.45 + state.dieSpinBoost;
    heroD20.rotation.x += dt * spin * 0.8;
    heroD20.rotation.y += dt * spin * 1.1;
    heroD20.position.y = 1.38 + Math.sin(t * 2.1) * 0.04 + Math.min(0.16, state.dieSpinBoost * 0.02);
    heroD20.material.emissiveIntensity = 0.5 + Math.min(1.4, state.dieSpinBoost * 0.22);
  }
  diceOrbit.forEach(d => {
    const ang = t * d.speed + d.phase;
    d.mesh.position.set(Math.cos(ang) * d.r, 1.38 + d.yOff + Math.sin(t * 2.4 + d.phase) * 0.03, TABLE_Z + 0.22 + Math.sin(ang) * d.r * 0.46);
    d.mesh.rotation.x += dt * 0.9; d.mesh.rotation.y += dt * 1.1;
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

  document.body.dataset.exploring = (state.awake && !state.talking && !state.pauseOpen && !xrSession) ? 'true' : 'false';
  renderer.render(scene, camera);
}

// ---------- Boot ----------
(async function boot() {
  buildChoiceList();
  await brain.loadKnowledge();
  updatePauseStatus();
  if (initScene()) {
    renderer.setAnimationLoop(animate);
  }
})();
