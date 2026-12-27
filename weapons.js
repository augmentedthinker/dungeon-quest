// Articulated metallic 3D weapon sculptures hovering above the sanctuary altar.
// Designed to gleam under the PMREM warm-fire/twilight environment map.
import * as THREE from 'three';

function createMats() {
  return {
    steel: new THREE.MeshStandardMaterial({ color: 0xd4dae6, roughness: 0.22, metalness: 0.94 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: 0x3a4252, roughness: 0.34, metalness: 0.86 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xe6ba6c, roughness: 0.24, metalness: 0.9 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.72, metalness: 0.08 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x3a241a, roughness: 0.82, metalness: 0.04 }),
    crimson: new THREE.MeshStandardMaterial({ color: 0x6b1d20, roughness: 0.56, metalness: 0.16 }),
    ember: new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xff9d2e, emissiveIntensity: 1.6, roughness: 0.2 }),
    arcane: new THREE.MeshStandardMaterial({ color: 0x9ed6ff, emissive: 0x3b8be8, emissiveIntensity: 1.15, roughness: 0.22, metalness: 0.5 }),
  };
}

export function buildWeaponModel(weaponId, includeShield = false) {
  const m = createMats();
  const root = new THREE.Group();

  if (weaponId === 'broadsword') {
    const sword = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.095, 1.02, 0.024), m.steel);
    blade.position.y = 0.22; sword.add(blade);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.2, 4), m.steel);
    tip.rotation.y = Math.PI / 4; tip.scale.set(1, 1, 0.35); tip.position.y = 0.83; sword.add(tip);
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.72, 0.03), m.darkSteel);
    fuller.position.y = 0.15; sword.add(fuller);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.06), m.brass);
    guard.position.y = -0.3; sword.add(guard);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.24, 10), m.leather);
    grip.position.y = -0.44; sword.add(grip);
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), m.brass);
    pommel.position.y = -0.59; sword.add(pommel);
    sword.rotation.z = -0.22;
    sword.position.x = includeShield ? -0.18 : 0;
    root.add(sword);

    if (includeShield) {
      const sh = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.035), m.crimson);
      sh.add(body);
      const lower = new THREE.Mesh(new THREE.ConeGeometry(0.325, 0.32, 4), m.crimson);
      lower.rotation.x = Math.PI; lower.rotation.y = Math.PI / 4; lower.scale.set(1, 1, 0.12);
      lower.position.y = -0.44; sh.add(lower);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.05), m.brass);
      rim.position.y = 0.28; sh.add(rim);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), m.brass);
      boss.scale.set(1, 1, 0.48); boss.position.set(0, 0.02, 0.025); sh.add(boss);
      sh.position.set(0.26, -0.05, -0.08);
      sh.rotation.y = -0.28;
      root.add(sh);
    }
  } else if (weaponId === 'warhammer') {
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.38, 10), m.wood);
    haft.position.y = -0.12; root.add(haft);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 10), m.leather);
    grip.position.y = -0.45; root.add(grip);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.14, 10), m.brass);
    collar.position.y = 0.45; root.add(collar);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.22, 0.22), m.darkSteel);
    head.position.y = 0.56; root.add(head);
    for (const sx of [-0.26, 0.26]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.26), m.brass);
      cap.position.set(sx, 0.56, 0); root.add(cap);
    }
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 6), m.steel);
    spike.position.y = 0.77; root.add(spike);
    root.rotation.z = -0.32;
  } else if (weaponId === 'daggers') {
    for (const side of [-1, 1]) {
      const dg = new THREE.Group();
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.58, 4), m.steel);
      blade.scale.set(1, 1, 0.32); blade.position.y = 0.18; dg.add(blade);
      const rune = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.26, 0.03), m.ember);
      rune.position.y = 0.05; dg.add(rune);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, 0.048), m.brass);
      guard.position.y = -0.1; dg.add(guard);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.2, 8), m.leather);
      grip.position.y = -0.22; dg.add(grip);
      dg.position.set(side * 0.22, side * 0.05, side * 0.06);
      dg.rotation.z = side * 0.52;
      root.add(dg);
    }
  } else if (weaponId === 'shortbow') {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.028, 10, 28, Math.PI * 0.88), m.wood);
    bow.rotation.z = -Math.PI * 0.44 + Math.PI / 2;
    bow.position.x = -0.12;
    root.add(bow);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.16, 10), m.leather);
    grip.position.set(0.43, 0, 0); root.add(grip);
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1.06, 6), new THREE.MeshBasicMaterial({ color: 0xe6dbc4 }));
    string.position.set(-0.02, 0, 0); root.add(string);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.92, 6), m.wood);
    shaft.rotation.z = Math.PI / 2; shaft.position.set(0.32, 0, 0); root.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.11, 4), m.steel);
    tip.rotation.z = -Math.PI / 2; tip.position.set(0.81, 0, 0); root.add(tip);
    root.rotation.z = 0.28;
  } else if (weaponId === 'staff') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.48, 10), m.wood);
    pole.position.y = -0.14; root.add(pole);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.016, 8, 20), m.brass);
    band.position.y = 0.56; root.add(band);
    const cageTop = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 6), m.brass);
    cageTop.position.y = 0.72; root.add(cageTop);
    const cageBot = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.04, 0.08, 6), m.brass);
    cageBot.position.y = 0.44; root.add(cageBot);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), m.ember);
    flame.position.y = 0.57; root.add(flame);
    root.rotation.z = -0.22;
  } else if (weaponId === 'spellblade') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.92, 0.02), m.arcane);
    blade.position.y = 0.18; root.add(blade);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.2, 4), m.arcane);
    tip.rotation.y = Math.PI / 4; tip.scale.set(1, 1, 0.35); tip.position.y = 0.74; root.add(tip);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 18, Math.PI), m.brass);
    guard.rotation.z = Math.PI; guard.position.y = -0.24; root.add(guard);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.22, 8), m.leather);
    grip.position.y = -0.39; root.add(grip);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), m.brass);
    pommel.position.y = -0.52; root.add(pommel);
    root.rotation.z = -0.26;
  }

  root.scale.setScalar(0.86);
  return root;
}
