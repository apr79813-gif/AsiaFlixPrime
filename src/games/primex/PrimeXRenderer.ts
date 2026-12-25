import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  PrimeXHeroDef,
  PrimeXMapDef,
  PrimeXPetDef,
  PrimeXVaultSlot,
  PrimeXWeaponDef,
  getVaultItemById,
} from './primeXCatalog';
import { PrimeXTexturePack } from './primeXTextures';
import type { PrimeXGraphicsPreset } from '../../services/arcadeService';

export function detectSoftwareGl(gl?: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  try {
    let ctx = gl;
    if (!ctx && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      ctx = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    }
    if (!ctx) return true;
    const ext = ctx.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const info = String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|Software|Microsoft Basic Render|VirtualBox/i.test(info)) {
        return true;
      }
    }
    const base = String(ctx.getParameter(ctx.RENDERER) || '');
    return /SwiftShader|llvmpipe|Software/i.test(base);
  } catch {
    return false;
  }
}

export function scheduleNextFrame(
  isSoftwareGl: boolean,
  rafRef: { current: number },
  tick: () => void
): void {
  if (isSoftwareGl) {
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = window.requestAnimationFrame(tick);
    });
  } else {
    rafRef.current = window.requestAnimationFrame(tick);
  }
}

export function createPrimeXWebGL(
  container: HTMLElement,
  preset: PrimeXGraphicsPreset
): {
  renderer: THREE.WebGLRenderer;
  pmrem: THREE.PMREMGenerator;
  envMap: THREE.Texture;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  dispose: () => void;
} {
  const renderer = new THREE.WebGLRenderer({
    antialias: preset !== 'Low',
    powerPreference: 'high-performance',
    alpha: false,
  });
  const isSoftwareGl = detectSoftwareGl(renderer.getContext());
  const dprCap = isSoftwareGl ? 1 : preset === 'Ultra' ? 2 : preset === 'High' ? 1.5 : preset === 'Medium' ? 1.25 : 1;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const enableShadows = !isSoftwareGl && (preset === 'High' || preset === 'Ultra');
  renderer.shadowMap.enabled = enableShadows;
  renderer.shadowMap.type = enableShadows ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;

  container.innerHTML = '';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envTarget = pmrem.fromScene(envScene, 0.04);
  const envMap = envTarget.texture;
  const maxAnisotropy = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

  return {
    renderer,
    pmrem,
    envMap,
    isSoftwareGl,
    maxAnisotropy,
    dispose: () => {
      try {
        envTarget.dispose();
        pmrem.dispose();
        envScene.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      } catch {}
    },
  };
}

export function disposeObject3D(root: THREE.Object3D): void {
  try {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (m && typeof m.dispose === 'function') m.dispose();
        });
      }
    });
  } catch {}
}

export function groundHeightAt(mapId: PrimeXMapDef['id'], x: number, z: number): number {
  const distCenter = Math.hypot(x, z);
  const flatFactor = THREE.MathUtils.smoothstep(distCenter, 12, 36);
  if (mapId === 'neo_city') {
    return Math.sin(x * 0.03) * Math.cos(z * 0.03) * 0.35 * flatFactor;
  }
  if (mapId === 'canyon_outpost') {
    return (Math.sin(x * 0.045) * 1.45 + Math.cos(z * 0.038) * 1.25 + Math.sin((x + z) * 0.02) * 1.15) * flatFactor;
  }
  return (Math.sin(x * 0.035) * 1.1 + Math.cos(z * 0.042) * 0.9 + Math.sin(distCenter * 0.03) * 0.65) * flatFactor;
}

export interface WorldCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

/** 2D slab intersection so bots NEVER shoot through buildings/walls */
export function segmentIntersectsAABB(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  c: WorldCollider
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  let tmin = 0;
  let tmax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (ax < c.minX || ax > c.maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (c.minX - ax) * inv;
    let t2 = (c.maxX - ax) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (az < c.minZ || az > c.maxZ) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (c.minZ - az) * inv;
    let t2 = (c.maxZ - az) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  return tmin <= tmax && tmax >= 0 && tmin <= 1;
}

export function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  colliders: WorldCollider[],
  shieldWalls: Array<{ x: number; z: number; yaw: number }> = []
): boolean {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.height < 1.35) continue;
    if (segmentIntersectsAABB(ax, az, bx, bz, c)) return false;
  }
  for (let i = 0; i < shieldWalls.length; i++) {
    const sw = shieldWalls[i];
    const hx = Math.cos(sw.yaw) * 1.9;
    const hz = -Math.sin(sw.yaw) * 1.9;
    const c: WorldCollider = {
      minX: Math.min(sw.x - hx, sw.x + hx) - 0.35,
      maxX: Math.max(sw.x - hx, sw.x + hx) + 0.35,
      minZ: Math.min(sw.z - hz, sw.z + hz) - 0.35,
      maxZ: Math.max(sw.z - hz, sw.z + hz) + 0.35,
      height: 2.35,
    };
    if (segmentIntersectsAABB(ax, az, bx, bz, c)) return false;
  }
  return true;
}

export interface HumanoidRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  muzzleLight: THREE.PointLight;
  parachuteGroup: THREE.Group;
  auraRing: THREE.Mesh;
  phase: number;
  update: (
    dt: number,
    opts: { moveSpeed: number; firing: boolean; crouching: boolean; gliding: boolean; hitFlash?: number }
  ) => void;
}

