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
  renderer.toneMappingExposure = 1.08;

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
    return (Math.sin(x * 0.03) * Math.cos(z * 0.03) * 0.35) * flatFactor;
  }
  if (mapId === 'canyon_outpost') {
    return (Math.sin(x * 0.045) * 1.4 + Math.cos(z * 0.038) * 1.2 + Math.sin((x + z) * 0.02) * 1.1) * flatFactor;
  }
  // Prime Island gentle rolling coastal hills
  return (Math.sin(x * 0.035) * 1.1 + Math.cos(z * 0.042) * 0.9 + Math.sin(distCenter * 0.03) * 0.6) * flatFactor;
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
): { group: THREE.Group; muzzle: THREE.Object3D; flash: THREE.Mesh } {
  const group = new THREE.Group();
  const skin = weapon.skins.find((s) => s.id === skinId) || weapon.skins[0];
  const bodyMat = new THREE.MeshStandardMaterial({
    color: skin.primaryHex,
    map: textures.metalMap,
    roughnessMap: textures.metalRough,
    roughness: 0.42,
    metalness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: skin.trimHex,
    roughness: 0.35,
    metalness: 0.85,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: skin.glowHex,
    emissive: skin.glowHex,
    emissiveIntensity: 0.6 + evoLevel * 0.55,
    roughness: 0.25,
    metalness: 0.3,
  });

  if (weapon.class === 'MELEE') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 8), trimMat);
    hilt.rotation.x = Math.PI / 2;
    group.add(hilt);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.05), glowMat);
    guard.position.z = 0.13;
    group.add(guard);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.06, 0.92), bodyMat);
    blade.position.z = 0.6;
    group.add(blade);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.015, 0.9), glowMat);
    edge.position.set(0, -0.026, 0.6);
    group.add(edge);
  } else {
    const isSr = weapon.class === 'SR';
    const isSmg = weapon.class === 'SMG';
    const isSg = weapon.class === 'SG';
    const recLen = isSr ? 0.56 : isSmg ? 0.36 : isSg ? 0.48 : 0.46;

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, recLen), bodyMat);
    receiver.position.set(0, 0.02, 0.12);
    receiver.castShadow = true;
    group.add(receiver);

    const barrelLen = isSr ? 0.58 : isSmg ? 0.22 : isSg ? 0.42 : 0.36;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, barrelLen, 8), trimMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.035, 0.12 + recLen * 0.5 + barrelLen * 0.45);
    group.add(barrel);

    // Stock
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.095, 0.22), bodyMat);
    stock.position.set(0, 0.01, -0.18);
    group.add(stock);

    // Magazine
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.045, isSmg ? 0.19 : 0.16, 0.065), trimMat);
    mag.position.set(0, -0.1, 0.18);
    mag.rotation.x = isSmg ? 0.05 : 0.22;
    group.add(mag);

    // Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.11, 0.05), bodyMat);
    grip.position.set(0, -0.07, -0.02);
    grip.rotation.x = -0.25;
    group.add(grip);

    // Rail & Scope
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, recLen * 0.72), glowMat);
    rail.position.set(0, 0.085, 0.12);
    group.add(rail);
    if (isSr || weapon.class === 'AR') {
      const scopeLen = isSr ? 0.28 : 0.14;
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, scopeLen, 10), trimMat);
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0, 0.12, 0.11);
      group.add(scope);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.026, 10), glowMat);
      lens.position.set(0, 0.12, 0.11 + scopeLen * 0.5 + 0.002);
      group.add(lens);
    }

    // Evo Lv.2/3 floating trim strips
    if (evoLevel >= 2) {
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.025, recLen * 0.75), glowMat);
      sideL.position.set(0.048, 0.02, 0.16);
      group.add(sideL);
      const sideR = sideL.clone();
      sideR.position.x = -0.048;
      group.add(sideR);
    }
    if (evoLevel >= 3) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 4), glowMat);
      fin.rotation.x = -Math.PI / 2;
      fin.position.set(0, 0.055, 0.12 + recLen * 0.5);
      group.add(fin);
    }
  }

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.035, weapon.class === 'SR' ? 0.96 : weapon.class === 'MELEE' ? 0.9 : 0.74);
  group.add(muzzle);

  const flashMat = new THREE.MeshBasicMaterial({
    color: '#fef08a',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashMat);
  flash.position.copy(muzzle.position);
  flash.scale.set(0.8, 0.8, 1.8);
  group.add(flash);

  return { group, muzzle, flash };
}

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

  const skinMat = new THREE.MeshStandardMaterial({ color: hero.skinTone, roughness: 0.62, metalness: 0.04 });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: jk.id === 'jk_default' ? hero.secondaryHex : jk.primaryHex,
    map: textures.fabricMap,
    roughness: 0.68,
    metalness: 0.18,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: jk.id === 'jk_default' ? hero.accentHex : jk.accentHex,
    emissive: jk.id === 'jk_default' ? hero.accentHex : jk.accentHex,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.6,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pt.primaryHex,
    map: textures.fabricMap,
    roughness: 0.72,
    metalness: 0.12,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: bt.primaryHex,
    roughness: 0.55,
    metalness: 0.3,
  });
  const bootTrimMat = new THREE.MeshStandardMaterial({
    color: bt.accentHex,
    emissive: bt.id === 'bt_neon' ? bt.accentHex : '#000000',
    emissiveIntensity: bt.id === 'bt_neon' ? 0.9 : 0,
    roughness: 0.35,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    map: textures.metalMap,
    roughnessMap: textures.metalRough,
    roughness: 0.45,
    metalness: 0.68,
  });

  // Soft Ground Contact Shadow
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({ map: textures.contactShadowMap, transparent: true, depthWrite: false, opacity: 0.65 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.018;
  root.add(shadowDisc);

  // Subtle Hero/Evo Pedestal Aura Ring
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.54, 32),
    new THREE.MeshBasicMaterial({
      color: hero.accentHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: evoLevel >= 3 ? 0.55 : 0.28,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.025;
  root.add(auraRing);

  // Legs (pivot at hip Y = 0.94)
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.145, 0.94, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.46, 0.2), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    leg.add(thigh);
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.07), armorMat);
    knee.position.set(0, -0.42, 0.1);
    leg.add(knee);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.34, 0.18), pantsMat);
    shin.position.y = -0.61;
    shin.castShadow = true;
    leg.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.3), bootMat);
    boot.position.set(0, -0.86, 0.05);
    boot.castShadow = true;
    leg.add(boot);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.32), bootTrimMat);
    sole.position.set(0, -0.92, 0.05);
    leg.add(sole);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // Pelvis / Belt
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.26), pantsMat);
  pelvis.position.y = 0.96;
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.065, 0.29), armorMat);
  belt.position.y = 1.04;
  bodyGroup.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.04), accentMat);
  buckle.position.set(0, 1.04, 0.155);
  bodyGroup.add(buckle);

  // Torso (Armored Tactical Jacket / Trench Coat)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.52, 0.28), jacketMat);
  torso.position.y = 1.32;
  torso.castShadow = true;
  bodyGroup.add(torso);
  // Chest armor rig
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.32), armorMat);
  chestPlate.position.y = 1.36;
  chestPlate.castShadow = true;
  bodyGroup.add(chestPlate);
  // Glowing tactical core strip
  const coreStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.04), accentMat);
  coreStrip.position.set(0, 1.36, 0.165);
  bodyGroup.add(coreStrip);
  // Coat tail (for trench / samurai / arctic silhouettes)
  if (hero.outfitStyle === 'trench' || jk.id === 'jk_cyber' || hero.outfitStyle === 'samurai') {
    const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.05), jacketMat);
    skirtL.position.set(-0.14, 0.88, -0.14);
    skirtL.rotation.x = 0.12;
    bodyGroup.add(skirtL);
    const skirtR = skirtL.clone();
    skirtR.position.x = 0.14;
    bodyGroup.add(skirtR);
    const trimBand = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.03, 0.06), accentMat);
    trimBand.position.set(0, 0.72, -0.16);
    bodyGroup.add(trimBand);
  }
  // Collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.1, 12), jacketMat);
  collar.position.y = 1.59;
  bodyGroup.add(collar);

  // Shoulder Pauldrons
  [-1, 1].forEach((side) => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.28), armorMat);
    pad.position.set(side * 0.31, 1.53, 0);
    pad.rotation.z = side * -0.18;
    bodyGroup.add(pad);
    const padTrim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.24), accentMat);
    padTrim.position.set(side * 0.31, 1.59, 0);
    padTrim.rotation.z = side * -0.18;
    bodyGroup.add(padTrim);
  });

  // Backpack
  const packGroup = new THREE.Group();
  packGroup.position.set(0, 1.33, -0.22);
  const packMat = new THREE.MeshStandardMaterial({ color: bp.primaryHex, roughness: 0.45, metalness: 0.55 });
  const packAccent = new THREE.MeshStandardMaterial({
    color: bp.accentHex,
    emissive: bp.accentHex,
    emissiveIntensity: bp.id === 'bp_wings' ? 0.95 : 0.35,
    roughness: 0.3,
  });
  const packBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.16), packMat);
  packBox.castShadow = true;
  packGroup.add(packBox);
  if (bp.id === 'bp_wings') {
    [-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.2), packAccent);
      wing.position.set(side * 0.24, 0.14, -0.06);
      wing.rotation.z = side * -0.45;
      packGroup.add(wing);
    });
  } else if (bp.id === 'bp_katana') {
    [-1, 1].forEach((side) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.85, 0.05), packAccent);
      blade.position.set(side * 0.08, 0.2, -0.09);
      blade.rotation.z = side * 0.55;
      packGroup.add(blade);
    });
  } else {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.04), packAccent);
    strip.position.set(0, 0.08, -0.085);
    packGroup.add(strip);
  }
  bodyGroup.add(packGroup);

  // Head + Hair/Helmet/Mask + Visor
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.12, 10), skinMat);
  neck.position.y = 0.0;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), skinMat);
  head.position.y = 0.17;
  head.castShadow = true;
  headGroup.add(head);

  // Eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  [-0.06, 0.06].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.01), eyeMat);
    eye.position.set(ex, 0.19, 0.132);
    headGroup.add(eye);
  });

  // Headgear / Hair
  const hairMat = new THREE.MeshStandardMaterial({
    color: hg.id === 'hg_default' ? hero.hairColor : hg.primaryHex,
    roughness: hg.id === 'hg_samurai' ? 0.32 : 0.78,
    metalness: hg.id === 'hg_samurai' ? 0.75 : 0.08,
  });
  const hgAccent = new THREE.MeshStandardMaterial({
    color: hg.accentHex,
    emissive: hg.accentHex,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });

  if (hg.id === 'hg_samurai' || hero.helmetStyle === 'samurai') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.168, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    dome.position.y = 0.22;
    headGroup.add(dome);
    const crestL = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.2, 4), hgAccent);
    crestL.position.set(-0.08, 0.35, 0.12);
    crestL.rotation.set(0.3, 0, 0.45);
    headGroup.add(crestL);
    const crestR = crestL.clone();
    crestR.position.x = 0.08;
    crestR.rotation.z = -0.45;
    headGroup.add(crestR);
  } else if (hg.id === 'hg_arctic' || hero.helmetStyle === 'hood') {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.34, 0.32), hairMat);
    hood.position.set(0, 0.19, -0.02);
    headGroup.add(hood);
  } else {
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.11, 0.285), hairMat);
    hairTop.position.set(0, 0.305, -0.01);
    headGroup.add(hairTop);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.08), hairMat);
    hairBack.position.set(0, 0.2, -0.13);
    headGroup.add(hairBack);
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.08), hairMat);
    bangs.position.set(0, 0.27, 0.12);
    bangs.rotation.x = 0.35;
    headGroup.add(bangs);
  }

  // Tactical Mask
  if (hg.id === 'hg_phantom' || hero.helmetStyle === 'mask') {
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.115, 0.14), armorMat);
    mask.position.set(0, 0.09, 0.09);
    headGroup.add(mask);
    const maskGlow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.02), hgAccent);
    maskGlow.position.set(0, 0.095, 0.162);
    headGroup.add(maskGlow);
  }

  // Visor / Shades
  if (vs.id !== 'vs_none' || hero.helmetStyle === 'visor') {
    const visorMat = new THREE.MeshStandardMaterial({
      color: vs.primaryHex === '#0f172a' ? hero.accentHex : vs.primaryHex,
      emissive: vs.accentHex,
      emissiveIntensity: 0.72,
      roughness: 0.12,
      metalness: 0.85,
    });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.078, 0.06), visorMat);
    visor.position.set(0, 0.195, 0.132);
    headGroup.add(visor);
  }
  bodyGroup.add(headGroup);

  // Arms
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.32, 1.5, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.15), jacketMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    arm.add(upper);
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.13), armorMat);
    forearm.position.set(0, -0.37, 0.04);
    forearm.rotation.x = -0.25;
    arm.add(forearm);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), skinMat);
    hand.position.set(0, -0.52, 0.09);
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Attach multi-part weapon to right hand
  const builtWeapon = buildWeaponMesh(weapon, weaponSkinId, evoLevel, textures);
  builtWeapon.group.position.set(0.02, -0.49, 0.16);
  builtWeapon.group.rotation.x = 0.28;
  rightArm.add(builtWeapon.group);
  // Default tactical aim pose
  rightArm.rotation.x = -1.18;
  rightArm.rotation.y = 0.1;
  leftArm.rotation.x = -0.92;
  leftArm.rotation.z = -0.28;
  bodyGroup.add(leftArm, rightArm);

  // Sky-Drop Parachute Canopy (hidden unless gliding)
  const parachuteGroup = new THREE.Group();
  parachuteGroup.position.y = 2.6;
  parachuteGroup.visible = false;
  const canopyMat = new THREE.MeshStandardMaterial({
    color: pc.primaryHex,
    roughness: 0.55,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(2.3, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
    canopyMat
  );
  canopy.scale.set(1.3, 0.55, 0.85);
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
    parachuteGroup,
    auraRing,
    phase: Math.random() * Math.PI * 2,
    update: (dt, opts) => {
      rig.phase += dt * (opts.moveSpeed > 0.3 ? 10.5 : 2.1);
      const runAmp = Math.min(1, opts.moveSpeed / 8);

      // Idle breathing + run bounce
      bodyGroup.position.y =
        (opts.crouching ? -0.28 : 0) +
        (runAmp > 0.1 ? Math.abs(Math.sin(rig.phase)) * 0.09 * runAmp : Math.sin(rig.phase) * 0.022);

      // Leg stride
      leftLeg.rotation.x = Math.sin(rig.phase) * 0.72 * runAmp;
      rightLeg.rotation.x = -Math.sin(rig.phase) * 0.72 * runAmp;

      // Weapon arm aim + firing recoil
      const recoil = opts.firing ? Math.sin(rig.phase * 4.5) * 0.11 : 0;
      rightArm.rotation.x = -1.16 + recoil + (opts.crouching ? 0.08 : 0);
      leftArm.rotation.x = -0.92 + Math.sin(rig.phase) * 0.18 * runAmp;
      leftArm.rotation.z = -0.26;

      // Muzzle flash
      const flashMat = rig.muzzleFlash.material as THREE.MeshBasicMaterial;
      if (opts.firing && weapon.class !== 'MELEE') {
        flashMat.opacity = 0.85;
        rig.muzzleFlash.rotation.z += dt * 40;
      } else {
        flashMat.opacity = Math.max(0, flashMat.opacity - dt * 14);
      }

      // Parachute
      rig.parachuteGroup.visible = opts.gliding;
      if (opts.gliding) {
        bodyGroup.rotation.x = 0.25;
        leftLeg.rotation.x = 0.4;
        rightLeg.rotation.x = 0.2;
      } else {
        bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, runAmp * 0.14, Math.min(1, dt * 8));
      }

      // Subtle aura ring pulse
      auraRing.rotation.z += dt * 0.45;
    },
  };

  return rig;
}

