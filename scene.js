import * as THREE from 'three';
import { VRDialoguePanel, VRToastRibbon } from './vr-ui.js';
import {
  buildWarmTwilightPMREM,
  makeMasonryMaps,
  makeRunnerTexture,
  makeGlowTexture,
  makeContactShadowTexture,
  makeFlameTexture,
  makeBannerTexture,
  makeGodRayTexture,
  makeObsidianTexture,
} from './world-fx.js';
import { buildWeaponModel, buildShieldModel } from './weapons.js';
import { BarrowSentinel } from './foe.js';
import { CombatFX, TrialEngine } from './combat.js';
import { BlackwoodExterior } from './world-exterior.js';

// ---------- State & Constants ----------
const Audio = window.CorridorAudio;
const brain = new window.DMBrain();
const hero = new window.HeroState();

const state = {
  awake: false,
  talking: false,
  realm: 'sanctuary',   // 'sanctuary' | 'blackwood'
  questStage: 'sanctuary', // 'sanctuary' | 'trial-cleared' | 'blackwood-hook' | 'ready-barrow' | 'chapter1-complete'
  questNote: '',
  extTarget: null,
  gateOpening: 0,
  dialogueView: 'root', // 'root' | 'lore' | 'ritual-class' | 'ritual-weapon' | 'ritual-trait' | 'ritual-name'
  autoWalking: false,
  dollyTimer: 0,
  pauseOpen: false,
  gTab: 'pause',        // 'pause' | 'hero' | 'core' | 'combat' | 'quest' | 'voice'
  asking: false,
  padConnected: false,
  padFamily: 'xbox',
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
  crestTimer: null,
};

const VOICE_POS = new THREE.Vector3(0, 0, -23.4);
const TABLE_Z = -21.7;
const TALK_STOP_Z = -18.0;
const INTERACT_DIST = 6.8;

const keys = new Set();
const $ = (id) => document.getElementById(id);

let renderer, scene, camera, playerRig;
let torchLights = [], flameSprites = [], banners = [];
let astrolabeGroup, coreMesh, coreHalo, ringA, ringB, ringC, outerCrown;
let weaponShowcase = null, summonRing = null, currentWeaponKey = '';
let sanctuaryGroup = null, exteriorWorld = null, altarGroup = null;
let viewModelGroup = null, shieldViewGroup = null, viewModelKey = '', vmLunge = 0, vmGuard = 0;
let sentinel = null, combatFX = null, trial = null, gateDoor = null, leftDoor = null, rightDoor = null, gateUnlocked = false;
let combatBusy = false, hitStop = 0, camShake = 0, combatIdx = 0;
let heroD20, diceOrbit = [];
let lanternLight, dustPoints, sparkPoints, sanctuaryGlow, godRay;
let isDragging = false, lastDragX = 0, lastDragY = 0;

// WebXR (Meta Quest 2 / 3 / Pro)
let vrSupported = false, xrSession = null, vrPanel = null, vrRibbon = null;
let vrControllers = [], vrRaycaster = new THREE.Raycaster(), vrTempMat = new THREE.Matrix4();
let vrWeaponKey = '', vrHandWeapon = null, vrHandShield = null;
let vrSnapCooldown = 0, vrPrevButtons = new Map(), vrLastHovered = null;
let vrMoveVec = new THREE.Vector3(), vrFwdVec = new THREE.Vector3(), vrRightVec = new THREE.Vector3();

let prevPadButtons = [], padRepeatDir = null, padRepeatAt = 0;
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
  document.body.dataset.padFamily = family;
  const g = GLYPH_MAPS[family] || GLYPH_MAPS.xbox;
  document.querySelectorAll('[data-glyph="a"]').forEach(el => { el.textContent = g.a; });
  document.querySelectorAll('[data-glyph="b"]').forEach(el => { el.textContent = g.b; });
  document.querySelectorAll('[data-glyph="x"]').forEach(el => { el.textContent = g.x; });
  document.querySelectorAll('[data-glyph="y"]').forEach(el => { el.textContent = g.y; });
  updatePauseStatus();
}

function updatePauseStatus() {
  const h = hero.getComputed();
  const parts = [];
  if (h.forged) parts.push(`${h.name} · ${h.cls.name}`);
  parts.push(brain.isLiveConfigured() ? `Gemini (${brain.getModel().replace('gemini-', '')})` : 'Local Tome');
  if (state.padConnected) parts.push(GLYPH_MAPS[state.padFamily]?.pill || 'Gamepad');
  $('pause-status').textContent = parts.join(' · ');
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
  renderer.toneMappingExposure = 1.18;
  renderer.xr.enabled = true;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070e);
  scene.fog = new THREE.FogExp2(0x060812, 0.048);

  // Real procedural twilight-and-hearth reflections so brass & steel genuinely gleam!
  scene.environment = buildWarmTwilightPMREM(renderer);

  playerRig = new THREE.Group();
  playerRig.position.set(state.pos.x, 0, state.pos.z);
  scene.add(playerRig);

  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.set(0, 1.65, 0);
  playerRig.add(camera);

  setupVRControllers();

  sanctuaryGroup = new THREE.Group();
  scene.add(sanctuaryGroup);
  const sAdd = (obj) => sanctuaryGroup.add(obj);

  const hemi = new THREE.HemisphereLight(0x708ec4, 0x2a1f16, 1.0);
  sAdd(hemi);

  // Multi-map PBR stone textures (color + bump + roughness)
  const floorMaps = makeMasonryMaps({ cols: 4, rows: 6, repX: 2, repY: 11, dampFloor: true });
  const wallMaps = makeMasonryMaps({ cols: 3, rows: 7, repX: 9, repY: 2, dampFloor: false });

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMaps.map, bumpMap: floorMaps.bumpMap, bumpScale: 0.06,
    roughnessMap: floorMaps.roughnessMap, roughness: 0.85, metalness: 0.22
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallMaps.map, bumpMap: wallMaps.bumpMap, bumpScale: 0.08,
    roughnessMap: wallMaps.roughnessMap, roughness: 0.92, metalness: 0.08
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3a4254, roughness: 0.62, metalness: 0.3 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6ba6c, roughness: 0.22, metalness: 0.92 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x22252e, roughness: 0.44, metalness: 0.84 });

  const glowTex = makeGlowTexture();
  const flameTex = makeFlameTexture();
  const contactTex = makeContactShadowTexture();
  const bannerTex = makeBannerTexture();

  // Floor, ceiling, walls
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 34), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -12.5); sAdd(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 34), trimMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 5.2, -12.5); sAdd(ceil);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 5.4), wallMat);
  leftWall.rotation.y = Math.PI / 2; leftWall.position.set(-3.25, 2.7, -12.5); sAdd(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 5.4), wallMat);
  rightWall.rotation.y = -Math.PI / 2; rightWall.position.set(3.25, 2.7, -12.5); sAdd(rightWall);

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 5.6), wallMat);
  backWall.position.set(0, 2.8, 4.4); backWall.rotation.y = Math.PI; sAdd(backWall);

  const apseMat = new THREE.MeshStandardMaterial({
    map: wallMaps.map, bumpMap: wallMaps.bumpMap, bumpScale: 0.06,
    color: 0x454e64, roughness: 0.82, metalness: 0.14, side: THREE.DoubleSide
  });
  const farWall = new THREE.Mesh(new THREE.CylinderGeometry(4.65, 4.65, 5.8, 24, 1, true, Math.PI * 0.5, Math.PI), apseMat);
  farWall.position.set(0, 2.9, -24.2); sAdd(farWall);

  // Woven crimson & gold brocade tapestry runner
  const runnerTex = makeRunnerTexture();
  const runner = new THREE.Mesh(
    new THREE.PlaneGeometry(1.56, 25),
    new THREE.MeshStandardMaterial({ map: runnerTex, roughness: 0.9, metalness: 0.06 })
  );
  runner.rotation.x = -Math.PI / 2; runner.position.set(0, 0.012, -9.5); sAdd(runner);

  // Vaulted arches, stepped plinths, double-tiered capitals, swaying banners & layered flames
  const archGeo = new THREE.TorusGeometry(3.15, 0.28, 10, 26, Math.PI);
  const bannerGeo = new THREE.PlaneGeometry(0.68, 1.85);
  const shadowGeo = new THREE.PlaneGeometry(1.65, 1.65);
  const shadowMat = new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, opacity: 0.65, depthWrite: false });

  [1.5, -3.0, -7.5, -12.0, -16.5, -20.8].forEach((z, idx) => {
    for (const side of [-1, 1]) {
      const px = side * 2.95;
      // Contact shadow under plinth
      const sh = new THREE.Mesh(shadowGeo, shadowMat);
      sh.rotation.x = -Math.PI / 2; sh.position.set(px - side * 0.12, 0.014, z); sanctuaryGroup.add(sh);

      // Stepped plinth base
      const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.24, 0.86), trimMat);
      pBase.position.set(px, 0.12, z); sanctuaryGroup.add(pBase);
      const pStep = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 0.7), trimMat);
      pStep.position.set(px, 0.34, z); sanctuaryGroup.add(pStep);

      // Shaft + brass collar
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.54, 3.16, 0.54), trimMat);
      shaft.position.set(px, 2.02, z); sanctuaryGroup.add(shaft);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.6), brassMat);
      collar.position.set(px, 3.52, z); sanctuaryGroup.add(collar);

      // Double-tiered capital
      const cap1 = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.16, 0.74), trimMat);
      cap1.position.set(px, 3.64, z); sanctuaryGroup.add(cap1);
      const cap2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.9), trimMat);
      cap2.position.set(px, 3.8, z); sanctuaryGroup.add(cap2);

      // Swaying woven banner on alternating bays
      if (idx === 1 || idx === 3 || idx === 5) {
        const bPivot = new THREE.Group();
        bPivot.position.set(side * 3.16, 3.32, z + 2.2);
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 8), brassMat);
        bar.rotation.x = Math.PI / 2; bPivot.add(bar);
        const banner = new THREE.Mesh(
          bannerGeo,
          new THREE.MeshStandardMaterial({ map: bannerTex, transparent: true, side: THREE.DoubleSide, roughness: 0.88 })
        );
        banner.position.y = -0.94;
        banner.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        bPivot.add(banner);
        sanctuaryGroup.add(bPivot);
        banners.push({ pivot: bPivot, side, phase: Math.random() * 10 });
      }

      if (idx >= 1 && idx <= 4) {
        addSconce(side * 2.58, 2.35, z, side, ironMat, flameTex, glowTex, idx === 2 || idx === 4 || (idx === 3 && side === 1));
      }
    }
    const arch = new THREE.Mesh(archGeo, trimMat);
    arch.position.set(0, 3.45, z); arch.scale.set(0.95, 0.55, 1); sanctuaryGroup.add(arch);
  });

  // Raised Circular Sanctuary Dais + Stepped Rim
  const daisBase = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.72, 0.14, 40), trimMat);
  daisBase.position.set(0, 0.07, -23.0); sanctuaryGroup.add(daisBase);
  const daisTop = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.28, 0.16, 40), new THREE.MeshStandardMaterial({ map: floorMaps.map, roughness: 0.44, metalness: 0.25 }));
  daisTop.position.set(0, 0.22, -23.0); sanctuaryGroup.add(daisTop);
  const daisRing = new THREE.Mesh(new THREE.RingGeometry(2.74, 2.86, 56), new THREE.MeshBasicMaterial({ color: 0xe6ba6c, side: THREE.DoubleSide, transparent: true, opacity: 0.62 }));
  daisRing.rotation.x = -Math.PI / 2; daisRing.position.set(0, 0.31, -23.0); sanctuaryGroup.add(daisRing);

  // Volumetric God-Ray light shaft descending onto the sanctuary dais!
  godRay = new THREE.Mesh(
    new THREE.ConeGeometry(3.0, 6.2, 24, 1, true),
    new THREE.MeshBasicMaterial({
      map: makeGodRayTexture(), color: 0xffd284, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    })
  );
  godRay.position.set(0, 3.1, -22.8);
  sanctuaryGroup.add(godRay);

  // Carved obsidian altar wrapped in altarGroup so it hides cleanly during combat!
  altarGroup = new THREE.Group();
  const aAdd = (obj) => altarGroup.add(obj);
  const altarShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.0), shadowMat);
  altarShadow.rotation.x = -Math.PI / 2; altarShadow.position.set(0, 0.305, TABLE_Z); aAdd(altarShadow);

  const obsidianTex = makeObsidianTexture();
  const tableTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.68, 0.14, 1.18),
    new THREE.MeshStandardMaterial({ map: obsidianTex, roughness: 0.62, metalness: 0.24 })
  );
  tableTop.position.set(0, 1.06, TABLE_Z); aAdd(tableTop);
  const tableApron = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.1, 1.0), trimMat);
  tableApron.position.set(0, 0.96, TABLE_Z); aAdd(tableApron);
  const tableTrim = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.032, 1.22), brassMat);
  tableTrim.position.set(0, 1.125, TABLE_Z); aAdd(tableTrim);

  for (const lx of [-0.98, 0.98]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.86, 0.78), trimMat);
    leg.position.set(lx, 0.62, TABLE_Z); aAdd(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.9), trimMat);
    foot.position.set(lx, 0.25, TABLE_Z); aAdd(foot);
  }

  // Brass Lantern on table left (with soft contact shadow & flame sprite)
  const lSh = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), shadowMat);
  lSh.rotation.x = -Math.PI / 2; lSh.position.set(-0.92, 1.15, TABLE_Z + 0.1); aAdd(lSh);
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 12), brassMat);
  lBase.position.set(-0.92, 1.18, TABLE_Z + 0.1); aAdd(lBase);
  const lFlame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  lFlame.position.set(-0.92, 1.33, TABLE_Z + 0.1); lFlame.scale.set(0.24, 0.28, 1); aAdd(lFlame);
  flameSprites.push({ sprite: lFlame, baseH: 0.28, phase: 2.1 });
  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 10), ironMat);
  lCap.position.set(-0.92, 1.5, TABLE_Z + 0.1); aAdd(lCap);
  const lHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc668, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }));
  lHalo.position.set(-0.92, 1.34, TABLE_Z + 0.1); lHalo.scale.set(1.2, 1.2, 1); aAdd(lHalo);

  // Open illuminated Rules Tome on table right
  const tSh = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.64), shadowMat);
  tSh.rotation.x = -Math.PI / 2; tSh.position.set(0.82, 1.15, TABLE_Z + 0.06); aAdd(tSh);
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.46), new THREE.MeshStandardMaterial({ color: 0x452218, roughness: 0.72 }));
  cover.position.set(0.82, 1.16, TABLE_Z + 0.06); cover.rotation.y = -0.24; aAdd(cover);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.39), new THREE.MeshStandardMaterial({ color: 0xf4e6c8, emissive: 0x523414, emissiveIntensity: 0.42 }));
  pages.position.set(0.82, 1.19, TABLE_Z + 0.06); pages.rotation.y = -0.24; aAdd(pages);
  sAdd(altarGroup);

  // Sanctuary lighting
  lanternLight = new THREE.PointLight(0xffb858, 22, 18, 1.3);
  lanternLight.position.set(-0.55, 2.05, TABLE_Z + 0.65); sanctuaryGroup.add(lanternLight);

  sanctuaryGlow = new THREE.PointLight(0xffcf7d, 19, 18, 1.3);
  sanctuaryGlow.position.set(0, 3.1, -22.5); sanctuaryGroup.add(sanctuaryGlow);

  const rimLight = new THREE.PointLight(0x74a8eb, 16, 15, 1.25);
  rimLight.position.set(0, 3.2, -25.8); sanctuaryGroup.add(rimLight);

  // Abstract Mythic Entity: The Voice of the Lantern
  buildVoiceAstrolabe(brassMat);

  // Live 3D Weapon Showcase container (raised cleanly above altar with brass summon ring!)
  weaponShowcase = new THREE.Group();
  weaponShowcase.position.set(0, 2.08, TABLE_Z + 0.62);
  weaponShowcase.visible = false;
  scene.add(weaponShowcase);

  summonRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.48, 40),
    new THREE.MeshBasicMaterial({ color: 0xf0be67, side: THREE.DoubleSide, transparent: true, opacity: 0.62 })
  );
  summonRing.rotation.x = -Math.PI / 2;
  summonRing.position.set(0, 1.28, TABLE_Z + 0.62);
  summonRing.visible = false;
  scene.add(summonRing);

  // Act II: Barrow Sentinel & Combat VFX & Awakening Iron Threshold Gate (Act III hook!)
  sentinel = new BarrowSentinel();
  scene.add(sentinel.group);
  combatFX = new CombatFX(scene);
  trial = new TrialEngine(hero);

  // Split Skyrim-style First-Person Combat Stance: Weapon (Right) + Shield (Left)!
  viewModelGroup = new THREE.Group();
  viewModelGroup.position.set(0.46, -0.34, -0.82);
  viewModelGroup.rotation.set(0.18, -0.28, -0.1);
  viewModelGroup.visible = false;
  camera.add(viewModelGroup);

  shieldViewGroup = new THREE.Group();
  shieldViewGroup.position.set(-0.48, -0.34, -0.78);
  shieldViewGroup.rotation.set(0.08, 0.42, 0.06);
  shieldViewGroup.visible = false;
  camera.add(shieldViewGroup);

  // Heavy Twin-Door Iron Threshold Gate embedded in the far apse (physically swings open!)
  gateDoor = new THREE.Group();
  gateDoor.position.set(0, 0.22, -25.4);
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x202430, roughness: 0.52, metalness: 0.82 });
  leftDoor = new THREE.Group(); leftDoor.position.set(-1.35, 0, 0);
  const ldMesh = new THREE.Mesh(new THREE.BoxGeometry(1.32, 3.6, 0.22), doorMat);
  ldMesh.position.set(0.66, 1.8, 0); leftDoor.add(ldMesh);
  rightDoor = new THREE.Group(); rightDoor.position.set(1.35, 0, 0);
  const rdMesh = new THREE.Mesh(new THREE.BoxGeometry(1.32, 3.6, 0.22), doorMat);
  rdMesh.position.set(-0.66, 1.8, 0); rightDoor.add(rdMesh);
  gateDoor.add(leftDoor, rightDoor);

  // Cool twilight moonlight glow revealed when the twin iron doors swing wide
  const gateMoonGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.65, 3.55),
    new THREE.MeshBasicMaterial({ color: 0x7cb0f2, transparent: true, opacity: 0.72 })
  );
  gateMoonGlow.position.set(0, 1.8, -0.14);
  gateDoor.add(gateMoonGlow);

  const gSeal = new THREE.Mesh(
    new THREE.TorusGeometry(0.66, 0.045, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0xf0be67, emissive: 0x3b8be8, emissiveIntensity: 0.0, roughness: 0.3, metalness: 0.8 })
  );
  gSeal.name = 'seal';
  gSeal.position.set(0, 1.8, 0.16);
  gateDoor.add(gSeal);
  gateDoor.visible = false;
  sAdd(gateDoor);

  // Act III Exterior World: Storm-Lashed Blackwood Ridge & The Weary Traveler
  exteriorWorld = new BlackwoodExterior();
  scene.add(exteriorWorld.group);

  // Orbiting polyhedral dice above altar
  heroD20 = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.145, 0),
    new THREE.MeshStandardMaterial({ color: 0xf0be67, emissive: 0x8a4d12, emissiveIntensity: 0.56, roughness: 0.2, metalness: 0.72, flatShading: true })
  );
  heroD20.position.set(0, 1.46, TABLE_Z + 0.24);
  heroD20.add(new THREE.LineSegments(new THREE.EdgesGeometry(heroD20.geometry), new THREE.LineBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.68 })));
  scene.add(heroD20);

  [
    { geo: new THREE.DodecahedronGeometry(0.068, 0), color: 0x62a8e8, r: 0.42, speed: 0.75, yOff: 0.04, phase: 0 },
    { geo: new THREE.OctahedronGeometry(0.064, 0),   color: 0xe06a46, r: 0.42, speed: 0.75, yOff: -0.04, phase: Math.PI },
  ].forEach(d => {
    const m = new THREE.Mesh(d.geo, new THREE.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: 0.34, roughness: 0.26, metalness: 0.58, flatShading: true }));
    scene.add(m);
    diceOrbit.push({ mesh: m, ...d });
  });

  // Drifting golden embers + micro sparks
  dustPoints = buildParticles(220, 0.14, 0xf8d898, 0.68, 6.2);
  sparkPoints = buildParticles(90, 0.08, 0xffaa42, 0.85, 3.2);

  const startLight = new THREE.PointLight(0x4f70a2, 5.5, 11, 1.8);
  startLight.position.set(0, 2.8, 3.0); sanctuaryGroup.add(startLight);

  vrPanel = new VRDialoguePanel(window.DM_PROMPTS);
  vrPanel.group.position.set(0, 1.95, TABLE_Z + 0.95);
  vrPanel.group.rotation.x = -0.05;
  scene.add(vrPanel.group);

  vrRibbon = new VRToastRibbon();
  vrRibbon.group.visible = false;
  camera.add(vrRibbon.group);

  window.addEventListener('resize', onResize);
  checkWebXRSupport();
  return true;
}