function buildWeaponMesh(
  weapon: PrimeXWeaponDef,
  skinId: string | undefined,
  evoLevel: number,
  textures: PrimeXTexturePack
): { group: THREE.Group; muzzle: THREE.Object3D; flash: THREE.Mesh; flashLight: THREE.PointLight } {
  const group = new THREE.Group();
  const skin = weapon.skins.find((s) => s.id === skinId) || weapon.skins[0];
  const bodyMat = new THREE.MeshStandardMaterial({
    color: skin.primaryHex,
    map: textures.metalMap,
    roughnessMap: textures.metalRough,
    roughness: 0.32,
    metalness: 0.82,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: skin.trimHex,
    roughness: 0.28,
    metalness: 0.9,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: skin.glowHex,
    emissive: skin.glowHex,
    emissiveIntensity: 0.65 + evoLevel * 0.5,
    roughness: 0.2,
    metalness: 0.35,
  });

  if (weapon.class === 'MELEE') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.28, 12), trimMat);
    hilt.rotation.x = Math.PI / 2;
    group.add(hilt);
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.022, 16), glowMat);
    guard.rotation.x = Math.PI / 2;
    guard.position.z = 0.14;
    group.add(guard);
    const blade = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.86, 6, 10), bodyMat);
    blade.rotation.x = Math.PI / 2;
    blade.scale.set(0.42, 1.0, 1.4);
    blade.position.z = 0.62;
    group.add(blade);
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.86, 6), glowMat);
    edge.rotation.x = Math.PI / 2;
    edge.position.set(0, -0.022, 0.62);
    group.add(edge);
  } else {
    const isSr = weapon.class === 'SR';
    const isSmg = weapon.class === 'SMG';
    const isSg = weapon.class === 'SG';
    const recLen = isSr ? 0.54 : isSmg ? 0.34 : isSg ? 0.46 : 0.44;

    // Contoured receiver capsule
    const receiver = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, recLen, 8, 12), bodyMat);
    receiver.rotation.x = Math.PI / 2;
    receiver.scale.set(0.8, 1, 1.18);
    receiver.position.set(0, 0.025, 0.12);
    receiver.castShadow = true;
    group.add(receiver);

    // Fluted barrel + muzzle brake
    const barrelLen = isSr ? 0.6 : isSmg ? 0.24 : isSg ? 0.44 : 0.38;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.023, barrelLen, 12), trimMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, 0.12 + recLen * 0.5 + barrelLen * 0.45);
    group.add(barrel);
    const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.024, 0.08, 10), trimMat);
    muzzleBrake.rotation.x = Math.PI / 2;
    muzzleBrake.position.set(0, 0.04, 0.12 + recLen * 0.5 + barrelLen * 0.92);
    group.add(muzzleBrake);

    // Curved shroud / handguard
    const handguard = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, recLen * 0.58, 10), bodyMat);
    handguard.rotation.x = Math.PI / 2;
    handguard.position.set(0, 0.02, 0.25);
    group.add(handguard);

    // Ergonomic sculpted stock
    const stock = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.19, 6, 10), bodyMat);
    stock.rotation.x = Math.PI / 2 + 0.08;
    stock.scale.set(0.75, 1, 1.25);
    stock.position.set(0, 0.01, -0.2);
    group.add(stock);

    // Curved magazine
    const mag = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, isSmg ? 0.17 : 0.13, 6, 8), trimMat);
    mag.position.set(0, -0.1, 0.18);
    mag.rotation.x = isSmg ? 0.06 : 0.24;
    group.add(mag);

    // Pistol grip
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.09, 6, 8), bodyMat);
    grip.position.set(0, -0.07, -0.03);
    grip.rotation.x = -0.28;
    group.add(grip);

    // Tactical optic rail & cylindrical scope
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, recLen * 0.65, 8), glowMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(0, 0.09, 0.12);
    group.add(rail);
    if (isSr || weapon.class === 'AR') {
      const scopeLen = isSr ? 0.3 : 0.15;
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, scopeLen, 14), trimMat);
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0, 0.125, 0.12);
      group.add(scope);
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.055, 14), trimMat);
      bell.rotation.x = Math.PI / 2;
      bell.position.set(0, 0.125, 0.12 + scopeLen * 0.52);
      group.add(bell);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.032, 14), glowMat);
      lens.position.set(0, 0.125, 0.12 + scopeLen * 0.52 + 0.03);
      group.add(lens);
    }

    if (evoLevel >= 2) {
      [-0.048, 0.048].forEach((sx) => {
        const railGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, recLen * 0.72, 6), glowMat);
        railGlow.rotation.x = Math.PI / 2;
        railGlow.position.set(sx, 0.025, 0.18);
        group.add(railGlow);
      });
    }
    if (evoLevel >= 3) {
      const evoRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 8, 18), glowMat);
      evoRing.position.set(0, 0.04, 0.12 + recLen * 0.56);
      group.add(evoRing);
    }
  }

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.04, weapon.class === 'SR' ? 0.98 : weapon.class === 'MELEE' ? 0.92 : 0.78);
  group.add(muzzle);

  const flashMat = new THREE.MeshBasicMaterial({
    color: '#fef08a',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 1), flashMat);
  flash.position.copy(muzzle.position);
  flash.scale.set(0.85, 0.85, 2.0);
  group.add(flash);

  const flashLight = new THREE.PointLight('#ffd27d', 0, 7);
  flashLight.position.copy(muzzle.position);
  group.add(flashLight);

  return { group, muzzle, flash, flashLight };
}