export function buildPetRig(pet: PrimeXPetDef): { root: THREE.Group; update: (t: number) => void } {
  const root = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({ color: pet.primaryHex, roughness: 0.45, metalness: 0.2 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: pet.accentHex,
    emissive: pet.accentHex,
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.5,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: pet.eyeHex });

  const body = new THREE.Mesh(
    pet.kind === 'panda' ? new THREE.SphereGeometry(0.24, 14, 12) : new THREE.BoxGeometry(0.28, 0.24, 0.36),
    mainMat
  );
  body.position.y = 0.5;
  body.castShadow = true;
  root.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), mainMat);
  head.position.set(0, 0.68, 0.14);
  root.add(head);

  [-0.06, 0.06].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), eyeMat);
    eye.position.set(ex, 0.7, 0.255);
    root.add(eye);
  });

  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.18), accentMat);
  leftWing.position.set(-0.26, 0.58, -0.02);
  const rightWing = leftWing.clone();
  rightWing.position.x = 0.26;

  if (pet.kind === 'dragon' || pet.kind === 'falcon') {
    root.add(leftWing, rightWing);
  } else {
    // Ears / tails
    [-0.08, 0.08].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 4), accentMat);
      ear.position.set(ex, 0.83, 0.12);
      root.add(ear);
    });
  }

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.28), accentMat);
  tail.position.set(0, 0.48, -0.28);
  tail.rotation.x = 0.35;
  root.add(tail);

  return {
    root,
    update: (t: number) => {
      const isFly = pet.kind === 'dragon' || pet.kind === 'falcon';
      root.position.y = isFly ? 0.55 + Math.sin(t * 3.1) * 0.14 : Math.abs(Math.sin(t * 2.2)) * 0.08;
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
  wheels: THREE.Mesh[];
  x: number;
  z: number;
  yaw: number;
  speed: number;
  hp: number;
}

export function buildVehicleRig(kind: VehicleKind, textures: PrimeXTexturePack): VehicleRig {
  const root = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const bodyColor = kind === 'jeep' ? '#365314' : kind === 'buggy' ? '#d97706' : '#0f172a';
  const accentColor = kind === 'jeep' ? '#f59e0b' : kind === 'buggy' ? '#18181b' : '#22d3ee';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    map: textures.metalMap,
    roughnessMap: textures.metalRough,
    roughness: 0.42,
    metalness: 0.58,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.35, metalness: 0.72 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.88, metalness: 0.05 });
  const lightMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });

  if (kind === 'bike') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 2.0), bodyMat);
    frame.position.y = 0.78;
    frame.castShadow = true;
    root.add(frame);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 1.5), new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
    glow.position.y = 0.76;
    root.add(glow);
    [-0.78, 0.78].forEach((wz) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 14), tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.42, wz);
      root.add(w);
      wheels.push(w);
    });
  } else {
    const w = kind === 'jeep' ? 2.1 : 1.9;
    const l = kind === 'jeep' ? 4.0 : 3.4;
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(w, 0.72, l), bodyMat);
    chassis.position.y = 0.85;
    chassis.castShadow = true;
    root.add(chassis);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, kind === 'jeep' ? 0.78 : 0.55, l * 0.5), trimMat);
    cab.position.set(0, 1.56, -0.2);
    cab.castShadow = true;
    root.add(cab);
    const wind = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.82, 0.42, 0.08),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.12, metalness: 0.9, opacity: 0.75, transparent: true })
    );
    wind.position.set(0, 1.55, l * 0.24);
    root.add(wind);
    [-0.62, 0.62].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), lightMat);
      hl.position.set(hx, 0.92, l * 0.5 + 0.02);
      root.add(hl);
    });
    const wheelOffsets: Array<[number, number]> = [
      [-w * 0.52, l * 0.34],
      [w * 0.52, l * 0.34],
      [-w * 0.52, -l * 0.34],
      [w * 0.52, -l * 0.34],
    ];
    wheelOffsets.forEach(([wx, wz]) => {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 14), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, 0.46, wz);
      root.add(tire);
      wheels.push(tire);
    });
  }

  return { root, kind, wheels, x: 0, z: 0, yaw: 0, speed: 0, hp: kind === 'jeep' ? 360 : kind === 'buggy' ? 240 : 180 };
}