function buildParticles(count, size, color, opacity, spreadX) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spreadX;
    positions[i * 3 + 1] = 0.2 + Math.random() * 4.6;
    positions[i * 3 + 2] = 2.8 - Math.random() * 29.0;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    map: makeGlowTexture('rgba(255,240,196,1)', 'rgba(245,180,82,0.44)'),
    color, size, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  scene.add(pts);
  return pts;
}

function addSconce(x, y, z, side, ironMat, flameTex, glowTex, withLight) {
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.05), ironMat);
  bracket.position.set(x + side * 0.16, y - 0.16, z); sanctuaryGroup.add(bracket);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.055, 0.16, 10), ironMat);
  cup.position.set(x, y - 0.08, z); sanctuaryGroup.add(cup);

  // Multi-layered billboard flame sprite (no primitive cone!)
  const f1 = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  f1.position.set(x, y + 0.14, z); f1.scale.set(0.28, 0.36, 1); sanctuaryGroup.add(f1);
  flameSprites.push({ sprite: f1, baseH: 0.36, phase: Math.random() * 10 });

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffad48, transparent: true, opacity: 0.56, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.set(x, y + 0.14, z); halo.scale.set(1.05, 1.05, 1); sanctuaryGroup.add(halo);

  if (withLight) {
    const pt = new THREE.PointLight(0xffa445, 11, 12, 1.42);
    pt.position.set(x - side * 0.34, y + 0.2, z); sanctuaryGroup.add(pt);
    torchLights.push({ light: pt, base: 11, phase: Math.random() * 10 });
  }
}

function buildVoiceAstrolabe(brassMat) {
  astrolabeGroup = new THREE.Group();
  astrolabeGroup.position.set(0, 2.75, VOICE_POS.z);

  coreMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.26, 0),
    new THREE.MeshStandardMaterial({ color: 0xffe4a8, emissive: 0xffa838, emissiveIntensity: 1.5, roughness: 0.16, metalness: 0.5, flatShading: true })
  );
  astrolabeGroup.add(coreMesh);

  coreHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,244,210,1)', 'rgba(255,172,62,0.52)'),
    color: 0xffcb72, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  coreHalo.scale.set(2.2, 2.2, 1);
  astrolabeGroup.add(coreHalo);

  ringA = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 12, 52), brassMat);
  ringA.rotation.x = 0.55; astrolabeGroup.add(ringA);

  ringB = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.028, 12, 58), brassMat);
  ringB.rotation.y = 0.7; astrolabeGroup.add(ringB);

  ringC = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.024, 10, 68), brassMat);
  const studGeo = new THREE.OctahedronGeometry(0.05, 0);
  const studMat = new THREE.MeshBasicMaterial({ color: 0xffe5ad });
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const st = new THREE.Mesh(studGeo, studMat);
    st.position.set(Math.cos(ang) * 1.16, Math.sin(ang) * 1.16, 0);
    ringC.add(st);
  }
  astrolabeGroup.add(ringC);

  outerCrown = new THREE.Mesh(
    new THREE.TorusGeometry(1.54, 0.042, 12, 72),
    new THREE.MeshStandardMaterial({ color: 0x2a3750, emissive: 0x2a4e82, emissiveIntensity: 0.58, roughness: 0.34, metalness: 0.8 })
  );
  outerCrown.position.z = -0.35; astrolabeGroup.add(outerCrown);

  scene.add(astrolabeGroup);
}

function showWeaponAboveAltar(weaponId, includeShield = false) {
  if (!weaponShowcase) return;
  const key = `${weaponId}:${includeShield ? 1 : 0}`;
  if (currentWeaponKey === key && weaponShowcase.visible) return;
  currentWeaponKey = key;
  while (weaponShowcase.children.length) weaponShowcase.remove(weaponShowcase.children[0]);
  weaponShowcase.add(buildWeaponModel(weaponId, includeShield));
  weaponShowcase.visible = true;
  if (summonRing) summonRing.visible = true;
}

function hideWeaponShowcase() {
  if (weaponShowcase) weaponShowcase.visible = false;
  if (summonRing) summonRing.visible = false;
  currentWeaponKey = '';
}

function syncViewModel() {
  if (!viewModelGroup || !shieldViewGroup) return;
  const h = hero.getComputed();
  const key = `${h.weaponId}:${h.offHandId ? 1 : 0}`;
  if (viewModelKey !== key) {
    viewModelKey = key;
    while (viewModelGroup.children.length) viewModelGroup.remove(viewModelGroup.children[0]);
    while (shieldViewGroup.children.length) shieldViewGroup.remove(shieldViewGroup.children[0]);
    // Weapon always goes solo in right hand; Heater Shield gets dedicated left hand!
    const wm = buildWeaponModel(h.weaponId, false);
    wm.scale.setScalar(0.56);
    viewModelGroup.add(wm);
    if (h.offHandId === 'shield') {
      const sh = buildShieldModel();
      sh.scale.setScalar(0.76);
      shieldViewGroup.add(sh);
    }
  }
  shieldViewGroup.visible = !!(trial?.active && !xrSession && h.offHandId === 'shield');
  syncVRHands();
}

function syncVRHands() {
  if (!vrControllers.length) return;
  const h = hero.getComputed();
  const wantShow = !!(xrSession && trial?.active);
  const key = `${h.weaponId}:${h.offHandId ? 1 : 0}`;
  const rightCtrl = vrControllers.find(c => c.userData.handedness === 'right') || vrControllers[1];
  const leftCtrl = vrControllers.find(c => c.userData.handedness === 'left') || vrControllers[0];

  if (vrWeaponKey !== key || !vrHandWeapon) {
    vrWeaponKey = key;
    if (vrHandWeapon?.parent) vrHandWeapon.parent.remove(vrHandWeapon);
    if (vrHandShield?.parent) vrHandShield.parent.remove(vrHandShield);
    vrHandWeapon = buildWeaponModel(h.weaponId, false);
    vrHandWeapon.scale.setScalar(0.46);
    vrHandWeapon.position.set(0, 0.02, -0.18);
    vrHandWeapon.rotation.set(-Math.PI / 2 + 0.35, 0, 0);
    if (rightCtrl) rightCtrl.add(vrHandWeapon);

    if (h.offHandId === 'shield') {
      vrHandShield = buildShieldModel();
      vrHandShield.scale.setScalar(0.58);
      vrHandShield.position.set(-0.04, 0.04, -0.06);
      vrHandShield.rotation.set(-0.1, 0.35, 0);
      if (leftCtrl) leftCtrl.add(vrHandShield);
    } else {
      vrHandShield = null;
    }
  }
  if (vrHandWeapon) vrHandWeapon.visible = wantShow;
  if (vrHandShield) vrHandShield.visible = !!(wantShow && h.offHandId === 'shield');
}