/** Realistic sculpted humanoid using CapsuleGeometry, SphereGeometry, CylinderGeometry & LatheGeometry — ZERO raw BoxGeometry body parts */
export function buildHumanoidRig(
  hero: PrimeXHeroDef,
  equippedVault: Record<Exclude<PrimeXVaultSlot, 'bundle'>, string>,
  weapon: PrimeXWeaponDef,
  weaponSkinId: string | undefined,
  evoLevel: number,
  textures: PrimeXTexturePack
): HumanoidRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const hg = getVaultItemById(equippedVault.headgear);
  const vs = getVaultItemById(equippedVault.visor);
  const jk = getVaultItemById(equippedVault.jacket);
  const pt = getVaultItemById(equippedVault.pants);
  const bt = getVaultItemById(equippedVault.boots);
  const bp = getVaultItemById(equippedVault.backpack);
  const pc = getVaultItemById(equippedVault.parachute);

  const skinMat = new THREE.MeshStandardMaterial({ color: hero.skinTone, roughness: 0.56, metalness: 0.04 });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: jk.id === 'jk_default' ? hero.secondaryHex : jk.primaryHex,
    map: textures.fabricMap,
    roughness: 0.62,
    metalness: 0.22,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: jk.id === 'jk_default' ? hero.accentHex : jk.accentHex,
    emissive: jk.id === 'jk_default' ? hero.accentHex : jk.accentHex,
    emissiveIntensity: 0.5,
    roughness: 0.3,
    metalness: 0.65,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pt.primaryHex,
    map: textures.fabricMap,
    roughness: 0.68,
    metalness: 0.14,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: bt.primaryHex,
    roughness: 0.44,
    metalness: 0.38,
  });
  const bootTrimMat = new THREE.MeshStandardMaterial({
    color: bt.accentHex,
    emissive: bt.id === 'bt_neon' ? bt.accentHex : '#000000',
    emissiveIntensity: bt.id === 'bt_neon' ? 1.0 : 0,
    roughness: 0.3,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: '#1e2532',
    map: textures.metalMap,
    roughnessMap: textures.metalRough,
    roughness: 0.36,
    metalness: 0.78,
  });

  // Soft Ground Contact Shadow
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 1.25),
    new THREE.MeshBasicMaterial({ map: textures.contactShadowMap, transparent: true, depthWrite: false, opacity: 0.68 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.018;
  root.add(shadowDisc);

  // Subtle Hero/Evo Floor Ring
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.52, 36),
    new THREE.MeshBasicMaterial({
      color: hero.accentHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: evoLevel >= 3 ? 0.58 : 0.24,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.025;
  root.add(auraRing);

  // Sculpted Legs (pivot at hip Y = 0.96)
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.135, 0.96, 0);

    // Tapered muscular thigh
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.28, 8, 12), pantsMat);
    thigh.position.y = -0.22;
    thigh.scale.set(0.98, 1, 1.05);
    thigh.castShadow = true;
    leg.add(thigh);

    // Curved knee guard cap
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), armorMat);
    knee.position.set(0, -0.43, 0.055);
    knee.scale.set(0.92, 0.88, 0.72);
    leg.add(knee);

    // Tapered calf / shin
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.27, 8, 12), pantsMat);
    shin.position.y = -0.63;
    shin.castShadow = true;
    leg.add(shin);

    // Shin strap
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.014, 8, 16), armorMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.y = -0.56;
    leg.add(strap);

    // Contoured tactical boot (shaft + rounded toe + treaded sole)
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.09, 0.18, 12), bootMat);
    bootShaft.position.y = -0.82;
    bootShaft.castShadow = true;
    leg.add(bootShaft);
    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), bootMat);
    bootToe.position.set(0, -0.89, 0.075);
    bootToe.scale.set(0.95, 0.62, 1.48);
    bootToe.castShadow = true;
    leg.add(bootToe);
    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.16, 6, 10), bootTrimMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.12, 1, 0.34);
    sole.position.set(0, -0.94, 0.06);
    leg.add(sole);

    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // Sculpted Pelvis & Tactical Belt
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), pantsMat);
  pelvis.position.y = 0.96;
  pelvis.scale.set(1.06, 0.62, 0.72);
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.032, 8, 24), armorMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.12, 0.72, 1);
  belt.position.y = 1.04;
  bodyGroup.add(belt);
  const buckle = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), accentMat);
  buckle.scale.set(1.25, 0.85, 0.5);
  buckle.position.set(0, 1.04, 0.155);
  bodyGroup.add(buckle);

  // Sculpted Athletic Torso via LatheGeometry (broad shoulders tapering to narrow waist)
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.02),
    new THREE.Vector2(0.19, 0.14),
    new THREE.Vector2(0.23, 0.32),
    new THREE.Vector2(0.26, 0.46),
    new THREE.Vector2(0.22, 0.55),
    new THREE.Vector2(0.12, 0.58),
    new THREE.Vector2(0.0, 0.59),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 18);
  const torso = new THREE.Mesh(torsoGeo, jacketMat);
  torso.position.y = 1.03;
  torso.scale.set(1.05, 1.0, 0.68);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Contoured Kevlar Chest Vest
  const vestProfile = [
    new THREE.Vector2(0.195, 0.12),
    new THREE.Vector2(0.238, 0.28),
    new THREE.Vector2(0.246, 0.42),
    new THREE.Vector2(0.18, 0.48),
  ];
  const chestVest = new THREE.Mesh(new THREE.LatheGeometry(vestProfile, 16), armorMat);
  chestVest.position.set(0, 1.05, 0.01);
  chestVest.scale.set(0.98, 1.0, 0.72);
  chestVest.castShadow = true;
  bodyGroup.add(chestVest);

  // Emissive Tactical Spine / Chest Core
  const coreStrip = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.19, 6, 8), accentMat);
  coreStrip.position.set(0, 1.38, 0.175);
  bodyGroup.add(coreStrip);

  // Flowing Trench / Samurai Coat Hem (curved Cylinder segment instead of boxy panels)
  if (hero.outfitStyle === 'trench' || jk.id === 'jk_cyber' || hero.outfitStyle === 'samurai') {
    const coatHem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.275, 0.36, 18, 1, true, Math.PI * 0.55, Math.PI * 0.9),
      new THREE.MeshStandardMaterial({
        color: jk.id === 'jk_default' ? hero.secondaryHex : jk.primaryHex,
        map: textures.fabricMap,
        roughness: 0.64,
        metalness: 0.18,
        side: THREE.DoubleSide,
      })
    );
    coatHem.position.set(0, 0.87, 0);
    coatHem.scale.set(1.06, 1, 0.76);
    bodyGroup.add(coatHem);
    const hemTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.27, 0.015, 6, 20, Math.PI * 0.9),
      accentMat
    );
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.rotation.z = Math.PI * 0.05;
    hemTrim.scale.set(1.06, 0.76, 1);
    hemTrim.position.set(0, 0.7, 0);
    bodyGroup.add(hemTrim);
  }

  // Sculpted High Collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.155, 0.1, 16, 1, true), jacketMat);
  collar.material = (collar.material as THREE.MeshStandardMaterial).clone();
  collar.material.side = THREE.DoubleSide;
  collar.position.y = 1.61;
  bodyGroup.add(collar);

  // Rounded Shoulder Pauldrons
  [-1, 1].forEach((side) => {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), armorMat);
    pad.position.set(side * 0.295, 1.52, 0);
    pad.scale.set(1.08, 0.75, 1.15);
    pad.rotation.z = side * -0.24;
    pad.castShadow = true;
    bodyGroup.add(pad);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 6, 16), accentMat);
    rim.position.set(side * 0.295, 1.55, 0);
    rim.rotation.x = Math.PI / 2;
    rim.rotation.y = side * 0.28;
    bodyGroup.add(rim);
  });

  // Contoured Backpack / Thruster Wings
  const packGroup = new THREE.Group();
  packGroup.position.set(0, 1.34, -0.2);
  const packMat = new THREE.MeshStandardMaterial({ color: bp.primaryHex, roughness: 0.4, metalness: 0.62 });
  const packAccent = new THREE.MeshStandardMaterial({
    color: bp.accentHex,
    emissive: bp.accentHex,
    emissiveIntensity: bp.id === 'bp_wings' ? 0.95 : 0.4,
    roughness: 0.28,
  });
  const packShell = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.18, 8, 12), packMat);
  packShell.scale.set(1.1, 1.0, 0.56);
  packShell.castShadow = true;
  packGroup.add(packShell);
  if (bp.id === 'bp_wings') {
    [-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.54, 8), packAccent);
      wing.position.set(side * 0.23, 0.16, -0.05);
      wing.scale.set(0.38, 1, 1.15);
      wing.rotation.z = side * -0.52;
      packGroup.add(wing);
    });
  } else if (bp.id === 'bp_katana') {
    [-1, 1].forEach((side) => {
      const blade = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.78, 6, 8), packAccent);
      blade.position.set(side * 0.08, 0.2, -0.08);
      blade.rotation.z = side * 0.55;
      packGroup.add(blade);
    });
  } else {
    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 10), packAccent);
    canister.position.set(0, 0.04, -0.075);
    canister.rotation.z = Math.PI / 2;
    packGroup.add(canister);
  }
  bodyGroup.add(packGroup);

  // Sculpted Realistic Head + Jaw + Eyes + Hair/Helmet + Visor
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.13, 14), skinMat);
  neck.position.y = 0.01;
  headGroup.add(neck);

  // Rounded anatomical cranium + slightly tapered jaw
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.148, 20, 16), skinMat);
  head.position.y = 0.18;
  head.scale.set(0.88, 1.06, 0.96);
  head.castShadow = true;
  headGroup.add(head);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 8), skinMat);
  nose.rotation.x = Math.PI / 2 + 0.18;
  nose.position.set(0, 0.165, 0.145);
  headGroup.add(nose);

  // Subtle recessed eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  const irisMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  [-0.048, 0.048].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), eyeMat);
    eye.position.set(ex, 0.195, 0.122);
    eye.scale.set(1.25, 0.72, 0.45);
    headGroup.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), irisMat);
    glint.position.set(ex, 0.197, 0.13);
    headGroup.add(glint);
  });

  // Headgear / Sculpted Hair
  const hairMat = new THREE.MeshStandardMaterial({
    color: hg.id === 'hg_default' ? hero.hairColor : hg.primaryHex,
    roughness: hg.id === 'hg_samurai' ? 0.28 : 0.74,
    metalness: hg.id === 'hg_samurai' ? 0.8 : 0.1,
  });
  const hgAccent = new THREE.MeshStandardMaterial({
    color: hg.accentHex,
    emissive: hg.accentHex,
    emissiveIntensity: 0.6,
    roughness: 0.28,
  });

  if (hg.id === 'hg_samurai' || hero.helmetStyle === 'samurai') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.162, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    dome.position.set(0, 0.2, -0.005);
    dome.scale.set(0.98, 1.05, 1.08);
    headGroup.add(dome);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.02, 8, 22, Math.PI * 1.4), hgAccent);
    brim.rotation.x = Math.PI / 2 + 0.18;
    brim.rotation.z = Math.PI * 0.8;
    brim.position.set(0, 0.17, -0.02);
    headGroup.add(brim);
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.21, 8), hgAccent);
      horn.position.set(side * 0.085, 0.34, 0.1);
      horn.rotation.set(0.32, 0, side * -0.45);
      headGroup.add(horn);
    });
  } else if (hg.id === 'hg_arctic' || hero.helmetStyle === 'hood') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.175, 18, 14), hairMat);
    hood.position.set(0, 0.195, -0.02);
    hood.scale.set(1.0, 1.08, 1.12);
    headGroup.add(hood);
  } else {
    // Sculpted layered hair cap
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.156, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairCap.position.set(0, 0.2, -0.01);
    hairCap.scale.set(0.95, 1.05, 1.06);
    headGroup.add(hairCap);
    for (let i = -2; i <= 2; i++) {
      const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.085, 5, 8), hairMat);
      strand.position.set(i * 0.042, 0.28, 0.085 - Math.abs(i) * 0.015);
      strand.rotation.set(0.85, i * 0.15, i * -0.18);
      headGroup.add(strand);
    }
  }

  // Curved Respirator Tactical Mask
  if (hg.id === 'hg_phantom' || hero.helmetStyle === 'mask') {
    const mask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.118, 0.11, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      armorMat
    );
    mask.position.set(0, 0.115, 0.022);
    headGroup.add(mask);
    const vent = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 16), hgAccent);
    vent.position.set(0, 0.112, 0.146);
    headGroup.add(vent);
  }

  // Curved Holographic Visor
  if (vs.id !== 'vs_none' || hero.helmetStyle === 'visor') {
    const visorMat = new THREE.MeshStandardMaterial({
      color: vs.primaryHex === '#0f172a' ? hero.accentHex : vs.primaryHex,
      emissive: vs.accentHex,
      emissiveIntensity: 0.78,
      roughness: 0.08,
      metalness: 0.92,
    });
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.144, 0.144, 0.068, 20, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
      visorMat
    );
    visor.material.side = THREE.DoubleSide;
    visor.position.set(0, 0.2, 0.012);
    headGroup.add(visor);
  }
  bodyGroup.add(headGroup);

  // Sculpted Articulated Arms
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.31, 1.49, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.18, 8, 12), jacketMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    arm.add(upper);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), armorMat);
    elbow.position.set(0, -0.27, 0.015);
    arm.add(elbow);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.19, 8, 12), armorMat);
    forearm.position.set(0, -0.39, 0.055);
    forearm.rotation.x = -0.26;
    forearm.castShadow = true;
    arm.add(forearm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), skinMat);
    hand.position.set(0, -0.52, 0.105);
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const builtWeapon = buildWeaponMesh(weapon, weaponSkinId, evoLevel, textures);
  builtWeapon.group.position.set(0.01, -0.49, 0.16);
  builtWeapon.group.rotation.x = 0.28;
  rightArm.add(builtWeapon.group);

  rightArm.rotation.x = -1.16;
  rightArm.rotation.y = 0.09;
  leftArm.rotation.x = -0.9;
  leftArm.rotation.z = -0.27;
  bodyGroup.add(leftArm, rightArm);

  // Parachute Canopy
  const parachuteGroup = new THREE.Group();
  parachuteGroup.position.y = 2.65;
  parachuteGroup.visible = false;
  const canopyMat = new THREE.MeshStandardMaterial({
    color: pc.primaryHex,
    roughness: 0.52,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(2.35, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
    canopyMat
  );
  canopy.scale.set(1.32, 0.54, 0.86);
  parachuteGroup.add(canopy);
  const lineMat = new THREE.LineBasicMaterial({ color: '#e2e8f0' });
  [
    [-2.0, -0.35], [2.0, -0.35], [-1.2, 0.35], [1.2, 0.35],
  ].forEach(([lx, lz]) => {
    const pts = [new THREE.Vector3(lx, 0.15, lz), new THREE.Vector3(lx * 0.12, -1.2, 0)];
    parachuteGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
  });
  root.add(parachuteGroup);

  const rig: HumanoidRig = {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    muzzlePoint: builtWeapon.muzzle,
    muzzleFlash: builtWeapon.flash,
    muzzleLight: builtWeapon.flashLight,
    parachuteGroup,
    auraRing,
    phase: Math.random() * Math.PI * 2,
    update: (dt, opts) => {
      rig.phase += dt * (opts.moveSpeed > 0.3 ? 10.6 : 2.15);
      const runAmp = Math.min(1, opts.moveSpeed / 8);

      bodyGroup.position.y =
        (opts.crouching ? -0.3 : 0) +
        (runAmp > 0.1 ? Math.abs(Math.sin(rig.phase)) * 0.085 * runAmp : Math.sin(rig.phase) * 0.02);

      leftLeg.rotation.x = Math.sin(rig.phase) * 0.72 * runAmp;
      rightLeg.rotation.x = -Math.sin(rig.phase) * 0.72 * runAmp;

      const recoil = opts.firing ? Math.sin(rig.phase * 4.8) * 0.1 : 0;
      rightArm.rotation.x = -1.16 + recoil + (opts.crouching ? 0.08 : 0);
      leftArm.rotation.x = -0.9 + Math.sin(rig.phase) * 0.18 * runAmp;
      leftArm.rotation.z = -0.26;

      const flashMat = rig.muzzleFlash.material as THREE.MeshBasicMaterial;
      if (opts.firing && weapon.class !== 'MELEE') {
        flashMat.opacity = 0.92;
        rig.muzzleLight.intensity = 4.5;
        rig.muzzleFlash.rotation.z += dt * 42;
      } else {
        flashMat.opacity = Math.max(0, flashMat.opacity - dt * 16);
        rig.muzzleLight.intensity = Math.max(0, rig.muzzleLight.intensity - dt * 40);
      }

      rig.parachuteGroup.visible = opts.gliding;
      if (opts.gliding) {
        bodyGroup.rotation.x = 0.24;
        leftLeg.rotation.x = 0.4;
        rightLeg.rotation.x = 0.2;
      } else {
        bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, runAmp * 0.13, Math.min(1, dt * 8));
      }

      auraRing.rotation.z += dt * 0.4;
    },
  };

  return rig;
}