export interface WorldCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface BuiltMapScene {
  group: THREE.Group;
  colliders: WorldCollider[];
  zoneMesh: THREE.Mesh;
  vehicles: VehicleRig[];
  lootMeshes: Array<{ id: string; kind: 'medkit' | 'shield' | 'ammo' | 'rifle'; x: number; z: number; mesh: THREE.Group; picked: boolean }>;
  football: THREE.Mesh;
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

  // Sky Gradient Dome
  const skyGeo = new THREE.SphereGeometry(isClash ? 180 : 320, 20, 14);
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 16;
  skyCanvas.height = 128;
  const sCtx = skyCanvas.getContext('2d')!;
  const sg = sCtx.createLinearGradient(0, 0, 0, 128);
  sg.addColorStop(0, map.skyTopHex);
  sg.addColorStop(0.55, map.skyBottomHex);
  sg.addColorStop(1, map.fogHex);
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, 16, 128);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyMesh = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false }));
  group.add(skyMesh);

  // Terrain mesh
  const segs = isSoftwareGl ? 24 : 52;
  const tSize = half * 2.4;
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
    color: map.id === 'neo_city' ? '#404859' : '#ffffff',
    map: groundMap,
    roughness: 0.92,
    metalness: 0.04,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = !isSoftwareGl;
  group.add(terrain);

  // Cross Roads
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltMap,
    roughnessMap: textures.asphaltRough,
    roughness: 0.85,
    metalness: 0.05,
  });
  const road1 = new THREE.Mesh(new THREE.PlaneGeometry(11, half * 1.9), roadMat);
  road1.rotation.x = -Math.PI / 2;
  road1.position.y = 0.08;
  road1.receiveShadow = !isSoftwareGl;
  group.add(road1);
  const road2 = new THREE.Mesh(new THREE.PlaneGeometry(half * 1.9, 11), roadMat);
  road2.rotation.x = -Math.PI / 2;
  road2.position.y = 0.09;
  road2.receiveShadow = !isSoftwareGl;
  group.add(road2);

  // Lighting
  const hemi = new THREE.HemisphereLight(map.skyBottomHex, map.groundHex, 0.85);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(map.sunHex, 2.2);
  sun.position.set(60, 95, 45);
  sun.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 260;
    sun.shadow.camera.left = -90;
    sun.shadow.camera.right = 90;
    sun.shadow.camera.top = 90;
    sun.shadow.camera.bottom = -90;
    sun.shadow.bias = -0.0005;
  }
  group.add(sun);
  const rim = new THREE.DirectionalLight(map.accentHex, 0.55);
  rim.position.set(-55, 40, -60);
  group.add(rim);

  // Multi-part Buildings & Cover Compounds
  const concMat = new THREE.MeshStandardMaterial({
    color: map.id === 'neo_city' ? '#2c3648' : map.id === 'canyon_outpost' ? '#9c7858' : '#cbd5e1',
    map: textures.concreteMap,
    roughnessMap: textures.concreteRough,
    roughness: 0.82,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: map.id === 'neo_city' ? '#0f172a' : '#475569',
    roughness: 0.72,
    metalness: 0.25,
  });
  const winMat = new THREE.MeshStandardMaterial({
    color: map.id === 'neo_city' ? map.accentHex : '#38bdf8',
    emissive: map.id === 'neo_city' ? map.accentHex : '#0284c7',
    emissiveIntensity: map.id === 'neo_city' ? 0.65 : 0.15,
    roughness: 0.2,
    metalness: 0.8,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    color: '#78350f',
    roughness: 0.8,
    metalness: 0.15,
  });

  const addBuilding = (bx: number, bz: number, bw: number, bh: number, bd: number) => {
    const by = isClash ? 0 : groundHeightAt(map.id, bx, bz);
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, by, bz);

    const base = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), concMat);
    base.position.y = bh * 0.5;
    base.castShadow = !isSoftwareGl;
    base.receiveShadow = !isSoftwareGl;
    bGroup.add(base);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.5, 0.55, bd + 0.5), roofMat);
    roof.position.y = bh + 0.25;
    bGroup.add(roof);

    // Parapet band / neon trim
    const band = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.25, 0.22, bd + 0.25), winMat);
    band.position.y = bh * 0.68;
    bGroup.add(band);

    group.add(bGroup);
    colliders.push({
      minX: bx - bw * 0.5 - 0.55,
      maxX: bx + bw * 0.5 + 0.55,
      minZ: bz - bd * 0.5 - 0.55,
      maxZ: bz + bd * 0.5 + 0.55,
      height: bh,
    });
  };

  if (isClash) {
    // Symmetric 4v4 Clash tactical arena layout
    addBuilding(-16, 0, 7, 4.5, 11);
    addBuilding(16, 0, 7, 4.5, 11);
    addBuilding(0, -14, 12, 3.8, 5);
    addBuilding(0, 14, 12, 3.8, 5);
    [[-8, -8], [8, -8], [-8, 8], [8, 8]].forEach(([cx, cz]) => {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(3, 1.8, 2.2), crateMat);
      crate.position.set(cx, 0.9, cz);
      crate.castShadow = !isSoftwareGl;
      group.add(crate);
      colliders.push({ minX: cx - 1.9, maxX: cx + 1.9, minZ: cz - 1.5, maxZ: cz + 1.5, height: 1.8 });
    });
  } else {
    // Deterministic outer compounds around central plaza
    for (let i = 0; i < map.buildingCount; i++) {
      const ang = (i / map.buildingCount) * Math.PI * 2 + 0.28;
      const rad = 28 + (i % 3) * 24 + ((i * 7) % 14);
      const bx = Math.cos(ang) * rad;
      const bz = Math.sin(ang) * rad;
      const bw = 9 + (i % 3) * 4;
      const bd = 8 + ((i + 1) % 3) * 3.5;
      const bh = map.id === 'neo_city' ? 12 + (i % 4) * 7 : 5.5 + (i % 3) * 3;
      addBuilding(bx, bz, bw, bh, bd);
    }

    // Cover crates near spawn/plaza
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const r = 13 + (i % 2) * 5;
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      const cy = groundHeightAt(map.id, cx, cz);
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 1.8), crateMat);
      box.position.set(cx, cy + 0.75, cz);
      box.castShadow = !isSoftwareGl;
      group.add(box);
      colliders.push({ minX: cx - 1.7, maxX: cx + 1.7, minZ: cz - 1.3, maxZ: cz + 1.3, height: 1.5 });
    }
  }

  // Instanced Pine Trees / Desert Mesas (>20 repeated props = InstancedMesh)
  const treeCount = isClash ? 0 : isSoftwareGl ? 32 : 72;
  if (treeCount > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.92 });
    const leafGeo =
      map.id === 'canyon_outpost' ? new THREE.DodecahedronGeometry(2.1, 0) : new THREE.ConeGeometry(2.1, 5.2, 7);
    const leafMat = new THREE.MeshStandardMaterial({
      color: map.id === 'canyon_outpost' ? '#a07855' : map.id === 'neo_city' ? '#1e4d3f' : '#2d5a3c',
      roughness: 0.85,
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, treeCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeCount; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const r = 19 + ((i * 19.7) % (half - 24));
      const tx = Math.cos(ang) * r;
      const tz = Math.sin(ang) * r;
      const ty = groundHeightAt(map.id, tx, tz);
      const sc = 0.8 + (i % 5) * 0.14;
      dummy.position.set(tx, ty + 1.4 * sc, tz);
      dummy.scale.setScalar(sc);
      dummy.rotation.y = ang;
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(tx, ty + (map.id === 'canyon_outpost' ? 1.2 : 4.2) * sc, tz);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
    }
    trunks.computeBoundingSphere();
    leaves.computeBoundingSphere();
    group.add(leaves);
    if (map.id !== 'canyon_outpost') group.add(trunks);
  }

  // Drivable 3D Vehicles (BR & Training)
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

  // Loot Crates (Glowing pickups)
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
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.55, 0.9),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.35 })
    );
    box.position.y = 0.38;
    lGroup.add(box);
    lGroup.position.set(lx, ly, lz);
    group.add(lGroup);
    lootMeshes.push({ id: `loot-${i}`, kind, x: lx, z: lz, mesh: lGroup, picked: false });
  }

  // Glowing Energy Football for Spawn Island warm-up
  const football = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.55, 1),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#06b6d4', emissiveIntensity: 0.6, roughness: 0.3 })
  );
  football.position.set(3.2, groundHeightAt(map.id, 3.2, 5.0) + 0.55, 5.0);
  group.add(football);

  // Shrinking Safe Zone Cylinder
  const zoneMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 55, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  zoneMesh.position.y = 26;
  zoneMesh.scale.set(isClash ? 44 : half * 0.95, 1, isClash ? 44 : half * 0.95);
  group.add(zoneMesh);

  return { group, colliders, zoneMesh, vehicles, lootMeshes, football };
}