function showChapterCard(eyebrow, title, sub, durationMs = 2800) {
  $('cc-eyebrow').textContent = eyebrow;
  $('cc-title').textContent = title;
  $('cc-sub').textContent = sub;
  const c = $('chapter-card');
  c.classList.add('is-open');
  if (xrSession && vrRibbon) vrRibbon.showBanner(eyebrow, title, sub, durationMs);
  setTimeout(() => c.classList.remove('is-open'), durationMs);
}

function openGateAndEnterBlackwood() {
  closePause();
  closeConversation();
  $('interact-cue').classList.remove('is-visible');
  if (trial?.active) exitTrial(false, true);
  state.realm = 'sanctuary';
  state.awake = true;
  state.dollyTimer = 0;
  state.autoWalking = false;
  if (exteriorWorld) exteriorWorld.group.visible = false;
  if (sanctuaryGroup) sanctuaryGroup.visible = true;
  if (altarGroup) altarGroup.visible = false;
  if (astrolabeGroup) astrolabeGroup.visible = false;
  if (heroD20) heroD20.visible = false;
  diceOrbit.forEach(d => { d.mesh.visible = false; });
  hideWeaponShowcase();
  state.pos.set(0, 1.72, -19.2);
  state.yaw = 0;
  state.pitch = 0.02;
  if (playerRig && camera) {
    playerRig.position.set(state.pos.x, 0, state.pos.z);
    playerRig.rotation.y = state.yaw;
    camera.position.set(0, state.pos.y, 0);
    camera.rotation.set(state.pitch, 0, 0, 'YXZ');
  }
  Audio.gateRumble();
  if (gateDoor) {
    gateDoor.visible = true;
    if (leftDoor) leftDoor.rotation.y = 0;
    if (rightDoor) rightDoor.rotation.y = 0;
    const seal = gateDoor.getObjectByName('seal');
    if (seal) seal.material.emissiveIntensity = 2.6;
  }
  state.gateOpening = 1.9;
  setTimeout(() => showChapterCard('Chapter I', 'The Road to Blackwood', 'The Lantern Barrow Awaits', 3200), 650);
  setTimeout(() => enterBlackwood(), 1750);
}

function enterBlackwood() {
  state.realm = 'blackwood';
  state.extTarget = null;
  state.gateOpening = 0;
  closePause();
  closeConversation();
  $('interact-cue').classList.remove('is-visible');
  if (trial?.active) exitTrial(false, true);
  if (sanctuaryGroup) sanctuaryGroup.visible = false;
  if (altarGroup) altarGroup.visible = true;
  if (astrolabeGroup) astrolabeGroup.visible = false;
  if (heroD20) heroD20.visible = false;
  diceOrbit.forEach(d => { d.mesh.visible = false; });
  if (dustPoints) dustPoints.visible = false;
  if (sparkPoints) sparkPoints.visible = false;
  hideWeaponShowcase();
  if (exteriorWorld) exteriorWorld.group.visible = true;
  scene.fog.color.setHex(0x0b1224);
  scene.fog.density = 0.022;
  state.pos.copy(exteriorWorld.spawnPos);
  state.yaw = 0;
  state.pitch = 0.04;
  Audio.setRealm('blackwood');
  Audio.thunder();
  document.querySelector('.portrait-medallion img').src = './img/tavern-portrait.jpg';
  document.querySelector('.speaker-name').textContent = 'The Blacksmith · The Weary Traveler';
}

function returnToSanctuary() {
  state.realm = 'sanctuary';
  state.extTarget = null;
  closeConversation();
  if (exteriorWorld) exteriorWorld.group.visible = false;
  if (sanctuaryGroup) sanctuaryGroup.visible = true;
  if (altarGroup) altarGroup.visible = true;
  if (astrolabeGroup) astrolabeGroup.visible = true;
  if (heroD20) heroD20.visible = true;
  diceOrbit.forEach(d => { d.mesh.visible = true; });
  if (dustPoints) dustPoints.visible = true;
  if (sparkPoints) sparkPoints.visible = true;
  scene.fog.color.setHex(0x060812);
  scene.fog.density = 0.048;
  state.pos.set(0, 1.65, -14.5);
  state.yaw = 0;
  state.pitch = 0.02;
  Audio.setRealm('sanctuary');
  document.querySelector('.portrait-medallion img').src = './img/dm-portrait.jpg';
  document.querySelector('.speaker-name').textContent = 'The Voice of the Lantern';
  showChapterCard('Sanctuary', 'The Lantern Hall', 'Return Anytime', 2000);
}

function getBlackwoodTarget() {
  if (!exteriorWorld) return null;
  const dists = [
    { id: 'tavern',   label: 'The Weary Traveler', d: Math.hypot(state.pos.x - exteriorWorld.tavernDoor.x, state.pos.z - exteriorWorld.tavernDoor.z), max: 6.4 },
    { id: 'campfire', label: 'Rest by Fire',       d: Math.hypot(state.pos.x - exteriorWorld.campfirePos.x, state.pos.z - exteriorWorld.campfirePos.z), max: 3.6 },
    { id: 'barrow',   label: 'The Lantern Barrow', d: Math.hypot(state.pos.x - exteriorWorld.barrowPos.x, state.pos.z - exteriorWorld.barrowPos.z), max: 5.8 },
    { id: 'arch',     label: 'Return to Sanctuary', d: Math.hypot(state.pos.x - exteriorWorld.sanctuaryArch.x, state.pos.z - exteriorWorld.sanctuaryArch.z), max: 2.3 },
  ].filter(item => item.d <= item.max);
  dists.sort((a, b) => a.d - b.d);
  return dists[0] || null;
}

function interactBlackwood() {
  const tgt = getBlackwoodTarget();
  if (!tgt) return;
  state.extTarget = tgt.id;
  if (tgt.id === 'tavern') openBlacksmithEncounter();
  else if (tgt.id === 'campfire') restByCampfire();
  else if (tgt.id === 'barrow') openBarrowMouthEncounter();
  else if (tgt.id === 'arch') returnToSanctuary();
}

function restByCampfire() {
  if (trial) {
    trial.heroHp = trial.heroMax;
    trial.classArtUsed = false;
  }
  Audio.drinkChime();
  showChapterCard('Short Rest', 'Embers of Blackwood', 'HP Restored · Class Art Refreshed', 2200);
}

function openBarrowMouthEncounter() {
  if (state.talking) return;
  state.talking = true;
  state.extTarget = 'barrow';
  document.body.classList.add('is-dialogue');
  $('interact-cue').classList.remove('is-visible');
  if (xrSession && vrPanel) {
    vrPanel.setStatusLine('');
    vrPanel.setSpeaker('The Lantern Barrow · Threshold', brain.isLiveConfigured() ? 'Gemini Live' : 'Local Tome');
    placeVRPanel('dialogue');
    vrPanel.group.visible = true;
  } else {
    $('dm-drawer').classList.add('is-open');
  }
  document.querySelector('.portrait-medallion img').src = './img/dm-portrait.jpg';
  document.querySelector('.speaker-name').textContent = 'The Lantern Barrow · Threshold';
  Audio.chimeGreet();

  const h = hero.getComputed();
  typeSpeech('Green fire hisses from twin iron braziers beside mossy stone steps. From the darkness drifts a goblin chuckle—and the faint echo of Mira’s voice. Your Chapter I chronicle reaches the threshold.');

  const finishClimax = (stat, okMsg, failMsg) => () => {
    const d20 = Math.floor(Math.random() * 20) + 1;
    const m = window.DQ_MOD(h.stats[stat]);
    const total = d20 + m;
    const ok = d20 === 20 || (d20 !== 1 && total >= 12);
    showRollCrest(d20, m, `${stat} · Barrow Threshold`);
    Audio.dieRoll(ok);
    state.questStage = 'chapter1-complete';
    state.questNote = ok ? okMsg : failMsg;
    hero.setQuest(state.questStage, state.questNote);
    typeSpeech(`${state.questNote} (Chapter I Checkpoint Complete — ready for Room 2 inside The Lantern Barrow!)`);
    showChapterCard('Chapter I Complete', h.name + ' · ' + h.cls.name, `AC ${h.ac} · +${h.atkMod} Hit · ${h.gold} Gold`, 3200);
    renderChoices([
      { id: 'pack',  label: 'Review Hero & Pack Chronicle', meta: 'I', action: () => openPause('hero') },
      { id: 'quest', label: 'Open The Lantern Barrow Log', meta: 'Quest', action: () => openPause('quest') },
      { id: 'sanct', label: 'Return to Sanctuary Hall', meta: 'Indoor', action: returnToSanctuary },
      { id: 'leave', label: 'Wait by the green-lit ridge.', muted: true, action: closeConversation },
    ]);
  };

  renderChoices([
    { id: 'sneak', label: 'Creep past the braziers in silence.', meta: `DEX ${window.DQ_FMT_MOD(window.DQ_MOD(h.stats.DEX))} · DC 12`,
      action: finishClimax('DEX', 'You slip unseen behind the mossy lintel—Surprise round secured against the goblin sentries!', 'Wet gravel shifts beneath your boot, alerting the sentries—steel drawn, you hold the high ground!') },
    { id: 'sense', label: 'Listen for echoes from the deep chamber.', meta: `WIS ${window.DQ_FMT_MOD(window.DQ_MOD(h.stats.WIS))} · DC 12`,
      action: finishClimax('WIS', 'You count two sentries by the fire and a tripwire ahead—perfect tactical read.', 'Thunder masks the voices below, though the green flame clearly marks the main descent.') },
    { id: 'leave', label: 'Return to the ridge trail.', muted: true, action: closeConversation },
  ]);
}

function placeVRPanel(mode = 'dialogue') {
  if (!vrPanel) return;
  if (mode === 'combat') {
    vrPanel.group.position.set(0, 0.92, -17.35);
    vrPanel.group.rotation.set(-0.34, 0, 0);
    vrPanel.group.scale.setScalar(0.82);
  } else if (state.realm === 'blackwood') {
    const dist = 2.8;
    const fx = state.pos.x - Math.sin(state.yaw) * dist;
    const fz = state.pos.z - Math.cos(state.yaw) * dist;
    vrPanel.group.position.set(fx, 1.68, fz);
    vrPanel.group.rotation.set(-0.04, state.yaw, 0);
    vrPanel.group.scale.setScalar(0.95);
  } else {
    vrPanel.group.position.set(0, 1.95, TABLE_Z + 0.95);
    vrPanel.group.rotation.set(-0.05, 0, 0);
    vrPanel.group.scale.setScalar(1.0);
  }
}

function syncVRCombat(logMsg) {
  if (!vrPanel || !trial?.active) return;
  const h = hero.getComputed();
  const ac = h.ac + (trial.guarding ? 2 : 0) + (trial.arcaneWard ? 5 : 0);
  const intent = trial.over ? (trial.victory ? 'Shattered' : 'Victorious') : (trial.intent.kind === 'heavy' ? '⚠ Heavy Cleave' : (trial.intent.kind === 'guard' ? 'Iron Guard' : 'Swift Slash'));
  const artLabel = h.classId === 'fighter' ? 'Second Wind' : (h.classId === 'rogue' ? 'Shadow Feint' : 'Arcane Lance');
  const potions = (h.pack || []).filter(p => p.id === 'draught' || p.id === 'sunstone').reduce((a, b) => a + b.qty, 0);
  const altWeaponId = h.cls.weaponChoices.find(wid => wid !== h.weaponId);
  const busy = combatBusy || trial.turn !== 'hero' || trial.over;

  vrPanel.setSpeaker('Trial of Steel', `${h.name} · ${h.cls.name}`);
  vrPanel.setStatusLine(`${h.name.toUpperCase()} ${trial.heroHp}/${trial.heroMax} HP · AC ${ac}   |   SENTINEL ${trial.enemyHp}/${trial.enemyMax} HP · ${intent}`);
  vrPanel.setSpeech(logMsg || $('combat-log').textContent || 'Choose your action.');
  const vrChoices = [
    { id: 'strike', label: `Strike (${h.main.name.split(' ').pop()})`, meta: h.main.die, disabled: busy, action: () => runCombatAction('strike') },
    { id: 'art',    label: artLabel, meta: trial.classArtUsed ? 'Spent' : 'Class Art', disabled: busy || trial.classArtUsed, action: () => runCombatAction('art') },
    { id: 'guard',  label: 'Guard', meta: '+2 AC · Disadv', disabled: busy, action: () => runCombatAction('guard') },
    {
      id: 'drink',
      label: potions > 0 ? 'Drink Healing Tonic' : 'No Tonics Left',
      meta: `${potions} left`,
      disabled: busy || potions <= 0,
      action: () => {
        const used = trial.useDraught();
        if (used) {
          Audio.drinkChime();
          spawnCallout(`+${used.heal} HP`, 'is-heal');
          $('combat-log').textContent = `You drank ${used.name} (+${used.heal} HP).`;
          combatBusy = true;
          updateCombatHUD();
          setTimeout(runEnemyTurn, 950);
        }
      },
    },
  ];
  if (altWeaponId && window.DQ_WEAPONS[altWeaponId]) {
    vrChoices.push({
      id: 'swap',
      label: `Swap → ${window.DQ_WEAPONS[altWeaponId].name}`,
      meta: window.DQ_WEAPONS[altWeaponId].die,
      disabled: busy,
      action: () => {
        hero.setWeapon(altWeaponId);
        syncViewModel();
        $('combat-log').textContent = `Equipped ${window.DQ_WEAPONS[altWeaponId].name}!`;
        Audio.steelClang(false);
        updateCombatHUD();
      },
    });
  }
  vrPanel.setChoices(vrChoices);
  if (xrSession) {
    placeVRPanel('combat');
    vrPanel.group.visible = true;
  }
}