/** Smooth sculpted companion pets — zero boxy primitives */
export function buildPetRig(pet: PrimeXPetDef): { root: THREE.Group; update: (t: number) => void } {
  const root = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({ color: pet.primaryHex, roughness: 0.4, metalness: 0.22 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: pet.accentHex,
    emissive: pet.accentHex,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.55,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: pet.eyeHex });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.16, 10, 14), mainMat);
  body.rotation.x = pet.kind === 'panda' ? 0 : Math.PI * 0.35;
  body.position.y = 0.5;
  body.castShadow = true;
  root.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), mainMat);
  head.position.set(0, 0.68, 0.13);
  head.castShadow = true;
  root.add(head);

  [-0.055, 0.055].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat);
    eye.position.set(ex, 0.7, 0.245);
    root.add(eye);
  });

  const leftWing = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), accentMat);
  leftWing.scale.set(1.5, 0.18, 0.78);
  leftWing.position.set(-0.24, 0.58, -0.02);
  const rightWing = leftWing.clone();
  rightWing.position.x = 0.24;

  if (pet.kind === 'dragon' || pet.kind === 'falcon') {
    root.add(leftWing, rightWing);
  } else {
    [-0.08, 0.08].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 10), accentMat);
      ear.position.set(ex, 0.82, 0.12);
      root.add(ear);
    });
  }

  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.2, 6, 8), accentMat);
  tail.position.set(0, 0.48, -0.26);
  tail.rotation.x = 0.55;
  root.add(tail);

  return {
    root,
    update: (t: number) => {
      const isFly = pet.kind === 'dragon' || pet.kind === 'falcon';
      root.position.y = isFly ? 0.56 + Math.sin(t * 3.1) * 0.14 : Math.abs(Math.sin(t * 2.2)) * 0.08;
      if (isFly) {
        leftWing.rotation.z = Math.sin(t * 9.5) * 0.55 + 0.2;
        rightWing.rotation.z = -leftWing.rotation.z;
      }
      tail.rotation.y = Math.sin(t * 5) * 0.35;
    },
  };
}