function openBlacksmithEncounter() {
  if (state.talking) return;
  state.talking = true;
  document.body.classList.add('is-dialogue');
  $('interact-cue').classList.remove('is-visible');
  if (xrSession && vrPanel) {
    vrPanel.setStatusLine('');
    vrPanel.setSpeaker('The Blacksmith · The Weary Traveler', brain.isLiveConfigured() ? 'Gemini Live' : 'Local Tome');
    placeVRPanel('dialogue');
    vrPanel.group.visible = true;
  } else {
    $('dm-drawer').classList.add('is-open');
  }
  Audio.chimeGreet();

  document.querySelector('.portrait-medallion img').src = './img/tavern-portrait.jpg';
  document.querySelector('.speaker-name').textContent = 'The Blacksmith · The Weary Traveler';
  if (state.questStage === 'ready-barrow' || state.questStage === 'chapter1-complete') {
    typeSpeech(`“${state.questNote || 'The green-torch trail runs north past the pines. May the lantern keep your blade true.'}”`);
    renderChoices([
      { id: 'sanct', label: 'Return to the Sanctuary Arch', meta: 'Indoor', action: returnToSanctuary },
      { id: 'pack',  label: 'Inspect Hero & Pack', meta: 'I', action: () => openPause('hero') },
      { id: 'leave', label: 'Step back into the rain.', muted: true, action: closeConversation },
    ]);
    return;
  }

  typeSpeech('A rain-soaked blacksmith stumbles down the tavern steps: “Raiders carrying jagged green torches took my daughter Mira toward the Blackwood Barrow! Will you help?”');
  const h = hero.getComputed();
  const makeCheck = (stat, label, okMsg, failMsg) => () => {
    const d20 = Math.floor(Math.random() * 20) + 1;
    const m = window.DQ_MOD(h.stats[stat]);
    const total = d20 + m;
    const ok = d20 === 20 || (d20 !== 1 && total >= 12);
    showRollCrest(d20, m, `${stat} Check · ${ok ? 'Success' : 'Remembered'}`);
    Audio.dieRoll(ok);
    state.questStage = 'ready-barrow';
    if (ok) {
      if (!hero.data.pack.find(p => p.id === 'silver-edge')) {
        hero.data.pack.push({ id: 'silver-edge', name: 'Blacksmith’s Silvered Edge', qty: 1, desc: 'Whetstone blessing granting +1 Hit on your primary blade.' });
        hero.save();
      }
      state.questNote = okMsg;
      hero.setQuest(state.questStage, state.questNote);
      typeSpeech(okMsg + ' (+Silvered Edge added to Pack!)');
    } else {
      if (!hero.data.pack.find(p => p.id === 'green-shard')) {
        hero.data.pack.push({ id: 'green-shard', name: 'Goblin Green-Torch Shard', qty: 1, desc: 'A smoky splinter dropped in the mud—proof of the Barrow raiders.' });
        hero.save();
      }
      state.questNote = failMsg;
      hero.setQuest(state.questStage, state.questNote);
      typeSpeech(failMsg + ' (Kept Green-Torch Shard in Pack.)');
    }
    renderChoices([
      { id: 'pack',  label: 'Inspect Discovery in Hero & Pack', meta: 'I', action: () => openPause('hero') },
      { id: 'quest', label: 'Review The Lantern Barrow Log', meta: 'Quest', action: () => openPause('quest') },
      { id: 'sanct', label: 'Return to Sanctuary Arch', action: returnToSanctuary },
      { id: 'leave', label: 'Step back into the rain.', muted: true, action: closeConversation },
    ]);
  };

  renderChoices([
    { id: 'track', label: 'Inspect the mud tracks by the lantern.', meta: `WIS ${window.DQ_FMT_MOD(window.DQ_MOD(h.stats.WIS))} · DC 12`,
      action: makeCheck('WIS', 'Track', 'Your eyes catch small three-toed prints curving north toward the green glow. The blacksmith presses a Silvered Edge into your palm.', 'Rain blurs the prints—yet a smoky green torch shard glints beside the steps. The trail climbs north.') },
    { id: 'rally', label: 'Rally the tavern doorway to stand watch.', meta: `CHA ${window.DQ_FMT_MOD(window.DQ_MOD(h.stats.CHA))} · DC 12`,
      action: makeCheck('CHA', 'Rally', 'Two farmers raise iron forks behind the door! Grateful, the blacksmith hones your steel with a Silvered Edge.', 'The crowd hesitates in the thunder, yet a boy hands you a dropped green-torch shard pointing toward the ridge.') },
    { id: 'vow',   label: 'Draw steel & swear Mira will return.', meta: `STR ${window.DQ_FMT_MOD(window.DQ_MOD(h.stats.STR))} · DC 12`,
      action: makeCheck('STR', 'Vow', 'Your blade gleams amber in the storm! The blacksmith weeps and gifts a Silvered Edge for the road ahead.', 'Thunder swallows your vow—you scoop a cracked green-torch shard from the cobbles and turn toward the ridge.') },
    { id: 'leave', label: 'Step back into the storm.', muted: true, action: closeConversation },
  ]);
}

function spawnCallout(text, cls = '') {
  const layer = $('callout-layer');
  const el = document.createElement('div');
  el.className = 'dmg-pop' + (cls ? ' ' + cls : '');
  el.textContent = text;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

function showBanner(eyebrow, title, sub, durationMs = 1800) {
  $('cb-eyebrow').textContent = eyebrow;
  $('cb-title').textContent = title;
  $('cb-sub').textContent = sub || '';
  const b = $('combat-banner');
  b.classList.add('is-open');
  if (xrSession && vrRibbon) vrRibbon.showBanner(eyebrow, title, sub, durationMs);
  if (durationMs > 0) setTimeout(() => b.classList.remove('is-open'), durationMs);
}

// ---------- Act II: Trial of Steel Combat Flow ----------
function startTrial() {
  if (!hero.data.forged) {
    showDialogueView('ritual-class');
    return;
  }
  closeConversation();
  hideWeaponShowcase();
  if (astrolabeGroup) astrolabeGroup.visible = false;
  if (altarGroup) altarGroup.visible = false;
  if (heroD20) heroD20.visible = false;
  diceOrbit.forEach(d => { d.mesh.visible = false; });

  trial.reset();
  trial.active = true;
  document.body.classList.add('is-combat');
  combatBusy = false;
  $('interact-cue').classList.remove('is-visible');
  if (xrSession && playerRig) {
    state.pos.set(0, 1.65, -15.4);
    state.yaw = 0;
    playerRig.position.set(0, 0, -15.4);
    playerRig.rotation.y = 0;
  }
  sentinel.spawn();
  sentinel.setTelegraph(trial.intent.kind === 'heavy');
  syncViewModel();
  if (viewModelGroup) viewModelGroup.visible = !xrSession;

  if (!xrSession) $('combat-hud').classList.add('is-open');
  $('combat-subbar').hidden = true;
  updateCombatHUD();

  const init = trial.rollInitiative();
  showRollCrest(init.d20, init.mod, `Initiative · ${init.heroFirst ? 'You Go First' : 'Sentinel First'}`);
  showBanner('Act II · Trial of Steel', 'Barrow Sentinel', init.heroFirst ? `Initiative ${init.total} vs ${init.enemyInit} — Your Strike` : `Initiative ${init.total} vs ${init.enemyInit} — Brace!`, 1800);
  $('combat-log').textContent = trial.intent.label;
  if (xrSession) syncVRCombat(`Initiative ${init.total} vs ${init.enemyInit} — ${init.heroFirst ? 'Your strike!' : 'Brace!'}`);
  Audio.steelClang(true);

  if (!init.heroFirst) {
    combatBusy = true;
    setTimeout(runEnemyTurn, 1950);
  }
}

function updateCombatHUD() {
  const h = hero.getComputed();
  $('c-hero-name').textContent = h.name;
  $('c-hero-ac').textContent = `AC ${h.ac + (trial.guarding ? 2 : 0) + (trial.arcaneWard ? 5 : 0)}`;
  $('c-hero-hp').textContent = `${trial.heroHp} / ${trial.heroMax}`;
  const hpPct = Math.max(0, (trial.heroHp / trial.heroMax) * 100);
  $('c-hero-fill').style.width = `${hpPct}%`;
  $('c-hero-chip').style.width = `${hpPct}%`;
  $('c-hero-status').textContent = trial.arcaneWard ? 'Arcane Ward (+5)' : (trial.guarding ? 'Guarding (+2)' : (trial.advantageNext ? 'Advantage Ready' : 'Ready'));

  $('c-foe-hp').textContent = `${trial.enemyHp} / ${trial.enemyMax}`;
  const foePct = Math.max(0, (trial.enemyHp / trial.enemyMax) * 100);
  $('c-foe-fill').style.width = `${foePct}%`;
  $('c-foe-chip').style.width = `${foePct}%`;
  $('c-foe-intent').textContent = trial.over ? (trial.victory ? 'Shattered' : 'Victorious') : (trial.intent.kind === 'heavy' ? '⚠ Heavy Cleave' : (trial.intent.kind === 'guard' ? 'Iron Guard' : 'Swift Slash'));

  const g = GLYPH_MAPS[state.padFamily] || GLYPH_MAPS.xbox;
  const artLabel = h.classId === 'fighter' ? 'Second Wind' : (h.classId === 'rogue' ? 'Shadow Feint' : 'Arcane Lance');
  const artSub = trial.classArtUsed ? 'Spent' : (h.classId === 'fighter' ? 'Heal 1d10+2' : (h.classId === 'rogue' ? 'Adv + Sneak' : 'Ward + 2d4+2'));
  const potions = (h.pack || []).filter(p => p.id === 'draught' || p.id === 'sunstone').reduce((a, b) => a + b.qty, 0);

  const actions = $('combat-actions');
  actions.innerHTML = '';
  const defs = [
    { id: 'strike', key: g.a, name: 'Strike', sub: `${h.main.name.split(' ').pop()} · ${h.main.die}`, disabled: combatBusy || trial.turn !== 'hero' || trial.over },
    { id: 'art',    key: g.x, name: artLabel, sub: artSub, disabled: combatBusy || trial.turn !== 'hero' || trial.classArtUsed || trial.over },
    { id: 'guard',  key: g.y, name: 'Guard', sub: '+2 AC · Disadv', disabled: combatBusy || trial.turn !== 'hero' || trial.over },
    { id: 'pack',   key: g.b, name: 'Pack & Swap', sub: `${potions} Tonic · Gear`, disabled: combatBusy || trial.turn !== 'hero' || trial.over },
  ];
  defs.forEach((d, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'c-btn' + (idx === combatIdx ? ' is-selected' : '');
    btn.dataset.cAction = d.id;
    btn.disabled = d.disabled;
    btn.innerHTML = `<span class="keycap">${d.key}</span><span>${d.name}<span class="c-btn-meta">${d.sub}</span></span>`;
    btn.onclick = () => runCombatAction(d.id);
    actions.appendChild(btn);
  });
  if (xrSession) syncVRCombat();
}

function playWeaponVFX(weaponId) {
  const hitPos = new THREE.Vector3(0, 1.72, -19.9);
  if (weaponId === 'staff') {
    Audio.fireWhoosh();
    combatFX.projectile(0xffa030, new THREE.Vector3(0.45, 1.5, -16.2), hitPos, false);
    combatFX.sparks(0xffb848, hitPos, 20);
  } else if (weaponId === 'shortbow') {
    Audio.bowTwang();
    combatFX.projectile(0xf0e6ce, new THREE.Vector3(0.45, 1.5, -16.2), hitPos, true);
    combatFX.sparks(0xffe0a2, hitPos, 12);
  } else if (weaponId === 'warhammer') {
    Audio.steelClang(true);
    combatFX.shockwave(0xffc262, new THREE.Vector3(0, 0.36, -20.1));
    combatFX.sparks(0xffc864, hitPos, 24);
  } else {
    Audio.steelClang(false);
    combatFX.slashArc(weaponId === 'spellblade' ? 0x8cd4ff : 0xffe29c, hitPos);
    combatFX.sparks(weaponId === 'spellblade' ? 0x9ed8ff : 0xffd27a, hitPos, 16);
  }
}

function runCombatAction(id) {
  if (!trial.active || combatBusy || trial.turn !== 'hero' || trial.over) return;
  const sub = $('combat-subbar');

  if (id === 'pack') {
    sub.hidden = !sub.hidden;
    if (!sub.hidden) {
      const h = hero.getComputed();
      const potions = (h.pack || []).filter(p => (p.id === 'draught' || p.id === 'sunstone') && p.qty > 0);
      sub.innerHTML = '';
      if (potions.length) {
        const pb = document.createElement('button');
        pb.type = 'button'; pb.className = 'g-btn';
        pb.textContent = `Drink ${potions[0].name} (×${potions[0].qty})`;
        pb.onclick = () => {
          sub.hidden = true;
          const used = trial.useDraught();
          if (used) {
            Audio.drinkChime();
            spawnCallout(`+${used.heal} HP`, 'is-heal');
            $('combat-log').textContent = `You drank ${used.name} (+${used.heal} HP).`;
            combatBusy = true;
            updateCombatHUD();
            setTimeout(runEnemyTurn, 950);
          }
        };
        sub.appendChild(pb);
      }
      h.cls.weaponChoices.forEach(wid => {
        if (wid === h.weaponId) return;
        const wb = document.createElement('button');
        wb.type = 'button'; wb.className = 'g-btn';
        wb.textContent = `Swap → ${window.DQ_WEAPONS[wid].name}`;
        wb.onclick = () => {
          hero.setWeapon(wid);
          syncViewModel();
          Audio.steelClang(false);
          $('combat-log').textContent = `Equipped ${window.DQ_WEAPONS[wid].name}!`;
          sub.hidden = true;
          updateCombatHUD();
        };
        sub.appendChild(wb);
      });
    }
    return;
  }

  sub.hidden = true;

  if (id === 'strike') {
    combatBusy = true;
    vmLunge = 1;
    const res = trial.heroStrike();
    showRollCrest(res.chosen, res.mod, res.isCrit ? 'Critical!' : (res.isHit ? 'Hit!' : 'Missed'));
    playWeaponVFX(res.weaponId);

    setTimeout(() => {
      if (res.isHit) {
        hitStop = 0.06; camShake = res.isCrit ? 0.24 : 0.12;
        sentinel.triggerHit();
        spawnCallout(res.isCrit ? `CRIT -${res.dmg}!` : `-${res.dmg}`, res.isCrit ? 'is-crit' : '');
        $('combat-log').textContent = `${res.isCrit ? 'CRITICAL HIT! ' : ''}Hit for ${res.dmg} damage! (${res.chosen}${window.DQ_FMT_MOD(res.mod)} = ${res.total} vs AC ${trial.enemyAc})`;
      } else {
        spawnCallout('MISS', 'is-miss');
        $('combat-log').textContent = `Your strike glances wide (${res.chosen}${window.DQ_FMT_MOD(res.mod)} = ${res.total}).`;
      }
      updateCombatHUD();
      if (trial.over && trial.victory) handleTrialVictory();
      else setTimeout(runEnemyTurn, 900);
    }, 140);
    return;
  }

  if (id === 'art') {
    const res = trial.heroClassArt();
    if (res.kind === 'heal') {
      Audio.drinkChime();
      spawnCallout(`+${res.amount} HP`, 'is-heal');
      $('combat-log').textContent = res.text;
      combatBusy = true;
      updateCombatHUD();
      setTimeout(runEnemyTurn, 950);
    } else if (res.kind === 'feint') {
      Audio.bowTwang();
      spawnCallout('ADVANTAGE', 'is-heal');
      $('combat-log').textContent = res.text;
      updateCombatHUD(); // rogue keeps turn!
    } else {
      combatBusy = true;
      Audio.fireWhoosh();
      combatFX.projectile(0x82ccff, new THREE.Vector3(0.45, 1.5, -16.2), new THREE.Vector3(0, 1.72, -19.9), false);
      combatFX.sparks(0x9ee0ff, new THREE.Vector3(0, 1.72, -19.9), 22);
      hitStop = 0.06; camShake = 0.14;
      sentinel.triggerHit();
      spawnCallout(`-${res.dmg}`, 'is-crit');
      $('combat-log').textContent = res.text;
      updateCombatHUD();
      if (trial.over && trial.victory) handleTrialVictory();
      else setTimeout(runEnemyTurn, 950);
    }
    return;
  }

  if (id === 'guard') {
    Audio.shieldBlock();
    vmGuard = 1;
    const res = trial.heroGuard();
    $('combat-log').textContent = res.text;
    combatBusy = true;
    updateCombatHUD();
    setTimeout(runEnemyTurn, 850);
  }
}

function runEnemyTurn() {
  if (!trial.active || trial.over) { combatBusy = false; return; }
  const res = trial.enemyTurn();
  if (!res) { combatBusy = false; return; }

  if (res.kind === 'guard') {
    sentinel.triggerGuard();
    Audio.shieldBlock();
    $('combat-log').textContent = res.text;
    combatBusy = false;
    updateCombatHUD();
    return;
  }

  sentinel.triggerAttack();
  setTimeout(() => {
    if (res.isHit) {
      Audio.steelClang(res.kind === 'heavy');
      camShake = res.kind === 'heavy' ? 0.28 : 0.16;
      spawnCallout(`-${res.dmg}`, 'is-hero');
      $('combat-log').textContent = `Barrow Sentinel strikes for ${res.dmg}! (${res.chosen} → ${res.total} vs AC ${res.targetAc})`;
    } else {
      Audio.shieldBlock();
      spawnCallout(res.blocked ? 'BLOCKED' : 'PARRIED', 'is-miss');
      $('combat-log').textContent = res.blocked ? 'Your guard turns the blade aside!' : 'The Sentinel’s cleaver whistles past your shoulder!';
    }
    sentinel.setTelegraph(trial.intent.kind === 'heavy');
    updateCombatHUD();

    if (trial.over && !trial.victory) {
      showBanner('Fallen in Steel', 'Try Again', 'The lantern catches you before darkness claims you.', 0);
      setTimeout(() => {
        $('combat-banner').classList.remove('is-open');
        exitTrial(false);
      }, 2400);
    } else {
      combatBusy = false;
      updateCombatHUD();
    }
  }, 260);
}

function handleTrialVictory() {
  combatBusy = false;
  Audio.sentinelShatter();
  sentinel.triggerDefeat();
  trial.grantVictoryLoot();
  gateUnlocked = true;
  if (gateDoor) {
    gateDoor.visible = true;
    const seal = gateDoor.getObjectByName('seal');
    if (seal) seal.material.emissiveIntensity = 1.6;
  }
  showBanner('Trial Cleared', 'Sentinel Shattered', '+15 Gold · Silvered Barrow Key · Sunstone Tonic', 0);
  $('combat-log').textContent = 'The Iron Threshold Gate awakens behind the sanctuary dais.';
  setTimeout(() => {
    $('combat-banner').classList.remove('is-open');
    exitTrial(true);
  }, 3200);
}

function exitTrial(won, silent = false) {
  trial.active = false;
  document.body.classList.remove('is-combat');
  combatBusy = false;
  $('combat-hud').classList.remove('is-open');
  $('combat-subbar').hidden = true;
  if (viewModelGroup) viewModelGroup.visible = false;
  if (shieldViewGroup) shieldViewGroup.visible = false;
  syncVRHands();
  sentinel.hide();
  if (altarGroup) altarGroup.visible = true;
  if (astrolabeGroup) astrolabeGroup.visible = true;
  if (heroD20) heroD20.visible = true;
  diceOrbit.forEach(d => { d.mesh.visible = true; });
  if (vrPanel) {
    vrPanel.setStatusLine('');
    vrPanel.setRollBanner('');
    vrPanel.group.visible = false;
  }
  updatePauseStatus();
  if (silent) return;
  openConversation();
  if (won) {
    state.questStage = 'trial-cleared';
    hero.setQuest('trial-cleared', 'Trial of Steel cleared — Iron Threshold Gate unlocked.', true);
    typeSpeech('The Barrow Wraith-Knight lies in quiet shards. You carry the Silvered Barrow Key, fifteen gold, and a Sunstone Tonic. Behind the dais, the Iron Threshold Gate hums—ready to swing open onto storm-lashed Blackwood Ridge.');
    renderChoices([
      { id: 'enter-ext', label: 'Unlock the Iron Threshold Gate', meta: 'Blackwood Ridge', action: openGateAndEnterBlackwood },
      { id: 'pack', label: 'Inspect Loot in Hero & Pack', meta: 'I / Key', action: () => openPause('hero') },
      { id: 'rematch', label: 'Spar Again (Trial of Steel)', meta: '3D Duel', action: startTrial },
      { id: 'leave', label: 'Step back toward the Gate.', muted: true, action: closeConversation },
    ]);
  }
}

function onResize() {
  if (!renderer || !camera) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// ---------- Diegetic d20 Roll Crest ----------
function showRollCrest(val, mod = 0, label = 'Fate Cast') {
  const crest = $('roll-crest');
  const total = val + mod;
  $('roll-crest-num').textContent = String(val);
  crest.classList.remove('is-crit', 'is-miss', 'is-good');
  let tag = label;
  if (val === 20) { crest.classList.add('is-crit'); tag = 'Natural 20 · Critical!'; }
  else if (val === 1) { crest.classList.add('is-miss'); tag = 'Natural 1 · Stumble'; }
  else if (total >= 13) { crest.classList.add('is-good'); tag = `Strong Roll · ${total}`; }
  $('roll-crest-tag').textContent = tag;
  $('roll-crest-sub').textContent = mod ? `d20 (${val}) ${window.DQ_FMT_MOD(mod)} = ${total}` : `Rolled d20 → ${val}`;
  if (vrPanel) {
    vrPanel.setRollBanner(`d20: ${val}${mod ? ` ${window.DQ_FMT_MOD(mod)} = ${total}` : ''}`);
    clearTimeout(showRollCrest._vrTimer);
    showRollCrest._vrTimer = setTimeout(() => vrPanel?.setRollBanner(''), 4200);
  }
  crest.classList.add('is-open');
  clearTimeout(state.crestTimer);
  state.crestTimer = setTimeout(() => crest.classList.remove('is-open'), 3600);
}

// ---------- WebXR Setup ----------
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
    ctrl.addEventListener('connected', (e) => {
      ctrl.userData.handedness = e.data?.handedness || (i === 0 ? 'left' : 'right');
      syncVRHands();
    });
    ctrl.visible = false;
    playerRig.add(ctrl);
    vrControllers.push(ctrl);
  }
}

async function checkWebXRSupport() {
  if (navigator.xr?.isSessionSupported) {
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
      if (vrRibbon) { vrRibbon.clear(); vrRibbon.group.visible = false; }
      syncVRHands();
      camera.position.set(0, 1.65, 0);
    });
    renderer.xr.setReferenceSpaceType('local-floor');
    await renderer.xr.setSession(session);
    vrControllers.forEach(c => { c.visible = true; });
    if (vrRibbon) vrRibbon.group.visible = true;
    syncVRHands();
    if (!state.awake) wakeUp();
    if (state.talking && vrPanel) { placeVRPanel('dialogue'); vrPanel.group.visible = true; }
    else if (trial?.active && vrPanel) { syncVRCombat(); }
    closePause();
  } catch (err) {
    console.warn('VR session failed:', err);
  }
}

function handleVRSelect(ctrl) {
  if (!xrSession) return;
  Audio.unlock();
  if (vrPanel?.group.visible && (state.talking || trial?.active)) {
    vrTempMat.identity().extractRotation(ctrl.matrixWorld);
    vrRaycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
    vrRaycaster.ray.direction.set(0, 0, -1).applyMatrix4(vrTempMat);
    const hits = vrRaycaster.intersectObject(vrPanel.mesh, false);
    if (hits.length) {
      const zone = vrPanel.hitTestUV(hits[0].uv);
      if (zone && !zone.disabled) {
        Audio.uiConfirm();
        pulseVR(0.32, 42);
        if (zone.action) zone.action();
        else if (zone.key === 'close') closeConversation();
        else askDM(zone.label, zone.key);
      }
    }
    return;
  }
  if (state.realm === 'blackwood') {
    if (getBlackwoodTarget()) interactBlackwood();
  } else if (Math.abs(state.pos.z - VOICE_POS.z) <= INTERACT_DIST + 2.4) openConversation();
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
  if (vrPanel?.group.visible && (state.talking || trial?.active)) {
    let foundHover = null;
    let hoverZone = null;
    for (const ctrl of vrControllers) {
      vrTempMat.identity().extractRotation(ctrl.matrixWorld);
      vrRaycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
      vrRaycaster.ray.direction.set(0, 0, -1).applyMatrix4(vrTempMat);
      const hits = vrRaycaster.intersectObject(vrPanel.mesh, false);
      const ray = ctrl.getObjectByName('laser');
      if (hits.length) {
        const zone = vrPanel.hitTestUV(hits[0].uv);
        if (zone) { foundHover = zone.key; hoverZone = zone; }
        if (ray) ray.scale.z = Math.min(1, hits[0].distance / 4.5);
      } else if (ray) ray.scale.z = 1;
    }
    if (foundHover !== vrLastHovered) {
      vrLastHovered = foundHover; vrPanel.setHovered(foundHover);
      if (foundHover) {
        Audio.uiTick(); pulseVR(0.18, 28);
        if (hoverZone?.onHover) hoverZone.onHover();
      }
    }
  }
  for (const src of xrSession.inputSources) {
    const gp = src.gamepad; if (!gp) continue;
    const key = src.handedness || 'u';
    const prev = vrPrevButtons.get(key) || [];
    const pressed = (i) => !!(gp.buttons[i]?.pressed) && !prev[i];
    if (src.handedness === 'right') {
      if (pressed(4) && !state.talking) {
        if (state.realm === 'blackwood') {
          if (getBlackwoodTarget()) interactBlackwood();
        } else if (Math.abs(state.pos.z - VOICE_POS.z) <= INTERACT_DIST + 2.4) openConversation();
      }
      if (pressed(5) && state.talking) closeConversation();
      const rx = gp.axes[2] || 0;
      if (Math.abs(rx) > 0.62 && vrSnapCooldown <= 0) {
        state.yaw += (rx > 0 ? -1 : 1) * (Math.PI / 6); vrSnapCooldown = 0.28; Audio.uiTick();
      }
    } else if (src.handedness === 'left') {
      if (pressed(4)) triggerTableRoll(null, true);
      if (!state.talking) {
        const lx = Math.abs(gp.axes[2] || 0) > 0.16 ? gp.axes[2] : 0;
        const ly = Math.abs(gp.axes[3] || 0) > 0.16 ? gp.axes[3] : 0;
        if (lx || ly) {
          camera.getWorldDirection(vrFwdVec); vrFwdVec.y = 0; vrFwdVec.normalize();
          vrRightVec.crossVectors(vrFwdVec, camera.up).normalize();
          vrMoveVec.set(0, 0, 0).addScaledVector(vrFwdVec, -ly).addScaledVector(vrRightVec, lx);
          const nx = state.pos.x + vrMoveVec.x * 2.6 * dt;
          const nz = state.pos.z + vrMoveVec.z * 2.6 * dt;
          if (state.realm === 'blackwood' && exteriorWorld) {
            const cl = exteriorWorld.clampWalk(nx, nz);
            state.pos.x = cl.x; state.pos.z = cl.z;
          } else {
            state.pos.x = Math.max(-2.15, Math.min(2.15, nx));
            state.pos.z = Math.max(TALK_STOP_Z - 0.1, Math.min(3.2, nz));
          }
          state.stepAccum += Math.hypot(vrMoveVec.x, vrMoveVec.z) * 2.6 * dt;
          if (state.stepAccum >= 1.85) { state.stepAccum = 0; Audio.step(); }
        }
      }
    }
    vrPrevButtons.set(key, gp.buttons.map(b => !!b.pressed));
  }
  playerRig.position.set(state.pos.x, 0, state.pos.z);
  playerRig.rotation.y = state.yaw;
  if (vrRibbon) {
    if (state.talking || trial?.active || state.gateOpening > 0) vrRibbon.setCue('');
    else if (state.realm === 'blackwood') {
      const tgt = getBlackwoodTarget();
      vrRibbon.setCue(tgt ? `[Trigger] ${tgt.label}` : '');
    } else {
      const dist = Math.abs(state.pos.z - VOICE_POS.z);
      vrRibbon.setCue(dist <= INTERACT_DIST + 2.4 ? '[Trigger] Commune with The Voice' : '');
    }
  }
}