export type VehicleKind = 'jeep' | 'buggy' | 'bike';

export interface VehicleRig {
  root: THREE.Group;
  kind: VehicleKind;
  wheels: THREE.Group[];
  x: number;
  z: number;
  yaw: number;
  speed: number;
  hp: number;
}

/** Smooth contoured tactical vehicles with roll cages, wheel arches, spinning rimmed tires, headlights & taillights */
export function buildVehicleRig(kind: VehicleKind, textures: PrimeXTexturePack): VehicleRig {
  const root = new THREE.Group();
  const wheels: THREE.Group[] = [];

  const bodyColor = kind === 'jeep' ? '#434d34' : kind === 'buggy' ? '#c2691e' : '#161b26';
  const accentColor = kind === 'jeep' ? '#d99a32' : kind === 'buggy' ? '#1c1f24' : '#f59e0b';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    map: textures.metalMap,
    roughnessMap: textures.metalRough,
    roughness: 0.38,
    metalness: 0.62,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.3, metalness: 0.8 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.9, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.25, metalness: 0.92 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#203242',
    roughness: 0.1,
    metalness: 0.9,
    transparent: true,
    opacity: 0.72,
  });
  const headLightMat = new THREE.MeshBasicMaterial({ color: '#fff3c4' });
  const tailLightMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

  const makeWheel = (radius: number, width: number) => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.72, radius * 0.28, 12, 20), tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.scale.set(1, 1, width / (radius * 0.56));
    wg.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width * 0.85, 12), rimMat);
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);
    return wg;
  };

  if (kind === 'bike') {
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.35, 10, 14), bodyMat);
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(0.85, 1, 1.25);
    hull.position.y = 0.82;
    hull.castShadow = true;
    root.add(hull);
    const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), trimMat);
    cowl.position.set(0, 1.05, 0.65);
    cowl.scale.set(0.95, 0.8, 1.5);
    root.add(cowl);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), headLightMat);
    hl.position.set(0, 1.02, 1.04);
    root.add(hl);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), tailLightMat);
    tl.position.set(0, 0.92, -0.98);
    root.add(tl);
    [-0.78, 0.78].forEach((wz) => {
      const w = makeWheel(0.44, 0.24);
      w.position.set(0, 0.44, wz);
      root.add(w);
      wheels.push(w);
    });
  } else {
    const w = kind === 'jeep' ? 2.15 : 1.95;
    const l = kind === 'jeep' ? 4.1 : 3.5;

    // Rounded lower body hull
    const chassis = new THREE.Mesh(new THREE.CapsuleGeometry(w * 0.42, l * 0.56, 10, 14), bodyMat);
    chassis.rotation.x = Math.PI / 2;
    chassis.scale.set(1.18, 1, 0.52);
    chassis.position.y = 0.86;
    chassis.castShadow = true;
    root.add(chassis);

    // Sculpted hood bulge
    const hood = new THREE.Mesh(new THREE.CapsuleGeometry(w * 0.3, l * 0.28, 8, 12), bodyMat);
    hood.rotation.x = Math.PI / 2;
    hood.scale.set(1.15, 1, 0.42);
    hood.position.set(0, 1.12, l * 0.25);
    root.add(hood);

    // Cabin / Roll cage bars
    if (kind === 'jeep') {
      const roof = new THREE.Mesh(new THREE.CapsuleGeometry(w * 0.35, l * 0.34, 8, 12), trimMat);
      roof.rotation.x = Math.PI / 2;
      roof.scale.set(1.18, 1, 0.35);
      roof.position.set(0, 1.88, -0.22);
      root.add(roof);
      // Spare tire mounted on back
      const spare = makeWheel(0.42, 0.28);
      spare.rotation.y = Math.PI / 2;
      spare.position.set(0, 1.15, -l * 0.49);
      root.add(spare);
    }
    // Roll cage tubular struts
    [-w * 0.38, w * 0.38].forEach((sx) => {
      const frontPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 8), trimMat);
      frontPillar.position.set(sx, 1.5, l * 0.16);
      frontPillar.rotation.x = -0.25;
      root.add(frontPillar);
      const rearPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 8), trimMat);
      rearPillar.position.set(sx, 1.5, -l * 0.32);
      rearPillar.rotation.x = 0.22;
      root.add(rearPillar);
    });

    // Tinted curved windshield
    const wind = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.45, 0.56, 12, 1, true, -0.95, 1.9), glassMat);
    wind.material.side = THREE.DoubleSide;
    wind.position.set(0, 1.48, l * 0.02);
    wind.rotation.x = -0.25;
    root.add(wind);

    // Headlights & Taillights
    [-0.65, 0.65].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), headLightMat);
      hl.position.set(hx, 0.96, l * 0.47);
      root.add(hl);
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), tailLightMat);
      tl.position.set(hx, 0.98, -l * 0.46);
      root.add(tl);
    });

    const wheelOffsets: Array<[number, number]> = [
      [-w * 0.52, l * 0.32],
      [w * 0.52, l * 0.32],
      [-w * 0.52, -l * 0.32],
      [w * 0.52, -l * 0.32],
    ];
    wheelOffsets.forEach(([wx, wz]) => {
      const wh = makeWheel(0.48, 0.34);
      wh.position.set(wx, 0.48, wz);
      root.add(wh);
      wheels.push(wh);
    });
  }

  return { root, kind, wheels, x: 0, z: 0, yaw: 0, speed: 0, hp: kind === 'jeep' ? 360 : kind === 'buggy' ? 240 : 180 };
}

export interface BuiltMapScene {
  group: THREE.Group;
  colliders: WorldCollider[];
  zoneMesh: THREE.Mesh;
  vehicles: VehicleRig[];
  lootMeshes: Array<{ id: string; kind: 'medkit' | 'shield' | 'ammo' | 'rifle'; x: number; z: number; mesh: THREE.Group; picked: boolean }>;
  football: THREE.Mesh;
}

/** Dramatic Golden-Hour Sunset Sky Dome with layered clouds, glowing sun disc & distant mountain silhouettes */
function buildGoldenHourSkyDome(map: PrimeXMapDef, radius: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const sg = ctx.createLinearGradient(0, 0, 0, 256);
  sg.addColorStop(0.0, map.skyTopHex);
  sg.addColorStop(0.32, map.id === 'neo_city' ? '#2c2247' : '#5e4b6e');
  sg.addColorStop(0.5, map.skyBottomHex);
  sg.addColorStop(0.62, map.fogHex);
  sg.addColorStop(1.0, map.id === 'neo_city' ? '#191529' : '#3a2d28');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, 512, 256);

  // Radiant Sun Disc + Atmospheric Corona
  const sunX = 160;
  const sunY = 114;
  const corona = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 85);
  corona.addColorStop(0, 'rgba(255, 246, 214, 0.95)');
  corona.addColorStop(0.18, 'rgba(255, 200, 128, 0.68)');
  corona.addColorStop(0.55, 'rgba(235, 130, 84, 0.2)');
  corona.addColorStop(1, 'rgba(235, 130, 84, 0)');
  ctx.fillStyle = corona;
  ctx.fillRect(0, 0, 512, 256);

  // Soft sunlit cloud bands
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 34; i++) {
    const cx = rand() * 512;
    const cy = 58 + rand() * 68;
    const rw = 26 + rand() * 62;
    const rh = 4 + rand() * 10;
    const cGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rw);
    cGrad.addColorStop(0, i % 2 === 0 ? 'rgba(255, 215, 175, 0.35)' : 'rgba(130, 95, 118, 0.26)');
    cGrad.addColorStop(1, 'rgba(255, 215, 175, 0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant Mountain Range Silhouettes along Horizon
  ctx.fillStyle = map.id === 'neo_city' ? '#1c1830' : '#4a3531';
  ctx.beginPath();
  ctx.moveTo(0, 148);
  for (let x = 0; x <= 512; x += 12) {
    const h = Math.sin(x * 0.045) * 14 + Math.cos(x * 0.11) * 7 + Math.sin(x * 0.019) * 11;
    ctx.lineTo(x, 142 - Math.abs(h));
  }
  ctx.lineTo(512, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;

  return new THREE.Mesh(
    new THREE.SphereGeometry(radius, 32, 20),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false })
  );
}