// ---------- Compact RPG Dialogue Choices & Awakening Ritual ----------
function renderChoices(list) {
  const ol = $('prompt-grid');
  ol.innerHTML = '';
  list.forEach((c, idx) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'choice-item' + (c.muted ? ' choice-item--leave' : '');
    b.dataset.choiceId = c.id;
    const meta = c.meta ? `<span class="choice-meta">${c.meta}</span>` : '';
    b.innerHTML = `<span class="choice-diamond">◆</span><span class="choice-num">${idx + 1}.</span><span>${c.label}</span>${meta}`;
    b.addEventListener('click', () => c.action());
    b.addEventListener('pointerenter', () => {
      selectChoiceIndex(idx, true);
      if (c.onHover) c.onHover();
    });
    li.appendChild(b);
    ol.appendChild(li);
  });
  selectChoiceIndex(0, true);
  if (list[0]?.onHover) list[0].onHover();
  if (vrPanel) {
    vrPanel.setStatusLine('');
    vrPanel.setChoices(list);
  }
}

function showDialogueView(view) {
  state.dialogueView = view;
  $('ask-form').hidden = true;
  const h = hero.getComputed();

  if (view === 'root') {
    if (h.forged) {
      showWeaponAboveAltar(h.weaponId, !!h.offHandId);
      typeSpeech(`Welcome back, ${h.name}. Your ${h.main.name} remembers the lantern light—shall we revisit the ritual, consult the Tome, or test fate?`);
    } else {
      hideWeaponShowcase();
      typeSpeech('Step closer to the lantern, traveler. Before the storm claims the ridge, forge your hero—or ask what you wish of the Barrow.');
    }
    renderChoices([
      ...(h.forged ? [{
        id: 'trial',
        label: trial?.cleared ? 'Re-enter the Trial of Steel' : 'Begin the Trial of Steel',
        meta: '3D Duel',
        action: startTrial,
      }] : []),
      {
        id: 'ritual',
        label: h.forged ? 'Reforge hero & inspect weapons' : 'Begin the Awakening Ritual',
        meta: h.forged ? `${h.cls.name} · ${h.main.die}` : 'Class · Weapon · Trait',
        action: () => showDialogueView('ritual-class'),
      },
      {
        id: 'lore',
        label: 'Ask of the Lore & Rules',
        meta: 'd20 · Quest · AI Voice',
        action: () => showDialogueView('lore'),
      },
      {
        id: 'roll',
        label: 'Cast the twenty-sided die.',
        meta: 'Quick Roll',
        action: () => askDM('Cast the twenty-sided die.', 'roll'),
      },
      {
        id: 'leave',
        label: 'Step back.',
        muted: true,
        action: closeConversation,
      },
    ]);
    return;
  }

  if (view === 'lore') {
    typeSpeech('What knowledge would you draw from the Tome?');
    renderChoices([
      { id: 'd20',    label: 'How does the d20 rule work?', action: () => askDM('How does the d20 rule work?', 'd20') },
      { id: 'quest',  label: 'Tell me about The Lantern Barrow.', action: () => askDM('Tell me about our starter quest.', 'quest') },
      { id: 'combat', label: 'How does combat work?', action: () => askDM('How does combat work?', 'combat') },
      { id: 'free',   label: 'Whisper something else…', action: () => { $('ask-form').hidden = false; $('ask-input').focus(); } },
      { id: 'back',   label: 'Return.', muted: true, action: () => showDialogueView('root') },
    ]);
    return;
  }

  if (view === 'ritual-class') {
    typeSpeech('Choose the discipline your hands remember first. Watch the altar.');
    const choices = Object.values(window.DQ_CLASSES).map(cls => ({
      id: cls.id,
      label: `${cls.name} — ${cls.epithet}`,
      meta: `${cls.baseHp} HP · ${cls.armor}`,
      onHover: () => showWeaponAboveAltar(cls.defaultWeapon, !!cls.defaultOff),
      action: () => {
        hero.setClass(cls.id);
        state.voiceEnergy = 1.4;
        Audio.uiConfirm();
        showWeaponAboveAltar(cls.defaultWeapon, !!cls.defaultOff);
        showDialogueView('ritual-weapon');
      },
    }));
    choices.push({ id: 'back', label: 'Back.', muted: true, action: () => showDialogueView('root') });
    renderChoices(choices);
    return;
  }

  if (view === 'ritual-weapon') {
    const cls = hero.getComputed().cls;
    typeSpeech(`Two armaments answer the ${cls.name}’s call. Which will you carry into Blackwood?`);
    const choices = cls.weaponChoices.map(wid => {
      const w = window.DQ_WEAPONS[wid];
      const shield = cls.id === 'fighter' && wid === 'broadsword';
      return {
        id: wid,
        label: shield ? `${w.name} + Heater Shield` : w.name,
        meta: `${w.die} · ${w.stat}`,
        onHover: () => showWeaponAboveAltar(wid, shield),
        action: () => {
          hero.setWeapon(wid);
          state.voiceEnergy = 1.45;
          Audio.uiConfirm();
          showDialogueView('ritual-trait');
        },
      };
    });
    choices.push({ id: 'back', label: 'Choose another class.', muted: true, action: () => showDialogueView('ritual-class') });
    renderChoices(choices);
    return;
  }

  if (view === 'ritual-trait') {
    const c = hero.getComputed();
    showWeaponAboveAltar(c.weaponId, !!c.offHandId);
    typeSpeech('And what quiet mark did the storm leave upon your spirit?');
    const choices = Object.values(window.DQ_TRAITS).map(tr => ({
      id: tr.id,
      label: tr.name,
      meta: tr.desc.split('·')[0].trim(),
      action: () => {
        hero.setTrait(tr.id);
        state.voiceEnergy = 1.5;
        Audio.uiConfirm();
        showDialogueView('ritual-name');
      },
    }));
    choices.push({ id: 'back', label: 'Change weapon.', muted: true, action: () => showDialogueView('ritual-weapon') });
    renderChoices(choices);
    return;
  }

  if (view === 'ritual-name') {
    const c = hero.getComputed();
    showWeaponAboveAltar(c.weaponId, !!c.offHandId);
    typeSpeech('Speak the name you answer to—and seal the oath before the astrolabe.');
    const names = window.DQ_NAMES[c.classId] || ['Traveler'];
    const choices = names.map(nm => ({
      id: `name-${nm}`,
      label: `${nm} the ${c.trait.name} ${c.cls.name}`,
      meta: 'Seal Oath',
      action: () => finishRitual(nm),
    }));
    choices.push({ id: 'custom-name', label: 'Speak your own name…', meta: 'Custom', action: () => {
      $('ask-form').dataset.mode = 'name';
      $('ask-input').placeholder = 'Type your hero’s name…';
      $('ask-form').hidden = false;
      $('ask-input').focus();
    }});
    choices.push({ id: 'back', label: 'Change trait.', muted: true, action: () => showDialogueView('ritual-trait') });
    renderChoices(choices);
  }
}