export function buildMapScene(
  map: PrimeXMapDef,
  textures: PrimeXTexturePack,
  isSoftwareGl: boolean,
  isClash: boolean
): BuiltMapScene {
  const group = new THREE.Group();
  const colliders: WorldCollider[] = [];
  const half = isClash ? 48 : map.size * 0.5;

  // Dramatic Golden-Hour Sky Dome
  group.add(buildGoldenHourSkyDome(map, isClash ? 190 : 340));

  // Rolling Terrain Mesh
  const segs = isSoftwareGl ? 24 : 56;
  const tSize = half * 2.5;
  const terrainGeo = new THREE.PlaneGeometry(tSize, tSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, isClash ? 0 : groundHeightAt(map.id, vx, vz));
  }
  terrainGeo.computeVertexNormals();

  const groundMap =
    map.id === 'neo_city' ? textures.asphaltMap : map.id === 'canyon_outpost' ? textures.sandMap : textures.grassMap;
  const terrainMat = new THREE.MeshStandardMaterial({
    color: map.id === 'neo_city' ? '#3d414c' : '#ffffff',
    map: groundMap,
    roughness: 0.94,
    metalness: 0.03,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = !isSoftwareGl;
  group.add(terrain);

  // Marked Asphalt Tactical Roads
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.roadMarkedMap,
    roughnessMap: textures.asphaltRough,
    roughness: 0.84,
    metalness: 0.05,
  });
  const road1 = new THREE.Mesh(new THREE.PlaneGeometry(11.5, half * 1.92), roadMat);
  road1.rotation.x = -Math.PI / 2;
  road1.position.y = 0.08;
  road1.receiveShadow = !isSoftwareGl;
  group.add(road1);
  const road2 = new THREE.Mesh(new THREE.PlaneGeometry(half * 1.92, 11.5), roadMat);
  road2.rotation.x = -Math.PI / 2;
  road2.rotation.z = Math.PI / 2;
  road2.position.y = 0.09;
  road2.receiveShadow = !isSoftwareGl;
  group.add(road2);

  // Warm Golden-Hour Lighting + Cool Bounce Fill
  const hemi = new THREE.HemisphereLight('#f6b78a', map.groundHex, 0.88);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(map.sunHex, 2.5);
  sun.position.set(-75, 58, 52);
  sun.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 270;
    sun.shadow.camera.left = -95;
    sun.shadow.camera.right = 95;
    sun.shadow.camera.top = 95;
    sun.shadow.camera.bottom = -95;
    sun.shadow.bias = -0.0005;
  }
  group.add(sun);
  const coolRim = new THREE.DirectionalLight('#6da8d8', 0.65);
  coolRim.position.set(60, 35, -60);
  group.add(coolRim);

  // Tactical Compound Materials
  const wallMat = new THREE.MeshStandardMaterial({
    color: map.id === 'neo_city' ? '#333b4a' : map.id === 'canyon_outpost' ? '#b38b66' : '#c8bfb0',
    map: textures.stuccoMap,
    roughnessMap: textures.concreteRough,
    roughness: 0.88,
    metalness: 0.06,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: map.id === 'neo_city' ? '#141926' : '#4a3d35',
    roughness: 0.78,
    metalness: 0.22,
  });
  const recessWinMat = new THREE.MeshStandardMaterial({
    color: map.id === 'neo_city' ? '#ff9d5c' : '#263445',
    emissive: map.id === 'neo_city' ? '#f59e0b' : '#2b3e54',
    emissiveIntensity: map.id === 'neo_city' ? 0.55 : 0.22,
    roughness: 0.14,
    metalness: 0.85,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodCrateMap,
    roughness: 0.82,
    metalness: 0.12,
  });
  const sandbagMat = new THREE.MeshStandardMaterial({ color: '#9c8a6c', roughness: 0.95, metalness: 0.02 });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#272c36', roughness: 0.6, metalness: 0.55 });

  const addCompoundBuilding = (bx: number, bz: number, bw: number, bh: number, bd: number) => {
    const by = isClash ? 0 : groundHeightAt(map.id, bx, bz);
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, by, bz);

    // Main weathered stucco structure
    const body = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), wallMat);
    body.position.y = bh * 0.5;
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = !isSoftwareGl;
    bGroup.add(body);

    // Foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.3, 0.55, bd + 0.3), roofMat);
    plinth.position.y = 0.27;
    bGroup.add(plinth);

    // Parapet roof cap + rooftop AC / antenna prop
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.55, 0.48, bd + 0.55), roofMat);
    roof.position.y = bh + 0.24;
    bGroup.add(roof);
    const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.1), doorMat);
    acUnit.position.set(bw * 0.2, bh + 0.9, bd * 0.18);
    bGroup.add(acUnit);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.8, 6), doorMat);
    antenna.position.set(-bw * 0.25, bh + 1.8, -bd * 0.2);
    bGroup.add(antenna);

    // Recessed windows along front/back walls
    const winCount = Math.max(2, Math.floor(bw / 3.4));
    for (let wi = 0; wi < winCount; wi++) {
      const wx = -bw * 0.36 + (wi / Math.max(1, winCount - 1)) * (bw * 0.72);
      const wy = Math.min(bh - 1.3, 2.8);
      const winF = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.25, 0.12), recessWinMat);
      winF.position.set(wx, wy, bd * 0.5 + 0.02);
      bGroup.add(winF);
      const winB = winF.clone();
      winB.position.z = -bd * 0.5 - 0.02;
      bGroup.add(winB);
    }

    // Recessed doorway + overhang awning
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.35, 0.16), doorMat);
    door.position.set(0, 1.18, bd * 0.5 + 0.04);
    bGroup.add(door);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.0), roofMat);
    awning.position.set(0, 2.55, bd * 0.5 + 0.45);
    awning.rotation.x = 0.2;
    bGroup.add(awning);

    group.add(bGroup);
    colliders.push({
      minX: bx - bw * 0.5 - 0.55,
      maxX: bx + bw * 0.5 + 0.55,
      minZ: bz - bd * 0.5 - 0.55,
      maxZ: bz + bd * 0.5 + 0.55,
      height: bh,
    });
  };

  const addSandbagBarricade = (sx: number, sz: number, rotY: number) => {
    const sy = isClash ? 0 : groundHeightAt(map.id, sx, sz);
    const sg = new THREE.Group();
    sg.position.set(sx, sy, sz);
    sg.rotation.y = rotY;
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.55, 6, 8), sandbagMat);
        bag.rotation.z = Math.PI / 2;
        bag.scale.set(0.82, 1, 1.18);
        bag.position.set(col * 0.92 + (row === 1 ? 0.15 : 0), 0.22 + row * 0.36, 0);
        bag.castShadow = !isSoftwareGl;
        sg.add(bag);
      }
    }
    group.add(sg);
    colliders.push({
      minX: sx - 1.5,
      maxX: sx + 1.5,
      minZ: sz - 0.65,
      maxZ: sz + 0.65,
      height: 0.9,
    });
  };

  if (isClash) {
    addCompoundBuilding(-16, 0, 7.5, 4.8, 11.5);
    addCompoundBuilding(16, 0, 7.5, 4.8, 11.5);
    addCompoundBuilding(0, -14, 12, 4.2, 5.2);
    addCompoundBuilding(0, 14, 12, 4.2, 5.2);
    [[-8, -8], [8, -8], [-8, 8], [8, 8]].forEach(([cx, cz]) => {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.7, 2.0), woodMat);
      crate.position.set(cx, 0.85, cz);
      crate.castShadow = !isSoftwareGl;
      group.add(crate);
      colliders.push({ minX: cx - 1.7, maxX: cx + 1.7, minZ: cz - 1.4, maxZ: cz + 1.4, height: 1.7 });
    });
  } else {
    for (let i = 0; i < map.buildingCount; i++) {
      const ang = (i / map.buildingCount) * Math.PI * 2 + 0.28;
      const rad = 28 + (i % 3) * 24 + ((i * 7) % 14);
      const bx = Math.cos(ang) * rad;
      const bz = Math.sin(ang) * rad;
      const bw = 9 + (i % 3) * 4;
      const bd = 8 + ((i + 1) % 3) * 3.5;
      const bh = map.id === 'neo_city' ? 12 + (i % 4) * 7 : 5.5 + (i % 3) * 3.2;
      addCompoundBuilding(bx, bz, bw, bh, bd);
    }

    // Wooden Ammo Crates + Sandbag cover lines near central plaza
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const r = 13 + (i % 2) * 5;
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      if (i % 2 === 0) {
        addSandbagBarricade(cx, cz, ang + Math.PI / 2);
      } else {
        const cy = groundHeightAt(map.id, cx, cz);
        const box = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 1.75), woodMat);
        box.position.set(cx, cy + 0.75, cz);
        box.castShadow = !isSoftwareGl;
        group.add(box);
        colliders.push({ minX: cx - 1.6, maxX: cx + 1.6, minZ: cz - 1.25, maxZ: cz + 1.25, height: 1.5 });
      }
    }
  }

  // Realistic MULTI-CLUSTERED ORGANIC FOLIAGE TREES (NO single green cones!)
  const treeCount = isClash ? 0 : isSoftwareGl ? 28 : 56;
  if (treeCount > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.36, 4.2, 8);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: map.id === 'canyon_outpost' ? '#6e523a' : '#574130',
      map: textures.barkMap,
      roughness: 0.94,
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const branchCount = treeCount * 4;
    const leafGeo = new THREE.IcosahedronGeometry(1.45, 1);
    const leafMatDark = new THREE.MeshStandardMaterial({
      color: map.id === 'canyon_outpost' ? '#8c6e4b' : '#2d4728',
      map: textures.foliageMap,
      roughness: 0.88,
    });
    const leafMatMid = new THREE.MeshStandardMaterial({
      color: map.id === 'canyon_outpost' ? '#a68259' : '#436334',
      map: textures.foliageMap,
      roughness: 0.86,
    });

    const clusterA = new THREE.InstancedMesh(leafGeo, leafMatDark, Math.ceil(branchCount / 2));
    const clusterB = new THREE.InstancedMesh(leafGeo, leafMatMid, Math.ceil(branchCount / 2));

    const dummy = new THREE.Object3D();
    let idxA = 0;
    let idxB = 0;
    for (let i = 0; i < treeCount; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const r = 20 + ((i * 19.7) % (half - 24));
      const tx = Math.cos(ang) * r;
      const tz = Math.sin(ang) * r;
      const ty = groundHeightAt(map.id, tx, tz);
      const sc = 0.82 + (i % 5) * 0.14;

      if (map.id !== 'canyon_outpost') {
        dummy.position.set(tx, ty + 2.0 * sc, tz);
        dummy.scale.set(sc, sc * 1.1, sc);
        dummy.rotation.set(0.04 * ((i % 3) - 1), ang, 0.04 * (((i + 1) % 3) - 1));
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
      }

      // 4 irregular overlapping organic foliage puffs per tree (or boulder cluster in canyon)
      const puffs: Array<[number, number, number, number]> =
        map.id === 'canyon_outpost'
          ? [
              [0, 1.0, 0, 1.55],
              [1.3, 0.65, 0.8, 1.05],
              [-1.1, 0.55, -0.9, 0.95],
              [0.4, 1.65, -0.3, 0.88],
            ]
          : [
              [0, 4.9, 0, 1.38],
              [1.05, 4.05, 0.65, 1.12],
              [-0.95, 4.2, -0.6, 1.16],
              [0.2, 3.85, -1.0, 1.02],
            ];
      puffs.forEach(([ox, oy, oz, psc], pi) => {
        dummy.position.set(tx + ox * sc, ty + oy * sc, tz + oz * sc);
        dummy.scale.set(sc * psc * (0.92 + (pi % 2) * 0.16), sc * psc * 0.78, sc * psc);
        dummy.rotation.set(pi * 0.7, ang + pi, 0.3);
        dummy.updateMatrix();
        if (pi % 2 === 0 && idxA < clusterA.count) clusterA.setMatrixAt(idxA++, dummy.matrix);
        else if (idxB < clusterB.count) clusterB.setMatrixAt(idxB++, dummy.matrix);
      });
    }
    trunks.computeBoundingSphere();
    clusterA.computeBoundingSphere();
    clusterB.computeBoundingSphere();
    group.add(clusterA, clusterB);
    if (map.id !== 'canyon_outpost') group.add(trunks);
  }

  // Drivable Contoured 3D Vehicles
  const vehicles: VehicleRig[] = [];
  if (!isClash) {
    const specs: Array<{ kind: VehicleKind; x: number; z: number; yaw: number }> = [
      { kind: 'jeep', x: 9, z: 16, yaw: Math.PI * 0.25 },
      { kind: 'buggy', x: -18, z: -12, yaw: -0.7 },
      { kind: 'bike', x: 16, z: -19, yaw: 1.4 },
    ];
    specs.forEach((sp) => {
      const v = buildVehicleRig(sp.kind, textures);
      v.x = sp.x;
      v.z = sp.z;
      v.yaw = sp.yaw;
      v.root.position.set(sp.x, groundHeightAt(map.id, sp.x, sp.z), sp.z);
      v.root.rotation.y = sp.yaw;
      group.add(v.root);
      vehicles.push(v);
    });
  }

  // Loot Crates (wooden ammo style + glowing trim ring)
  const lootMeshes: BuiltMapScene['lootMeshes'] = [];
  const lootKinds: Array<'medkit' | 'shield' | 'ammo' | 'rifle'> = ['medkit', 'shield', 'ammo', 'rifle'];
  const lootCount = isClash ? 4 : 18;
  for (let i = 0; i < lootCount; i++) {
    const kind = lootKinds[i % lootKinds.length];
    const ang = (i / lootCount) * Math.PI * 2 + 0.5;
    const rad = isClash ? 12 : 11 + (i % 4) * 14;
    const lx = Math.cos(ang) * rad;
    const lz = Math.sin(ang) * rad;
    const ly = isClash ? 0 : groundHeightAt(map.id, lx, lz);
    const lGroup = new THREE.Group();
    const color =
      kind === 'medkit' ? '#10b981' : kind === 'shield' ? '#38bdf8' : kind === 'ammo' ? '#f59e0b' : '#f43f5e';
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.52, 0.85),
      new THREE.MeshStandardMaterial({ map: textures.woodCrateMap, roughness: 0.65, metalness: 0.2 })
    );
    crate.position.y = 0.32;
    lGroup.add(crate);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.035, 8, 22),
      new THREE.MeshBasicMaterial({ color })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.08;
    lGroup.add(halo);
    lGroup.position.set(lx, ly, lz);
    group.add(lGroup);
    lootMeshes.push({ id: `loot-${i}`, kind, x: lx, z: lz, mesh: lGroup, picked: false });
  }

  // Kickable Energy Football (Spawn Island)
  const football = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.55, 2),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#f59e0b', emissiveIntensity: 0.55, roughness: 0.28 })
  );
  football.position.set(3.2, groundHeightAt(map.id, 3.2, 5.0) + 0.55, 5.0);
  group.add(football);

  // Shrinking Safe Zone Cylinder
  const zoneMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 58, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  zoneMesh.position.y = 28;
  zoneMesh.scale.set(isClash ? 44 : half * 0.95, 1, isClash ? 44 : half * 0.95);
  group.add(zoneMesh);

  return { group, colliders, zoneMesh, vehicles, lootMeshes, football };
}