function finishRitual(chosenName) {
  $('ask-form').dataset.mode = '';
  $('ask-input').placeholder = 'Whisper your own question…';
  hero.sealOath(chosenName);
  const c = hero.getComputed();
  state.voiceEnergy = 2.4;
  state.dieSpinBoost = 7.0;
  Audio.dieRoll(true);
  updatePauseStatus();
  typeSpeech(`So it is written: ${c.name}, ${c.cls.epithet}. Your ${c.main.name} and pack are bound in your Grimoire [I]. Step into the Trial of Steel whenever you are ready.`);
  renderChoices([
    { id: 'trial', label: 'Begin the Trial of Steel', meta: '3D Duel', action: startTrial },
    { id: 'pack', label: 'Open Hero & Pack', meta: 'I / Menu', action: () => openPause('hero') },
    { id: 'roll', label: 'Cast the twenty-sided die.', action: () => askDM('Cast the twenty-sided die.', 'roll') },
    { id: 'leave', label: 'Step back.', muted: true, action: closeConversation },
  ]);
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

function typeSpeech(text) {
  clearInterval(state.typingTimer);
  const el = $('dm-speech');
  el.classList.remove('is-thinking');
  state.typingFull = `“${text}”`;
  el.textContent = '';
  if (vrPanel) {
    const spk = document.querySelector('.speaker-name')?.textContent || 'The Voice of the Lantern';
    vrPanel.setSpeaker(spk);
    vrPanel.setSpeech(text);
  }
  let i = 0;
  state.typingTimer = setInterval(() => {
    i += 2;
    el.textContent = state.typingFull.slice(0, i);
    if (i >= state.typingFull.length) {
      el.textContent = state.typingFull;
      clearInterval(state.typingTimer);
      state.typingTimer = null;
    }
  }, 16);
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
  Audio.chimeGreet();
  $('drawer-source-label').textContent = brain.isLiveConfigured() ? 'Gemini Live' : 'Local Tome';
  if (xrSession && vrPanel) {
    vrPanel.setStatusLine('');
    vrPanel.setSpeaker(document.querySelector('.speaker-name')?.textContent || 'The Voice of the Lantern', brain.isLiveConfigured() ? 'Gemini Live' : 'Local Tome');
    placeVRPanel('dialogue');
    vrPanel.group.visible = true;
    showDialogueView('root');
  } else {
    $('dm-drawer').classList.add('is-open');
    showDialogueView('root');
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
  $('dm-speech').textContent = ''; // prevent ghost text lingering during close fade
  if (vrPanel) vrPanel.group.visible = false;
  if (!hero.data.forged) hideWeaponShowcase();
}

async function askDM(text, promptId = '') {
  if (state.asking || !text.trim()) return;
  state.asking = true;
  state.voiceEnergy = 1.6;
  Audio.uiConfirm();

  let rolledVal = null;
  if (promptId === 'roll') {
    rolledVal = triggerTableRoll(null, true);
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

function triggerTableRoll(forcedVal = null, showCrest = true) {
  const val = forcedVal ?? (Math.floor(Math.random() * 20) + 1);
  state.dieSpinBoost = 10.5;
  state.voiceEnergy = 2.2;
  Audio.dieRoll(val >= 14);
  if (showCrest) {
    const h = hero.getComputed();
    const mod = h.forged ? window.DQ_MOD(h.stats[h.main.stat]) : 0;
    showRollCrest(val, mod, h.forged ? `${h.main.stat} Check` : 'Fate Cast');
  }
  const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
  for (const p of pads) {
    if (p?.connected && p.vibrationActuator?.playEffect) {
      p.vibrationActuator.playEffect('dual-rumble', { startDelay: 0, duration: 140, weakMagnitude: 0.35, strongMagnitude: val === 20 ? 0.65 : 0.25 }).catch(() => {});
      break;
    }
  }
  return val;
}

// ---------- Pause / Grimoire Menu ----------
function openPause(tab = 'pause') {
  if (xrSession && vrPanel && (tab === 'hero' || tab === 'quest')) {
    const h = hero.getComputed();
    const packStr = (h.pack || []).map(p => `${p.name}×${p.qty}`).join(', ') || 'Empty';
    state.talking = true;
    placeVRPanel('dialogue');
    vrPanel.group.visible = true;
    vrPanel.setStatusLine('');
    vrPanel.setSpeaker(tab === 'hero' ? `${h.name} · ${h.cls.name}` : 'The Lantern Barrow', tab === 'hero' ? 'Hero & Pack' : 'Quest Log');
    vrPanel.setSpeech(tab === 'hero'
      ? `${h.trait.name} ${h.cls.epithet} · ${h.hp} HP · AC ${h.ac} · +${h.atkMod} Hit${h.silverEdge ? ' (Silvered)' : ''} · ${h.gold} Gold. Pack: ${packStr}`
      : `Stage: ${state.questStage}. ${state.questNote || 'Step through the Iron Threshold Gate to reach The Weary Traveler and Blackwood Barrow.'}`);
    vrPanel.setChoices([
      { id: 'back-root', label: 'Back to Conversation', action: () => showDialogueView('root') },
      ...(state.questStage === 'trial-cleared' || gateUnlocked ? [{ id: 'gate', label: 'Unlock the Iron Threshold Gate', meta: 'Blackwood Ridge', action: openGateAndEnterBlackwood }] : []),
      { id: 'close', label: 'Close Chronicle.', muted: true, action: closeConversation },
    ]);
    return;
  }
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
    const active = btn.dataset.gTab === state.gTab;
    btn.classList.remove('is-active');
    if (active) btn.classList.add('is-active');
    else if (document.activeElement === btn) btn.blur();
  });
  const pane = $('grimoire-pane');
  const r = brain.rules, q = brain.quest;
  const g = GLYPH_MAPS[state.padFamily] || GLYPH_MAPS.xbox;

  if (state.gTab === 'pause') {
    pane.innerHTML = `
      <h3 class="g-heading">Menu</h3>
      <button type="button" class="g-action" id="g-resume"><span>Resume</span><span>${g.b} / Esc</span></button>
      <button type="button" class="g-action" id="g-jump-dm"><span>Commune with The Voice</span><span>Sanctuary</span></button>
      <button type="button" class="g-action" id="g-enter-ext"><span>${state.realm === 'blackwood' ? 'Return to Sanctuary Hall' : 'Step Into Blackwood Ridge'}</span><span>Act III</span></button>
      <button type="button" class="g-action" id="g-hero"><span>Hero &amp; Pack</span><span>I</span></button>
      <button type="button" class="g-action" id="g-mute"><span>Audio</span><span>${Audio.muted ? 'Muted' : 'On'}</span></button>
      ${vrSupported ? `<button type="button" class="g-action" id="g-vr"><span>${xrSession ? 'Exit VR' : 'Enter VR (Quest)'}</span><span>WebXR</span></button>` : ''}
      <button type="button" class="g-action" id="g-fs"><span>Fullscreen</span><span>Toggle</span></button>
      <button type="button" class="g-action" id="g-reset"><span>Reset Journey</span><span id="g-reset-hint">New Run</span></button>
      <div class="g-grid" style="margin-top:12px;">
        <div><span class="keycap">LS / WASD</span> Walk</div>
        <div><span class="keycap">RS / Drag</span> Look / Snap-turn</div>
        <div><span class="keycap">${g.a}</span> Interact / Choose</div>
        <div><span class="keycap">${g.b}</span> Back / Close</div>
        <div><span class="keycap">${g.x}</span> Roll d20 Crest</div>
        <div><span class="keycap">I</span> Hero &amp; Pack</div>
      </div>
    `;
    $('g-resume').onclick = closePause;
    $('g-jump-dm').onclick = () => {
      closePause();
      if (state.realm === 'blackwood') returnToSanctuary();
      if (!state.awake) wakeUp();
      state.autoWalking = true;
    };
    $('g-enter-ext').onclick = () => {
      if (state.realm === 'blackwood') returnToSanctuary();
      else { if (!state.awake) wakeUp(); openGateAndEnterBlackwood(); }
    };
    $('g-hero').onclick = () => { state.gTab = 'hero'; renderGrimoire(); };
    $('g-mute').onclick = () => { Audio.toggleMute(); renderGrimoire(); };
    if (vrSupported) $('g-vr').onclick = toggleVRSession;
    $('g-fs').onclick = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    };
    let resetArmed = false;
    $('g-reset').onclick = () => {
      if (!resetArmed) {
        resetArmed = true;
        $('g-reset-hint').textContent = 'Click again to wipe';
        return;
      }
      hero.resetJourney();
      state.questStage = 'sanctuary';
      state.questNote = '';
      gateUnlocked = false;
      if (gateDoor) gateDoor.visible = false;
      hideWeaponShowcase();
      returnToSanctuary();
      closePause();
      updatePauseStatus();
      showChapterCard('New Journey', 'The Lantern Hall', 'Forge Your Hero', 2200);
    };
    return;
  }

  if (state.gTab === 'hero') {
    const h = hero.getComputed();
    if (!h.forged) {
      pane.innerHTML = `
        <h3 class="g-heading">Hero &amp; Pack</h3>
        <div class="g-entry">You have not yet stepped before the obsidian altar to forge your hero.</div>
        <div class="g-row"><button type="button" class="g-btn" id="g-start-ritual">Begin Awakening Ritual</button></div>
      `;
      $('g-start-ritual').onclick = () => {
        closePause();
        if (!state.awake) wakeUp();
        state.pos.set(0, 1.78, TALK_STOP_Z - 0.1);
        openConversation();
        showDialogueView('ritual-class');
      };
      return;
    }

    const statCells = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map(k => {
      const m = window.DQ_MOD(h.stats[k]);
      return `<div class="stat-cell"><div class="stat-cell-k">${k}</div><div class="stat-cell-v">${h.stats[k]}</div><div class="stat-cell-m">${window.DQ_FMT_MOD(m)}</div></div>`;
    }).join('');

    pane.innerHTML = `
      <h3 class="g-heading">${h.name} · ${h.cls.name}</h3>
      <p class="g-note">${h.trait.name} ${h.cls.epithet} &nbsp;·&nbsp; <strong>${h.hp} HP</strong> &nbsp;·&nbsp; <strong>AC ${h.ac}</strong> &nbsp;·&nbsp; <strong>+${h.atkMod} Hit${h.silverEdge ? ' (Silvered)' : ''}</strong> &nbsp;·&nbsp; <strong>${h.gold} Gold</strong></p>
      <div class="stat-strip">${statCells}</div>
      <div class="equip-grid">
        <div class="equip-slot"><div class="equip-k">Main Hand</div><div class="equip-v">${h.main.name}</div><div class="equip-s">${h.main.die} · ${h.main.kind}</div></div>
        <div class="equip-slot"><div class="equip-k">Off Hand</div><div class="equip-v">${h.off ? h.off.name : '—'}</div><div class="equip-s">${h.off ? h.off.kind : (h.main.twoHanded ? 'Two-Handed Grip' : 'Empty')}</div></div>
        <div class="equip-slot"><div class="equip-k">Armor</div><div class="equip-v">${h.cls.armor}</div><div class="equip-s">${h.cls.feature}</div></div>
      </div>
      <div class="g-entry"><strong>Swap Primary Weapon</strong>
        <div class="g-row">${h.cls.weaponChoices.map(wid => `<button type="button" class="g-btn" data-equip-w="${wid}">${wid === h.weaponId ? '◆ ' : ''}${window.DQ_WEAPONS[wid].name}</button>`).join('')}</div>
      </div>
      <div class="g-entry"><strong>Pack</strong><br>${h.pack.map(it => {
        const usable = it.id === 'draught' || it.id === 'sunstone';
        return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;"><span><strong>${it.name}</strong> ×${it.qty} — ${it.desc}</span>${usable ? `<button type="button" class="g-btn" data-use-item="${it.id}" style="padding:4px 10px;">Sip</button>` : ''}</div>`;
      }).join('')}</div>
    `;
    pane.querySelectorAll('[data-equip-w]').forEach(btn => {
      btn.onclick = () => {
        hero.setWeapon(btn.dataset.equipW);
        const updated = hero.getComputed();
        showWeaponAboveAltar(updated.weaponId, !!updated.offHandId);
        syncViewModel();
        Audio.uiConfirm();
        renderGrimoire();
      };
    });
    pane.querySelectorAll('[data-use-item]').forEach(btn => {
      btn.onclick = () => {
        const res = trial.useDraught();
        if (res) { Audio.drinkChime(); renderGrimoire(); }
      };
    });
    return;
  }

  if (state.gTab === 'voice') {
    pane.innerHTML = `
      <h3 class="g-heading">Live Voice · Google AI Studio</h3>
      <p class="g-note">By default, The Voice draws directly from local <code>knowledge/rules-srd.json</code> and <code>starter-quest.json</code>. Paste a free-tier Google AI Studio key to let it improvise live—stored <em>only</em> in this browser’s <code>localStorage</code>.</p>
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
      brain.setApiKey($('g-key').value); brain.setModel($('g-model').value); updatePauseStatus();
      $('g-key-status').textContent = brain.isLiveConfigured() ? `Saved (${brain.getModel()}).` : 'Cleared — Local Tome active.';
      Audio.uiConfirm();
    };
    $('g-test-key').onclick = async () => {
      brain.setApiKey($('g-key').value); brain.setModel($('g-model').value); updatePauseStatus();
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
    const stageMap = {
      'sanctuary':      'Awaken & forge your hero before The Voice.',
      'trial-cleared':  'Iron Threshold Gate unlocked — step onto Blackwood Ridge!',
      'blackwood-hook': 'Approach The Weary Traveler doorway in the storm.',
      'ready-barrow':      'Trail found! Walk west around the tavern to The Lantern Barrow.',
      'chapter1-complete': 'Chapter I Complete — standing before the Barrow Mouth threshold!',
    };
    pane.innerHTML = `
      <h3 class="g-heading">${q.questTitle}</h3>
      <div class="g-entry"><strong>Current Objective:</strong> ${stageMap[state.questStage] || stageMap.sanctuary}</div>
      <div class="g-entry"><em>${q.premise}</em></div>
      ${q.rooms.map(rm => `<div class="g-entry"><strong>Room ${rm.number} · ${rm.name}</strong><br>${rm.goal}</div>`).join('')}
      <p class="g-note">${q.inspiration}</p>
    `;
  }
}

// ---------- Events ----------
function wakeUp() {
  if (state.awake) return;
  state.awake = true;
  state.dollyTimer = 1.6;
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
$('interact-cue').addEventListener('click', () => {
  if (state.realm === 'blackwood') interactBlackwood();
  else openConversation();
});

document.querySelectorAll('[data-g-tab]').forEach(btn => {
  btn.addEventListener('click', () => { state.gTab = btn.dataset.gTab; renderGrimoire(); Audio.uiTick(); });
});

$('ask-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = $('ask-input'); const val = inp.value.trim();
  if (!val) return;
  inp.value = '';
  const isName = $('ask-form').dataset.mode === 'name';
  $('ask-form').hidden = true;
  if (isName) finishRitual(val);
  else askDM(val, '');
});

function bindTouchHold(id, key) {
  const btn = $(id); if (!btn) return;
  const set = (on) => { touchHold[key] = on; btn.classList.toggle('is-held', on); if (on) Audio.unlock(); };
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => btn.addEventListener(ev, () => set(false)));
}
bindTouchHold('touch-fwd', 'fwd');
bindTouchHold('touch-left', 'left');
bindTouchHold('touch-right', 'right');

const canvas = $('scene-canvas');
canvas.addEventListener('pointerdown', (e) => {
  isDragging = true; lastDragX = e.clientX; lastDragY = e.clientY; Audio.unlock();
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
  if (e.key.toLowerCase() === 'i' && state.awake) {
    if (state.pauseOpen && state.gTab === 'hero') closePause();
    else openPause('hero');
    return;
  }
  if (!state.awake && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); wakeUp(); return; }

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
  if (trial?.active && !state.pauseOpen) {
    if (e.key === '1') runCombatAction('strike');
    else if (e.key === '2' || e.key.toLowerCase() === 'x') runCombatAction('art');
    else if (e.key === '3' || e.key.toLowerCase() === 'y') runCombatAction('guard');
    else if (e.key === '4' || e.key.toLowerCase() === 'b') runCombatAction('pack');
    else if (e.key === 'ArrowRight') { combatIdx = (combatIdx + 1) % 4; updateCombatHUD(); }
    else if (e.key === 'ArrowLeft') { combatIdx = (combatIdx + 3) % 4; updateCombatHUD(); }
    else if (e.key === 'Enter' || e.key === ' ') {
      const ids = ['strike', 'art', 'guard', 'pack'];
      runCombatAction(ids[combatIdx]);
    }
    return;
  }
  if (e.key === 'Enter' && state.awake && !state.pauseOpen) {
    if (state.realm === 'blackwood' && getBlackwoodTarget()) {
      interactBlackwood();
    } else if (state.realm !== 'blackwood' && Math.abs(state.pos.z - VOICE_POS.z) <= INTERACT_DIST + 1.2) {
      openConversation();
    }
  } else if (e.key.toLowerCase() === 'x' && state.awake && !state.pauseOpen) {
    triggerTableRoll(null, true);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

window.addEventListener('gamepadconnected', (e) => { state.padConnected = true; applyGamepadUI(e.gamepad); });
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

  if (pressed(8) || pressed(9)) { state.pauseOpen ? closePause() : openPause('pause'); }
  else if (trial?.active && !state.pauseOpen) {
    if (pressed(0)) { runCombatAction('strike'); }
    else if (pressed(2)) { runCombatAction('art'); }
    else if (pressed(3)) { runCombatAction('guard'); }
    else if (pressed(1)) { runCombatAction('pack'); }
    else if (pressed(15)) { combatIdx = (combatIdx + 1) % 4; updateCombatHUD(); Audio.uiTick(); }
    else if (pressed(14)) { combatIdx = (combatIdx + 3) % 4; updateCombatHUD(); Audio.uiTick(); }
  }
  else if (pressed(0)) {
    if (!state.awake) wakeUp();
    else if (state.talking && !state.pauseOpen) { if (!finishTypingInstant()) choiceButtons()[state.choiceIdx]?.click(); }
    else if (!state.pauseOpen) {
      if (state.realm === 'blackwood' && getBlackwoodTarget()) interactBlackwood();
      else if (state.realm !== 'blackwood' && Math.abs(state.pos.z - VOICE_POS.z) <= INTERACT_DIST + 1.2) openConversation();
    }
  } else if (pressed(1)) {
    if (state.pauseOpen) closePause();
    else if (state.talking) closeConversation();
  } else if (pressed(2) && state.awake && !state.pauseOpen) {
    if (state.talking) askDM('Cast the twenty-sided die.', 'roll');
    else triggerTableRoll(null, true);
  } else if (pressed(3) && state.awake) {
    if (state.pauseOpen && state.gTab === 'hero') closePause();
    else openPause('hero');
  } else if (state.pauseOpen && (pressed(4) || pressed(5))) {
    const tabs = ['pause', 'hero', 'core', 'combat', 'quest', 'voice'];
    state.gTab = tabs[(tabs.indexOf(state.gTab) + (pressed(5) ? 1 : -1) + tabs.length) % tabs.length];
    renderGrimoire(); Audio.uiTick();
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
      if (dir !== padRepeatDir) { padRepeatDir = dir; padRepeatAt = nowMs + 340; selectChoiceIndex(state.choiceIdx + dir); }
      else if (nowMs >= padRepeatAt) { padRepeatAt = nowMs + 145; selectChoiceIndex(state.choiceIdx + dir); }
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
    if (!state.awake) {
      // Gentle cinematic title-screen camera drift
      playerRig.position.set(Math.sin(t * 0.22) * 0.26, 0, 2.2 + Math.cos(t * 0.16) * 0.35);
      playerRig.rotation.y = Math.sin(t * 0.14) * 0.035;
      camera.position.set(0, 1.65 + Math.sin(t * 0.4) * 0.04, 0);
      camera.rotation.set(0.03, 0, 0, 'YXZ');
    } else if (!state.pauseOpen) {
      if (state.dollyTimer > 0) {
        state.dollyTimer = Math.max(0, state.dollyTimer - dt);
        state.pos.z = Math.max(-0.6, state.pos.z - dt * 1.6);
      }

      if (trial?.active) {
        state.pos.lerp(new THREE.Vector3(0, 1.72, -15.4), Math.min(1, dt * 3.8));
        state.yaw += (0 - state.yaw) * Math.min(1, dt * 5);
        state.pitch += (0.04 - state.pitch) * Math.min(1, dt * 5);
      } else if (state.talking) {
        if (state.realm === 'blackwood' && exteriorWorld) {
          if (state.extTarget === 'barrow') {
            state.pos.lerp(new THREE.Vector3(exteriorWorld.barrowPos.x, 1.82, exteriorWorld.barrowPos.z + 5.2), Math.min(1, dt * 3.8));
            state.yaw += (0 - state.yaw) * Math.min(1, dt * 4);
            state.pitch += (0.04 - state.pitch) * Math.min(1, dt * 4);
          } else {
            // Frame The Weary Traveler doorway & lantern glow cleanly above compact dialogue!
            state.pos.lerp(new THREE.Vector3(0, 1.85, exteriorWorld.tavernDoor.z + 6.4), Math.min(1, dt * 3.8));
            state.yaw += (0 - state.yaw) * Math.min(1, dt * 4);
            state.pitch += (0.08 - state.pitch) * Math.min(1, dt * 4);
          }
        } else {
          // Frame astrolabe, 3D weapon & altar cleanly inside upper ~60% above compact dialogue!
          state.pos.lerp(new THREE.Vector3(0, 1.72, TALK_STOP_Z + 0.15), Math.min(1, dt * 3.8));
          state.yaw += (0 - state.yaw) * Math.min(1, dt * 4);
          state.pitch += (-0.01 - state.pitch) * Math.min(1, dt * 4);
        }
      } else {
        let forward = 0, strafe = 0, turn = 0;
        if (keys.has('w') || keys.has('arrowup') || touchHold.fwd) forward += 1;
        if (keys.has('s') || keys.has('arrowdown')) forward -= 1;
        if (keys.has('a')) strafe -= 1;
        if (keys.has('d')) strafe += 1;
        if (keys.has('q') || keys.has('arrowleft') || touchHold.left) turn += 1;
        if (keys.has('e') || keys.has('arrowright') || touchHold.right) turn -= 1;

        forward -= gp.moveZ; strafe += gp.moveX; turn -= gp.lookX * 1.3;
        state.pitch = Math.max(-0.42, Math.min(0.42, state.pitch - gp.lookY * dt * 1.3));

        if (state.autoWalking) {
          const dz = TALK_STOP_Z - state.pos.z, dx = 0 - state.pos.x;
          state.yaw += (0 - state.yaw) * Math.min(1, dt * 6);
          state.pitch += (0.01 - state.pitch) * Math.min(1, dt * 5);
          if (Math.hypot(dx, dz) < 0.65) { state.autoWalking = false; openConversation(); }
          else { forward = 2.0; state.pos.x += (dx / Math.max(0.1, Math.hypot(dx, dz))) * dt * 3.0; }
        }

        state.yaw += turn * dt * 1.75;
        const speed = 3.8;
        const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
        const vx = (-sin * forward + cos * strafe) * speed * dt;
        const vz = (-cos * forward - sin * strafe) * speed * dt;
        if (state.realm === 'blackwood' && exteriorWorld) {
          const clamped = exteriorWorld.clampWalk(state.pos.x + vx, state.pos.z + vz);
          state.pos.x = clamped.x;
          state.pos.z = clamped.z;
        } else {
          state.pos.x = Math.max(-2.15, Math.min(2.15, state.pos.x + vx));
          state.pos.z = Math.max(TALK_STOP_Z - 0.1, Math.min(3.2, state.pos.z + vz));
        }

        const moving = Math.hypot(vx, vz) / Math.max(dt, 0.001);
        if (moving > 0.35) {
          state.bobPhase += dt * 8.5; state.stepAccum += moving * dt;
          if (state.stepAccum >= 1.85) { state.stepAccum = 0; Audio.step(); }
        }
        state.pos.y = 1.65 + Math.sin(state.bobPhase) * (moving > 0.35 ? 0.045 : 0.008);
      }

      if (state.realm === 'blackwood') {
        const tgt = getBlackwoodTarget();
        if (tgt) $('interact-cue').querySelector('.interact-label').textContent = tgt.label;
        $('interact-cue').classList.toggle('is-visible', !state.talking && !!tgt);
      } else {
        const dist = Math.abs(state.pos.z - VOICE_POS.z);
        Audio.setProximity(Math.max(0, Math.min(1, 1 - (dist - 4.5) / 22)));
        $('interact-cue').querySelector('.interact-label').textContent = 'Commune';
        $('interact-cue').classList.toggle('is-visible', !state.talking && !trial?.active && state.gateOpening <= 0 && dist <= INTERACT_DIST + 1.2);
      }
    }

    if (state.awake) {
      const sx = camShake > 0 ? (Math.random() - 0.5) * camShake : 0;
      const sy = camShake > 0 ? (Math.random() - 0.5) * camShake * 0.7 : 0;
      camShake = Math.max(0, camShake - dt * 1.4);
      playerRig.position.set(state.pos.x + sx, sy, state.pos.z);
      playerRig.rotation.y = state.yaw;
      camera.position.set(0, state.pos.y, 0);
      camera.rotation.set(state.pitch, 0, 0, 'YXZ');
    }
  }

  // Hit-stop micro-freeze for visceral combat impacts
  if (hitStop > 0) {
    hitStop = Math.max(0, hitStop - dt);
    renderer.render(scene, camera);
    return;
  }

  if (sentinel) sentinel.update(dt, t);
  if (combatFX) combatFX.update(dt);
  if (exteriorWorld) exteriorWorld.update(dt, t, () => Audio.thunder(), state.pos);
  if (state.gateOpening > 0 && leftDoor && rightDoor) {
    state.gateOpening = Math.max(0, state.gateOpening - dt);
    leftDoor.rotation.y += (1.3 - leftDoor.rotation.y) * Math.min(1, dt * 2.2);
    rightDoor.rotation.y += (-1.3 - rightDoor.rotation.y) * Math.min(1, dt * 2.2);
  }
  if (viewModelGroup?.visible) {
    vmLunge = Math.max(0, vmLunge - dt * 4.2);
    vmGuard = Math.max(0, vmGuard - dt * 1.6);
    viewModelGroup.position.set(
      0.46 - vmLunge * 0.16,
      -0.34 + Math.sin(t * 2.2) * 0.012 + vmLunge * 0.12,
      -0.82 - vmLunge * 0.44
    );
    viewModelGroup.rotation.set(0.18 + vmLunge * 0.72, -0.28, -0.1);
  }
  if (shieldViewGroup?.visible) {
    shieldViewGroup.position.set(
      -0.48 + vmGuard * 0.24,
      -0.34 + Math.sin(t * 2.2 + 0.6) * 0.01 + vmGuard * 0.16,
      -0.78 - vmGuard * 0.08
    );
    shieldViewGroup.rotation.set(0.08, 0.42 - vmGuard * 0.34, 0.06);
  }
  if (summonRing?.visible) {
    summonRing.rotation.z += dt * 0.6;
  }

  // Flickering torches, billboard flame tongues & swaying banners
  torchLights.forEach(tl => {
    tl.light.intensity = tl.base + Math.sin(t * 7.2 + tl.phase) * 1.2 + Math.sin(t * 16.4 + tl.phase) * 0.55;
  });
  flameSprites.forEach(fs => {
    const f = 1 + Math.sin(t * 10.5 + fs.phase) * 0.16 + Math.cos(t * 17 + fs.phase) * 0.08;
    fs.sprite.scale.set(0.28 * (0.94 + Math.sin(t * 8 + fs.phase) * 0.07), fs.baseH * f, 1);
  });
  banners.forEach(b => {
    b.pivot.rotation.z = Math.sin(t * 0.9 + b.phase) * 0.03 * b.side;
    b.pivot.rotation.x = Math.cos(t * 0.65 + b.phase) * 0.025;
  });
  if (lanternLight) lanternLight.intensity = 20 + Math.sin(t * 5.2) * 1.5;
  if (godRay) godRay.material.opacity = 0.34 + Math.sin(t * 0.7) * 0.07 + state.voiceEnergy * 0.08;

  // Abstract Astrolabe animation
  state.voiceEnergy = Math.max(0, state.voiceEnergy - dt * 0.7);
  const pulse = 1 + state.voiceEnergy * 0.65;
  if (astrolabeGroup) {
    astrolabeGroup.position.y = 2.75 + Math.sin(t * 1.2) * 0.06;
    coreMesh.rotation.x += dt * 0.7 * pulse; coreMesh.rotation.y += dt * 0.95 * pulse;
    coreMesh.material.emissiveIntensity = 1.35 + Math.sin(t * 3.4) * 0.25 + state.voiceEnergy * 0.9;
    const hScale = 2.1 + Math.sin(t * 2.8) * 0.14 + state.voiceEnergy * 0.5;
    coreHalo.scale.set(hScale, hScale, 1);
    ringA.rotation.z += dt * 0.48 * pulse; ringA.rotation.x = 0.55 + Math.sin(t * 0.7) * 0.18;
    ringB.rotation.x -= dt * 0.34 * pulse; ringB.rotation.y += dt * 0.26 * pulse;
    ringC.rotation.z -= dt * 0.18 * pulse; ringC.rotation.y = Math.sin(t * 0.45) * 0.3;
    outerCrown.rotation.z += dt * 0.06;
  }
  if (sanctuaryGlow) sanctuaryGlow.intensity = 18 + Math.sin(t * 3.0) * 1.5 + state.voiceEnergy * 8;

  // Live 3D Weapon Showcase slow rotation
  if (weaponShowcase?.visible) {
    weaponShowcase.rotation.y += dt * 0.85;
    weaponShowcase.position.y = 2.08 + Math.sin(t * 1.8) * 0.04;
  }

  // Orbiting dice above altar (glide gently toward lantern side when weapon hovers)
  if (heroD20) {
    state.dieSpinBoost = Math.max(0, state.dieSpinBoost - dt * 3.1);
    const spin = 0.45 + state.dieSpinBoost;
    heroD20.rotation.x += dt * spin * 0.8; heroD20.rotation.y += dt * spin * 1.1;
    const targetDieX = weaponShowcase?.visible ? 0.56 : 0;
    const targetDieY = weaponShowcase?.visible ? 1.42 : 1.46;
    heroD20.position.x += (targetDieX - heroD20.position.x) * Math.min(1, dt * 4);
    heroD20.position.y = targetDieY + Math.sin(t * 2.1) * 0.04 + Math.min(0.14, state.dieSpinBoost * 0.018);
    heroD20.material.emissiveIntensity = 0.5 + Math.min(1.4, state.dieSpinBoost * 0.22);
  }
  // Keep orbiting dice cleanly spaced around heroD20
  diceOrbit.forEach(d => {
    const ang = t * d.speed + d.phase;
    const cx = heroD20 ? heroD20.position.x : 0;
    d.mesh.position.set(cx + Math.cos(ang) * (weaponShowcase?.visible ? 0.28 : d.r), 1.44 + d.yOff + Math.sin(t * 2.4 + d.phase) * 0.03, TABLE_Z + 0.24 + Math.sin(ang) * 0.18);
    d.mesh.rotation.x += dt * 0.9; d.mesh.rotation.y += dt * 1.1;
  });

  // Rising golden embers & faster sanctuary sparks
  [ [dustPoints, 0.11], [sparkPoints, 0.28] ].forEach(([pts, spd]) => {
    if (!pts) return;
    const attr = pts.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) + dt * spd;
      if (y > 4.8) y = 0.15;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;
  });

  document.body.dataset.exploring = (state.awake && !state.talking && !state.pauseOpen && !xrSession) ? 'true' : 'false';
  renderer.render(scene, camera);
}

// ---------- Boot ----------
(async function boot() {
  await brain.loadKnowledge();
  updatePauseStatus();
  if (initScene()) {
    const h = hero.getComputed();
    if (h.questStage) state.questStage = h.questStage;
    if (h.questNote) state.questNote = h.questNote;
    if (h.trialCleared || (h.pack || []).some(p => p.id === 'barrow-key')) {
      gateUnlocked = true;
      if (gateDoor) {
        gateDoor.visible = true;
        const seal = gateDoor.getObjectByName('seal');
        if (seal) seal.material.emissiveIntensity = 1.6;
      }
    }
    if (h.forged) showWeaponAboveAltar(h.weaponId, !!h.offHandId);
    renderer.setAnimationLoop(animate);
  }
})();
