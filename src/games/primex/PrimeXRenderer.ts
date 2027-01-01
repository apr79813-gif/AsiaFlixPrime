import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  PrimeXHeroDef,
  PrimeXMapDef,
  PrimeXMapId,
  PrimeXPetDef,
  PrimeXVaultSlot,
  PrimeXWeaponDef,
  getVaultItemById,
  normalizeMapId,
} from './primeXCatalog';
import { PrimeXTexturePack, createHumanFaceTexture } from './primeXTextures';
import type { PrimeXGraphicsPreset } from '../../services/arcadeService';

export interface LoadedSoldierTemplate {
  url: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  clips: {
    idle?: THREE.AnimationClip;
    walk?: THREE.AnimationClip;
    run?: THREE.AnimationClip;
    jump?: THREE.AnimationClip;
    crouch?: THREE.AnimationClip;
  };
  height: number;
  scaleFactor: number;
  minYOffset: number;
}

const SOLDIER_MODEL_URLS = [
  '/models/soldier.glb',
  '/models/soldier_2.glb',
  '/models/soldier_3.glb',
  '/models/soldier_4.glb',
];

let cachedSoldierTemplates: LoadedSoldierTemplate[] = [];
let soldierPreloadPromise: Promise<LoadedSoldierTemplate[]> | null = null;

function mapSoldierClips(animations: THREE.AnimationClip[]): LoadedSoldierTemplate['clips'] {
  const find = (re: RegExp) => animations.find((a) => re.test(a.name));
  return {
    idle: find(/idle|stand|breath/i),
    walk: find(/walk|jog/i),
    run: find(/run|sprint/i),
    jump: find(/jump|fall|air/i),
    crouch: find(/crouch|kneel/i),
  };
}

/**
 * Loads real rigged 3D human `.glb` models from `/models/` ONCE and caches them in memory.
 * Silently ignores missing files (404 or SPA HTML fallback) so procedural fallback kicks in cleanly.
 */
export function preloadPrimeXSoldierModels(): Promise<LoadedSoldierTemplate[]> {
  if (soldierPreloadPromise) return soldierPreloadPromise;

  soldierPreloadPromise = (async () => {
    const loader = new GLTFLoader();
    const loaded: LoadedSoldierTemplate[] = [];

    for (const url of SOLDIER_MODEL_URLS) {
      try {
        const res = await fetch(url, { method: 'GET' });
        if (!res.ok) continue;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        // Vite/SPA fallback returns index.html with 200 OK for missing assets — ignore cleanly!
        if (ct.includes('text/html') || ct.includes('text/plain')) continue;
        const buf = await res.arrayBuffer();
        if (buf.byteLength < 12) continue;
        // Verify glTF binary magic header "glTF" (0x46546C67)
        const magic = new DataView(buf).getUint32(0, true);
        if (magic !== 0x46546c67) continue;

        const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
          (resolve, reject) => {
            loader.parse(buf, '/models/', resolve, reject);
          }
        );

        const box = new THREE.Box3().setFromObject(gltf.scene);
        const rawHeight = Math.max(0.01, box.max.y - box.min.y);
        const scaleFactor = 1.78 / rawHeight;
        const minYOffset = -box.min.y * scaleFactor;

        loaded.push({
          url,
          scene: gltf.scene,
          animations: gltf.animations || [],
          clips: mapSoldierClips(gltf.animations || []),
          height: 1.78,
          scaleFactor,
          minYOffset,
        });
      } catch {
        // Ignore missing/invalid optional GLB files cleanly
      }
    }

    cachedSoldierTemplates = loaded;
    return loaded;
  })();

  return soldierPreloadPromise;
}

export function getLoadedSoldierCount(): number {
  return cachedSoldierTemplates.length;
}

export function getDaytimeFogHex(mapId: PrimeXMapId, fallbackFogHex: string): { hex: string; density: number } {
  const id = normalizeMapId(mapId);
  if (id === 'prime_nextera') return { hex: fallbackFogHex, density: 0.0022 };
  if (id === 'prime_alpine') return { hex: '#d8eeff', density: 0.0014 };
  if (id === 'prime_kalahari') return { hex: '#e8d7bd', density: 0.0015 };
  return { hex: '#c6e3fa', density: 0.00145 };
}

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

const isMobileViewport = (): boolean =>
  typeof window !== 'undefined' &&
  (window.innerWidth < 900 || navigator.maxTouchPoints > 0 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''));

let lastMobileFrameScheduledAt = 0;

export function scheduleNextFrame(
  isSoftwareGl: boolean,
  rafRef: { current: number },
  tick: () => void
): void {
  if (typeof document !== 'undefined' && document.hidden) {
    const resume = () => {
      if (!document.hidden) {
        document.removeEventListener('visibilitychange', resume);
        scheduleNextFrame(isSoftwareGl, rafRef, tick);
      }
    };
    document.addEventListener('visibilitychange', resume);
    return;
  }
  const mobile = isMobileViewport();
  if (isSoftwareGl || mobile) {
    const minIntervalMs = isSoftwareGl ? 33 : 28; // ~30-35 FPS cap on mobile/software GL to prevent overheating
    const elapsed = performance.now() - lastMobileFrameScheduledAt;
    const wait = Math.max(0, minIntervalMs - elapsed);
    const run = () => {
      lastMobileFrameScheduledAt = performance.now();
      rafRef.current = window.requestAnimationFrame(tick);
    };
    if (wait > 4) {
      window.setTimeout(run, wait);
    } else {
      rafRef.current = window.requestAnimationFrame(run);
    }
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
  const isMobile = isMobileViewport();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isMobile && preset !== 'Low',
    powerPreference: isMobile ? 'low-power' : 'high-performance',
    alpha: false,
  });
  const isSoftwareGl = detectSoftwareGl(renderer.getContext());
  const dprCap = isSoftwareGl || isMobile
    ? 1.0
    : preset === 'Ultra' || preset === 'High'
    ? 1.5
    : 1.0;
  renderer.setPixelRatio(isMobile ? 1 : Math.min(window.devicePixelRatio || 1, dprCap));
  renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const enableShadows = !isSoftwareGl && !isMobile && (preset === 'High' || preset === 'Ultra');
  renderer.shadowMap.enabled = enableShadows;
  renderer.shadowMap.type = THREE.BasicShadowMap;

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
  const id = normalizeMapId(mapId);
  const distCenter = Math.hypot(x, z);
  const flatFactor = THREE.MathUtils.smoothstep(distCenter, 10, 32);

  if (id === 'prime_purgatory') {
    // Wide winding river running East-West near z = 0
    const riverZ = Math.sin(x * 0.022) * 14;
    const distRiver = Math.abs(z - riverZ);
    const bank = THREE.MathUtils.smoothstep(distRiver, 11, 28);
    const hills = (Math.sin(x * 0.024) * 1.9 + Math.cos(z * 0.022) * 1.65) * bank;
    const bed = -2.2 * (1 - bank);
    return bed + hills;
  }
  if (id === 'prime_kalahari') {
    const dunes = (Math.sin(x * 0.032) * 2.1 + Math.cos(z * 0.028) * 1.85 + Math.sin((x - z) * 0.018) * 2.2) * flatFactor;
    const ridgeBoost = Math.max(0, Math.sin(distCenter * 0.028 - 0.6)) * 3.8 * flatFactor;
    return dunes + ridgeBoost;
  }
  if (id === 'prime_alpine') {
    const base = (Math.sin(x * 0.022) * 2.2 + Math.cos(z * 0.025) * 2.1) * flatFactor;
    const railFlat = 1 - THREE.MathUtils.smoothstep(Math.abs(z - 76), 6, 18);
    const peaks = Math.max(0, (distCenter - 110) * 0.065);
    return base * (1 - railFlat * 0.85) + peaks;
  }
  if (id === 'prime_nextera') {
    return (Math.sin(x * 0.025) * Math.cos(z * 0.025) * 0.6) * flatFactor;
  }
  if (id === 'prime_solara') {
    // Slopes gently toward northern harbor coastline (z < -95)
    const coast = z < -82 ? THREE.MathUtils.clamp((z + 82) * 0.055, -1.8, 0) : 0;
    const undul = (Math.sin(x * 0.028) * 0.75 + Math.cos(z * 0.026) * 0.65) * flatFactor;
    return z < -82 ? coast : undul;
  }
  // prime_bermuda: Tropical Island with central Prime Peak mound
  const peak = Math.exp(-((x * x + (z + 8) * (z + 8)) / 2600)) * 5.2;
  const rolling = (Math.sin(x * 0.028) * 1.45 + Math.cos(z * 0.031) * 1.25) * flatFactor;
  return peak + rolling;
}

export interface WorldCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  minY?: number;
  maxY?: number;
}

export interface WalkableSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  kind: 'floor' | 'roof' | 'ramp' | 'bridge' | 'pier';
  rampAxis?: 'x' | 'z';
  yStart?: number;
  yEnd?: number;
}

export function surfaceHeightAt(
  mapId: PrimeXMapDef['id'],
  surfaces: WalkableSurface[],
  x: number,
  z: number,
  currentY: number,
  isFlatArena = false
): number {
  let best = isFlatArena ? 0 : groundHeightAt(mapId, x, z);
  const stepAllow = 1.45;
  for (let i = 0; i < surfaces.length; i++) {
    const s = surfaces[i];
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    let sy = s.y;
    if (s.kind === 'ramp' && s.yStart !== undefined && s.yEnd !== undefined) {
      const t =
        s.rampAxis === 'x'
          ? THREE.MathUtils.clamp((x - s.minX) / Math.max(0.01, s.maxX - s.minX), 0, 1)
          : THREE.MathUtils.clamp((z - s.minZ) / Math.max(0.01, s.maxZ - s.minZ), 0, 1);
      sy = THREE.MathUtils.lerp(s.yStart, s.yEnd, t);
    }
    if (sy <= currentY + stepAllow && sy > best) {
      best = sy;
    }
  }
  return best;
}

/** 2D slab intersection so bots NEVER shoot through buildings/walls/Gloo Walls */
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
  shieldWalls: Array<{ x: number; z: number; yaw: number }> = [],
  eyeY = 1.4
): boolean {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const lo = c.minY ?? -10;
    const hi = c.maxY ?? lo + c.height;
    if (c.height < 1.35 || eyeY > hi + 0.1 || eyeY < lo - 0.1) continue;
    if (segmentIntersectsAABB(ax, az, bx, bz, c)) return false;
  }
  for (let i = 0; i < shieldWalls.length; i++) {
    const sw = shieldWalls[i];
    const hx = Math.cos(sw.yaw) * 2.15;
    const hz = -Math.sin(sw.yaw) * 2.15;
    const c: WorldCollider = {
      minX: Math.min(sw.x - hx, sw.x + hx) - 0.45,
      maxX: Math.max(sw.x - hx, sw.x + hx) + 0.45,
      minZ: Math.min(sw.z - hz, sw.z + hz) - 0.45,
      maxZ: Math.max(sw.z - hz, sw.z + hz) + 0.45,
      height: 2.5,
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
  muzzleLight?: THREE.PointLight;
  parachuteGroup: THREE.Group;
  auraRing: THREE.Mesh;
  phase: number;
  setArmed?: (hasGun: boolean) => void;
  update: (
    dt: number,
    opts: { moveSpeed: number; firing: boolean; crouching: boolean; gliding: boolean; hitFlash?: number; freeFall?: boolean }
  ) => void;
}

function buildWeaponMesh(
  weapon: PrimeXWeaponDef,
  skinId: string | undefined,
  evoLevel: number,
  textures: PrimeXTexturePack
): { group: THREE.Group; muzzle: THREE.Object3D; flash: THREE.Mesh; flashLight?: THREE.PointLight } {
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

  // Zero per-weapon PointLights for rock-solid 60fps on mobile; rely on emissive muzzle flash mesh
  return { group, muzzle, flash, flashLight: undefined };
}

/** Foreground weapon viewmodel for FPP tactical camera */
export function buildFppWeaponViewModel(
  weapon: PrimeXWeaponDef,
  skinId: string | undefined,
  evoLevel: number,
  textures: PrimeXTexturePack
): { group: THREE.Group; muzzle: THREE.Object3D; flash: THREE.Mesh; flashLight?: THREE.PointLight } {
  return buildWeaponMesh(weapon, skinId, evoLevel, textures);
}

/** Realistic rigged .glb human soldier (when cached in /models/) with graceful procedural fallback */
export function buildHumanoidRig(
  hero: PrimeXHeroDef,
  equippedVault: Record<Exclude<PrimeXVaultSlot, 'bundle'>, string>,
  weapon: PrimeXWeaponDef,
  weaponSkinId: string | undefined,
  evoLevel: number,
  textures: PrimeXTexturePack,
  templateIndex = 0
): HumanoidRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const pc = getVaultItemById(equippedVault.parachute);

  // Soft Ground Contact Shadow (shared for GLB & procedural)
  const makeGroundAccessories = () => {
    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 1.25),
      new THREE.MeshBasicMaterial({ map: textures.contactShadowMap, transparent: true, depthWrite: false, opacity: 0.68 })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.018;
    root.add(shadowDisc);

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
    return { auraRing, parachuteGroup };
  };

  // === REAL MIXAMO / GLB HUMAN SOLDIER ENGINE ===
  if (cachedSoldierTemplates.length > 0) {
    const tpl = cachedSoldierTemplates[Math.abs(templateIndex) % cachedSoldierTemplates.length];
    const cloned = cloneSkeleton(tpl.scene) as THREE.Group;
    cloned.scale.setScalar(tpl.scaleFactor);
    cloned.position.y = tpl.minYOffset;
    // Standard Mixamo GLBs face +Z; ensure clean shadow setup & per-instance tactical rim tinting
    const tintColor = new THREE.Color(hero.accentHex || '#38bdf8');
    const outfitColor = new THREE.Color(hero.secondaryHex || '#334155');
    let rightHandBone: THREE.Object3D | null = null;
    let headBone: THREE.Object3D | null = null;

    cloned.traverse((obj) => {
      if (!rightHandBone && /righthand|hand_r|hand\.r|r_hand/i.test(obj.name)) {
        rightHandBone = obj;
      }
      if (!headBone && /head/i.test(obj.name) && !/headtop|end/i.test(obj.name)) {
        headBone = obj;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const applyTint = (srcMat: THREE.Material) => {
          const m = srcMat.clone();
          if (m instanceof THREE.MeshStandardMaterial) {
            if (/jacket|vest|armor|body|suit|shirt|top|cloth|uniform/i.test(mesh.name + ' ' + m.name)) {
              m.color.lerp(outfitColor, 0.22);
              m.emissive.copy(tintColor);
              m.emissiveIntensity = 0.08;
            } else {
              m.emissive.copy(tintColor);
              m.emissiveIntensity = 0.04;
            }
          }
          return m;
        };
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(applyTint);
        } else if (mesh.material) {
          mesh.material = applyTint(mesh.material);
        }
      }
    });

    bodyGroup.add(cloned);

    const { auraRing, parachuteGroup } = makeGroundAccessories();
    const builtWeapon = buildWeaponMesh(weapon, weaponSkinId, evoLevel, textures);

    // Attach 3D rifle directly to Mixamo/GLB right-hand bone (counter-scaling so gun stays real-world size!)
    if (rightHandBone) {
      const invScale = 1 / Math.max(0.001, tpl.scaleFactor);
      builtWeapon.group.scale.setScalar(invScale);
      builtWeapon.group.position.set(0.02 * invScale, 0.06 * invScale, 0.04 * invScale);
      builtWeapon.group.rotation.set(Math.PI * 0.48, 0, Math.PI * 0.04);
      (rightHandBone as THREE.Object3D).add(builtWeapon.group);
    } else {
      builtWeapon.group.position.set(0.28, 1.24, 0.32);
      bodyGroup.add(builtWeapon.group);
    }

    const mixer = new THREE.AnimationMixer(cloned);
    const actions: Partial<Record<'idle' | 'walk' | 'run' | 'jump' | 'crouch', THREE.AnimationAction>> = {};
    (['idle', 'walk', 'run', 'jump', 'crouch'] as const).forEach((key) => {
      const clip = tpl.clips[key];
      if (clip) actions[key] = mixer.clipAction(clip);
    });
    const fallbackAction =
      actions.idle || actions.walk || actions.run || (tpl.animations[0] ? mixer.clipAction(tpl.animations[0]) : undefined);
    let currentAction: THREE.AnimationAction | undefined = fallbackAction;
    if (currentAction) {
      currentAction.reset().play();
    }
    let currentKey: string = actions.idle ? 'idle' : 'fallback';

    const switchAnim = (targetKey: 'idle' | 'walk' | 'run' | 'jump' | 'crouch', timeScale = 1) => {
      let next = actions[targetKey];
      let actualKey: string = targetKey;
      if (!next && targetKey === 'walk' && actions.run) {
        next = actions.run;
        timeScale = Math.min(0.75, timeScale);
        actualKey = 'run';
      }
      if (!next) {
        next = fallbackAction;
        actualKey = 'fallback';
      }
      if (!next) return;
      next.setEffectiveTimeScale(timeScale);
      if (next !== currentAction && actualKey !== currentKey) {
        next.reset().setEffectiveWeight(1).play();
        if (currentAction) {
          currentAction.crossFadeTo(next, 0.18, true);
        }
        currentAction = next;
        currentKey = actualKey;
      }
    };

    const dummyGroup = new THREE.Group();
    const rig: HumanoidRig = {
      root,
      bodyGroup,
      headGroup: (headBone as unknown as THREE.Group) || dummyGroup,
      leftArm: dummyGroup,
      rightArm: (rightHandBone as unknown as THREE.Group) || dummyGroup,
      leftLeg: dummyGroup,
      rightLeg: dummyGroup,
      muzzlePoint: builtWeapon.muzzle,
      muzzleFlash: builtWeapon.flash,
      muzzleLight: builtWeapon.flashLight,
      parachuteGroup,
      auraRing,
      phase: Math.random() * Math.PI * 2,
      setArmed: (hasGun: boolean) => {
        builtWeapon.group.visible = hasGun;
      },
      update: (dt, opts) => {
        rig.phase += dt * (opts.moveSpeed > 0.3 ? 10.6 : 2.15);
        mixer.update(Math.min(0.05, dt));

        if (opts.gliding || opts.freeFall) {
          switchAnim('jump', opts.freeFall ? 0.65 : 0.4);
        } else if (opts.crouching) {
          switchAnim('crouch', opts.moveSpeed > 0.3 ? 1.0 : 0.4);
        } else if (opts.moveSpeed > 4.2) {
          switchAnim('run', THREE.MathUtils.clamp(opts.moveSpeed / 7.8, 0.75, 1.35));
        } else if (opts.moveSpeed > 0.3) {
          switchAnim('walk', THREE.MathUtils.clamp(opts.moveSpeed / 3.8, 0.65, 1.15));
        } else {
          switchAnim('idle', 1.0);
        }

        // Subtle posture fallback if GLB lacks crouch/skydiving clips
        const targetY = opts.crouching && !actions.crouch ? -0.32 : 0;
        bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, targetY, Math.min(1, dt * 10));
        const targetPitch = opts.freeFall ? 1.05 : opts.gliding ? 0.22 : 0;
        bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, targetPitch, Math.min(1, dt * 8));

        const gunUp = builtWeapon.group.visible;
        const flashMat = rig.muzzleFlash.material as THREE.MeshBasicMaterial;
        if (opts.firing && gunUp && weapon.class !== 'MELEE') {
          flashMat.opacity = 0.92;
          if (rig.muzzleLight) rig.muzzleLight.intensity = 4.5;
          rig.muzzleFlash.rotation.z += dt * 42;
        } else {
          flashMat.opacity = Math.max(0, flashMat.opacity - dt * 16);
          if (rig.muzzleLight) rig.muzzleLight.intensity = Math.max(0, rig.muzzleLight.intensity - dt * 40);
        }

        rig.parachuteGroup.visible = opts.gliding;
        auraRing.rotation.z += dt * 0.4;
      },
    };
    return rig;
  }

  const hg = getVaultItemById(equippedVault.headgear);
  const vs = getVaultItemById(equippedVault.visor);
  const jk = getVaultItemById(equippedVault.jacket);
  const pt = getVaultItemById(equippedVault.pants);
  const bt = getVaultItemById(equippedVault.boots);
  const bp = getVaultItemById(equippedVault.backpack);

  const isDarkColor = (hex: string) => {
    const c = new THREE.Color(hex);
    return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b < 0.22;
  };
  const jacketBaseColor =
    jk.id !== 'jk_default'
      ? jk.primaryHex
      : isDarkColor(hero.secondaryHex)
      ? hero.accentHex
      : hero.secondaryHex;
  const jacketTrimColor = jk.id !== 'jk_default' ? jk.accentHex : isDarkColor(hero.secondaryHex) ? '#f8fafc' : hero.accentHex;
  const pantsBaseColor =
    pt.id !== 'pt_default' ? pt.primaryHex : isDarkColor(hero.secondaryHex) ? '#2b3b52' : '#334155';

  const skinMat = new THREE.MeshStandardMaterial({ color: hero.skinTone || '#e2b291', roughness: 0.54, metalness: 0.03 });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: jacketBaseColor,
    map: textures.fabricMap,
    roughness: 0.58,
    metalness: 0.12,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: jacketTrimColor,
    emissive: jk.id === 'jk_cyber' ? jacketTrimColor : '#000000',
    emissiveIntensity: jk.id === 'jk_cyber' ? 0.35 : 0,
    roughness: 0.36,
    metalness: 0.35,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsBaseColor,
    map: textures.fabricMap,
    roughness: 0.68,
    metalness: 0.08,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: bt.id === 'bt_default' ? '#f1f5f9' : bt.primaryHex,
    roughness: 0.42,
    metalness: 0.18,
  });
  const bootTrimMat = new THREE.MeshStandardMaterial({
    color: bt.id === 'bt_default' ? hero.accentHex : bt.accentHex,
    emissive: bt.id === 'bt_neon' ? bt.accentHex : '#000000',
    emissiveIntensity: bt.id === 'bt_neon' ? 0.9 : 0,
    roughness: 0.32,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: '#2c3645',
    map: textures.fabricMap,
    roughness: 0.62,
    metalness: 0.32,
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

  // Cargo Pants Side Pocket Pouches (subtle sculpted capsules)
  [leftLeg, rightLeg].forEach((leg, li) => {
    const pocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.11, 5, 8), armorMat);
    pocket.position.set(li === 0 ? -0.088 : 0.088, -0.25, 0.01);
    pocket.scale.set(0.55, 1, 1.15);
    leg.add(pocket);
  });

  // Slim Contoured Tactical Webbing Straps & Chest Rig (lets vibrant jacket shine through!)
  [-0.105, 0.105].forEach((sx) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.44, 0.025), armorMat);
    strap.position.set(sx, 1.36, 0.165);
    strap.rotation.z = sx > 0 ? 0.14 : -0.14;
    strap.rotation.x = -0.12;
    bodyGroup.add(strap);
    // Back strap
    const bStrap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.44, 0.025), armorMat);
    bStrap.position.set(sx, 1.36, -0.155);
    bStrap.rotation.x = 0.12;
    bodyGroup.add(bStrap);
  });
  // Slim Front Utility Pouches
  [-0.085, 0, 0.085].forEach((px) => {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, 0.042), armorMat);
    pouch.position.set(px, 1.18, 0.168);
    bodyGroup.add(pouch);
  });
  // Crisp White/Accent Jacket Zipper Trim Line
  const coreStrip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.34, 0.02), accentMat);
  coreStrip.position.set(0, 1.4, 0.166);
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
  // Slung Secondary Rifle across backpack for authentic BR soldier silhouette
  const slung = new THREE.Group();
  const sGunMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.72 });
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.088, 0.52), sGunMat);
  slung.add(sBody);
  const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.34, 8), sGunMat);
  sBarrel.rotation.x = Math.PI / 2;
  sBarrel.position.set(0, 0.015, 0.38);
  slung.add(sBarrel);
  const sScope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.14, 8), armorMat);
  sScope.rotation.x = Math.PI / 2;
  sScope.position.set(0, 0.068, 0.06);
  slung.add(sScope);
  slung.position.set(0.08, 0.06, -0.09);
  slung.rotation.set(Math.PI * 0.24, 0.08, -0.52);
  packGroup.add(slung);
  bodyGroup.add(packGroup);

  // Sculpted Realistic Human Head + Painted Face Texture + Nose + Ears + Hair/Helmet
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.08, 0.135, 14), skinMat);
  neck.position.y = 0.01;
  headGroup.add(neck);

  // Anatomical cranium + warm skin base
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.148, 20, 16), skinMat);
  head.position.y = 0.18;
  head.scale.set(0.87, 1.06, 0.96);
  head.castShadow = true;
  headGroup.add(head);

  // Curved painted Human Face Patch facing +Z (crisp eyes, irises, brows, nose shadow, lips!)
  const faceTex = createHumanFaceTexture(hero.skinTone || '#e2b291', hero.accentHex === '#06b6d4' ? '#1e6091' : '#3a271c');
  const facePatchMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.56,
    metalness: 0.02,
  });
  // SphereGeometry thetaStart/phiStart places patch directly over front face when rotated -PI/2 on Y
  const facePatch = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 18, 14, -Math.PI * 0.34, Math.PI * 0.68, Math.PI * 0.28, Math.PI * 0.52),
    facePatchMat
  );
  facePatch.rotation.y = -Math.PI / 2;
  facePatch.position.y = 0.18;
  facePatch.scale.set(0.96, 1.06, 0.88);
  headGroup.add(facePatch);

  // Subtle sculpted nose bridge & ears
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.044, 8), skinMat);
  nose.rotation.x = Math.PI / 2 + 0.18;
  nose.position.set(0, 0.165, 0.142);
  headGroup.add(nose);
  [-0.128, 0.128].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), skinMat);
    ear.position.set(ex, 0.18, -0.008);
    ear.scale.set(0.55, 1.1, 0.72);
    headGroup.add(ear);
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
    setArmed: (hasGun: boolean) => {
      builtWeapon.group.visible = hasGun;
    },
    update: (dt, opts) => {
      rig.phase += dt * (opts.moveSpeed > 0.3 ? 10.6 : 2.15);
      const runAmp = Math.min(1, opts.moveSpeed / 8);

      bodyGroup.position.y =
        (opts.crouching ? -0.3 : 0) +
        (runAmp > 0.1 ? Math.abs(Math.sin(rig.phase)) * 0.085 * runAmp : Math.sin(rig.phase) * 0.02);

      leftLeg.rotation.x = Math.sin(rig.phase) * 0.72 * runAmp;
      rightLeg.rotation.x = -Math.sin(rig.phase) * 0.72 * runAmp;

      const recoil = opts.firing ? Math.sin(rig.phase * 4.8) * 0.1 : 0;
      const gunUp = builtWeapon.group.visible;
      if (opts.freeFall) {
        rightArm.rotation.x = -0.3;
        leftArm.rotation.x = -0.3;
        leftArm.rotation.z = -1.1;
        rightArm.rotation.z = 1.1;
        bodyGroup.rotation.x = 1.05;
        leftLeg.rotation.x = 0.28;
        rightLeg.rotation.x = -0.18;
      } else {
        rightArm.rotation.z = 0;
        rightArm.rotation.x = (gunUp ? -1.16 : -0.45 + Math.sin(rig.phase) * 0.38 * runAmp) + recoil + (opts.crouching ? 0.08 : 0);
        leftArm.rotation.x = (gunUp ? -0.9 : -0.35 - Math.sin(rig.phase) * 0.38 * runAmp) + Math.sin(rig.phase) * 0.16 * runAmp;
        leftArm.rotation.z = gunUp ? -0.26 : -0.1;
      }

      const flashMat = rig.muzzleFlash.material as THREE.MeshBasicMaterial;
      if (opts.firing && gunUp && weapon.class !== 'MELEE') {
        flashMat.opacity = 0.92;
        if (rig.muzzleLight) rig.muzzleLight.intensity = 4.5;
        rig.muzzleFlash.rotation.z += dt * 42;
      } else {
        flashMat.opacity = Math.max(0, flashMat.opacity - dt * 16);
        if (rig.muzzleLight) rig.muzzleLight.intensity = Math.max(0, rig.muzzleLight.intensity - dt * 40);
      }

      rig.parachuteGroup.visible = opts.gliding;
      if (opts.gliding) {
        bodyGroup.rotation.x = 0.22;
        leftLeg.rotation.x = 0.42;
        rightLeg.rotation.x = 0.2;
        leftArm.rotation.x = -2.2;
        rightArm.rotation.x = -2.2;
      } else if (!opts.freeFall) {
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

export type LootKind =
  | 'medkit'
  | 'inhaler'
  | 'vest'
  | 'helmet'
  | 'ammo'
  | 'rifle'
  | 'gloo'
  | 'token'
  | 'airdrop';

export interface ZiplineDef {
  id: string;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
}

export interface LaunchPadDef {
  id: string;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetZ: number;
}

export interface PortalDef {
  id: string;
  pairId: string;
  x: number;
  y: number;
  z: number;
  destX: number;
  destZ: number;
  color: string;
}

export interface LowGZoneDef {
  x: number;
  z: number;
  radius: number;
}

export interface SlideTrackDef {
  points: Array<{ x: number; y: number; z: number }>;
}

export interface VendingMachineDef {
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface BuiltMapScene {
  group: THREE.Group;
  colliders: WorldCollider[];
  surfaces: WalkableSurface[];
  zoneMesh: THREE.Mesh;
  nextZoneRingMesh: THREE.Mesh;
  vehicles: VehicleRig[];
  lootMeshes: Array<{
    id: string;
    kind: LootKind;
    tier?: 1 | 2 | 3;
    weaponId?: string;
    x: number;
    y: number;
    z: number;
    mesh: THREE.Group;
    picked: boolean;
  }>;
  football: THREE.Mesh;
  ziplines: ZiplineDef[];
  launchPads: LaunchPadDef[];
  portals: PortalDef[];
  lowGZones: LowGZoneDef[];
  slideTracks: SlideTrackDef[];
  vendingMachines: VendingMachineDef[];
  airdropPlane: THREE.Group;
  spawnPoints: Array<{ x: number; y: number; z: number }>;
  houseSpots: Array<{ x: number; z: number; w: number; d: number; roofY: number }>;
}

/** Curved solid destructible Gloo Wall (Holo Barrier) */
export function buildGlooWallMesh(): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(2.8, 2.8, 2.55, 16, 1, true, -0.82, 1.64);
  const mat = new THREE.MeshStandardMaterial({
    color: '#06b6d4',
    emissive: '#0284c7',
    emissiveIntensity: 0.62,
    roughness: 0.22,
    metalness: 0.35,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });
  const wall = new THREE.Mesh(geo, mat);
  // Subtle glowing rim bar
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(2.8, 0.08, 6, 16, 1.64),
    new THREE.MeshBasicMaterial({ color: '#67e8f9' })
  );
  rim.rotation.x = Math.PI / 2;
  rim.rotation.z = Math.PI / 2 - 0.82;
  rim.position.y = 1.28;
  wall.add(rim);
  return wall;
}

/** Golden Sky Airdrop Crate with tall glowing red beacon beam */
export function buildAirdropCrateMesh(textures: PrimeXTexturePack): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 1.5, 2.1),
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      map: textures.woodCrateMap,
      roughness: 0.38,
      metalness: 0.6,
      emissive: '#92400e',
      emissiveIntensity: 0.35,
    })
  );
  body.position.y = 0.78;
  g.add(body);

  const cross = new THREE.Mesh(
    new THREE.BoxGeometry(2.18, 0.24, 2.18),
    new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.5 })
  );
  cross.position.y = 0.82;
  g.add(cross);

  // Tall Red Beacon Smoke/Energy Beam
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.55, 85, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.position.y = 44;
  g.add(beam);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.7, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({ color: '#fbbf24' })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.12;
  g.add(ring);

  return g;
}

/** Bright sunlit blue-sky biome dome with fluffy cumulus clouds & distant coastal mountains */
function buildGoldenHourSkyDome(map: PrimeXMapDef, radius: number): THREE.Mesh {
  const id = normalizeMapId(map.id);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const isNextera = id === 'prime_nextera';
  const isAlpine = id === 'prime_alpine';
  const isDesert = id === 'prime_kalahari';

  const sg = ctx.createLinearGradient(0, 0, 0, 256);
  if (isNextera) {
    sg.addColorStop(0.0, '#0f172a');
    sg.addColorStop(0.32, '#1e2952');
    sg.addColorStop(0.54, '#38bdf8');
    sg.addColorStop(0.68, '#1e293b');
    sg.addColorStop(1.0, '#0b1120');
  } else if (isDesert) {
    sg.addColorStop(0.0, '#1e6bd6');
    sg.addColorStop(0.34, '#60a5fa');
    sg.addColorStop(0.54, '#dbeafe');
    sg.addColorStop(0.64, '#f3e5c8');
    sg.addColorStop(1.0, '#d2b48c');
  } else {
    // Crisp bright sunlit tropical / alpine sky!
    sg.addColorStop(0.0, isAlpine ? '#2563eb' : '#1b6fd9');
    sg.addColorStop(0.3, isAlpine ? '#60a5fa' : '#4fa3f2');
    sg.addColorStop(0.5, isAlpine ? '#d8eeff' : '#b7e2ff');
    sg.addColorStop(0.64, isAlpine ? '#e6f3ff' : '#d6eeff');
    sg.addColorStop(1.0, isAlpine ? '#bfd8eb' : '#8ecae6');
  }
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, 512, 256);

  // Bright Sun Disc & Warm Corona
  const sunX = 164;
  const sunY = isAlpine ? 74 : 78;
  const corona = ctx.createRadialGradient(sunX, sunY, 5, sunX, sunY, 72);
  corona.addColorStop(0, isNextera ? 'rgba(200,248,255,0.95)' : 'rgba(255,254,240,1.0)');
  corona.addColorStop(0.24, isNextera ? 'rgba(56,189,248,0.5)' : 'rgba(255,244,196,0.7)');
  corona.addColorStop(0.6, isNextera ? 'rgba(125,211,252,0.14)' : 'rgba(255,235,175,0.18)');
  corona.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = corona;
  ctx.fillRect(0, 0, 512, 256);

  // Fluffy Bright White Cumulus Clouds
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 28; i++) {
    const cx = rand() * 512;
    const cy = 48 + rand() * 64;
    const rw = 24 + rand() * 44;
    const rh = 7 + rand() * 11;
    const alpha = isNextera ? 0.22 : 0.62;
    const cGrad = ctx.createRadialGradient(cx, cy - rh * 0.25, 2, cx, cy, rw);
    cGrad.addColorStop(0, isNextera ? `rgba(186,230,253,${alpha})` : `rgba(255,255,255,${alpha})`);
    cGrad.addColorStop(0.65, isNextera ? 'rgba(125,211,252,0.08)' : 'rgba(232,244,255,0.28)');
    cGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft Atmospheric Distant Mountain Horizon
  ctx.fillStyle = isNextera ? '#1e2948' : isAlpine ? '#8ab0d1' : isDesert ? '#c49b72' : '#6ca0b8';
  ctx.beginPath();
  ctx.moveTo(0, 148);
  for (let x = 0; x <= 512; x += 10) {
    const h = isAlpine
      ? Math.abs(Math.sin(x * 0.05) * 24 + Math.cos(x * 0.13) * 10)
      : Math.abs(Math.sin(x * 0.045) * 13 + Math.cos(x * 0.11) * 6 + Math.sin(x * 0.019) * 9);
    ctx.lineTo(x, 144 - h);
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
    new THREE.SphereGeometry(radius, 32, 18),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false })
  );
}

/** Detailed 3D Tactical Cargo Aeroplane for BR Parachute Drop & Airdrops */
function buildAirdropPlane(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.42, metalness: 0.55 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.5, metalness: 0.4 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.35 });
  const glassMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });

  const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(1.9, 14.5, 8, 16), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  g.add(fuselage);

  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.94, 1.94, 1.2, 16), accentMat);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.set(0, 0.15, 2.2);
  g.add(stripe);

  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), glassMat);
  cockpit.scale.set(1.25, 0.55, 1.15);
  cockpit.position.set(0, 1.05, 7.2);
  g.add(cockpit);

  const wings = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.42, 3.4), bellyMat);
  wings.position.set(0, 0.65, 0.8);
  g.add(wings);

  // Twin under-wing turbine engines
  [-5.2, 5.2].forEach((ex) => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 2.8, 12), hullMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(ex, 0.05, 1.8);
    g.add(pod);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 10), new THREE.MeshBasicMaterial({ color: '#fbbf24' }));
    glow.position.set(ex, 0.05, 0.38);
    glow.rotation.y = Math.PI;
    g.add(glow);
  });

  // Wingtip navigation beacons
  const redTip = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
  redTip.position.set(-11.2, 0.65, 0.8);
  const greenTip = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: '#22c55e' }));
  greenTip.position.set(11.2, 0.65, 0.8);
  g.add(redTip, greenTip);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.32, 2.1), accentMat);
  tail.position.set(0, 1.1, -7.8);
  g.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.2, 2.6), accentMat);
  fin.position.set(0, 2.8, -7.8);
  g.add(fin);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ef4444' })
  );
  beacon.position.set(0, -2.0, 0);
  g.add(beacon);
  return g;
}

export function buildMapScene(
  map: PrimeXMapDef,
  textures: PrimeXTexturePack,
  isSoftwareGl: boolean,
  arenaOrIsClash: boolean | 'br' | 'clash' | 'lone_wolf' | 'training'
): BuiltMapScene {
  const id = normalizeMapId(map.id);
  const arenaMode =
    arenaOrIsClash === true || arenaOrIsClash === 'clash'
      ? 'clash'
      : arenaOrIsClash === 'lone_wolf'
      ? 'lone_wolf'
      : 'br';
  const isClash = arenaMode === 'clash';
  const isLoneWolf = arenaMode === 'lone_wolf';
  const isFlatArena = isClash || isLoneWolf;

  const group = new THREE.Group();
  const colliders: WorldCollider[] = [];
  const surfaces: WalkableSurface[] = [];
  const ziplines: ZiplineDef[] = [];
  const launchPads: LaunchPadDef[] = [];
  const portals: PortalDef[] = [];
  const lowGZones: LowGZoneDef[] = [];
  const slideTracks: SlideTrackDef[] = [];
  const vendingMachines: VendingMachineDef[] = [];
  const lootMeshes: BuiltMapScene['lootMeshes'] = [];
  const spawnPoints: Array<{ x: number; y: number; z: number }> = [];
  const houseSpots: BuiltMapScene['houseSpots'] = [];

  const half = isLoneWolf ? 24 : isClash ? 48 : map.size * 0.5;

  // Sky Dome
  group.add(buildGoldenHourSkyDome(map, isFlatArena ? 170 : 460));

  // Rolling Terrain Mesh (420m × 420m for BR)
  const segs = isFlatArena ? 12 : isSoftwareGl ? 32 : 72;
  const tSize = half * 2.4;
  const terrainGeo = new THREE.PlaneGeometry(tSize, tSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, isFlatArena ? 0 : groundHeightAt(id, vx, vz));
  }
  terrainGeo.computeVertexNormals();

  const groundTex =
    id === 'prime_nextera'
      ? textures.sciFiPlazaMap
      : id === 'prime_kalahari'
      ? textures.sandMap
      : id === 'prime_alpine'
      ? textures.snowMap
      : id === 'prime_solara'
      ? textures.sandMap
      : textures.grassMap;

  const terrainMat = new THREE.MeshStandardMaterial({
    color: id === 'prime_nextera' ? '#c8d6e5' : '#ffffff',
    map: groundTex,
    roughness: id === 'prime_alpine' ? 0.78 : 0.94,
    metalness: id === 'prime_nextera' ? 0.14 : 0.03,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = !isSoftwareGl;
  group.add(terrain);

  // Crisp Bright Sunlit Biome Lighting
  const hemi = new THREE.HemisphereLight(
    id === 'prime_nextera' ? '#7dd3fc' : '#e6f4ff',
    id === 'prime_alpine' ? '#bcd6eb' : id === 'prime_kalahari' ? '#d4b48a' : '#6ca84d',
    id === 'prime_nextera' ? 0.95 : 1.22
  );
  group.add(hemi);
  const sun = new THREE.DirectionalLight(id === 'prime_nextera' ? '#bae6fd' : '#fff7e6', id === 'prime_nextera' ? 1.9 : 2.65);
  sun.position.set(-95, 92, 68);
  const isTouchDevice =
    typeof window !== 'undefined' &&
    (window.innerWidth < 900 || navigator.maxTouchPoints > 0);
  sun.castShadow = !isSoftwareGl && !isTouchDevice;
  if (!isSoftwareGl && !isTouchDevice) {
    sun.shadow.mapSize.set(512, 512);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 360;
    sun.shadow.camera.left = -135;
    sun.shadow.camera.right = 135;
    sun.shadow.camera.top = 135;
    sun.shadow.camera.bottom = -135;
    sun.shadow.bias = -0.0005;
  }
  group.add(sun);
  const coolRim = new THREE.DirectionalLight(id === 'prime_nextera' ? '#c084fc' : '#8ec5fc', 0.72);
  coolRim.position.set(70, 46, -70);
  group.add(coolRim);

  // Shared Materials (warm sunlit stucco, terracotta roofs, bright concrete)
  const wallMat = new THREE.MeshStandardMaterial({
    color:
      id === 'prime_nextera'
        ? '#3b4a68'
        : id === 'prime_kalahari'
        ? '#deb080'
        : id === 'prime_alpine'
        ? '#d4e2ee'
        : id === 'prime_solara'
        ? '#f5ead6'
        : '#f2e6d0',
    map: id === 'prime_nextera' ? textures.concreteMap : textures.stuccoMap,
    roughnessMap: textures.concreteRough,
    roughness: 0.82,
    metalness: id === 'prime_nextera' ? 0.3 : 0.04,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: id === 'prime_nextera' ? '#1e2f4f' : id === 'prime_alpine' ? '#4f6c8a' : '#b85c38',
    map: textures.concreteMap,
    roughness: 0.74,
    metalness: 0.14,
  });
  const innerFloorMat = new THREE.MeshStandardMaterial({
    map: textures.tileFloorMap,
    roughness: 0.68,
    metalness: 0.08,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodCrateMap,
    roughness: 0.82,
    metalness: 0.1,
  });
  const sandbagMat = new THREE.MeshStandardMaterial({ color: '#9c8a6c', roughness: 0.95, metalness: 0.02 });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#394659',
    map: textures.metalMap,
    roughness: 0.45,
    metalness: 0.72,
  });
  const trimNeonMat = new THREE.MeshBasicMaterial({ color: map.accentHex });

  // Helper: Add Loot Item
  const addLootItem = (
    kind: LootKind,
    lx: number,
    ly: number,
    lz: number,
    extra: { tier?: 1 | 2 | 3; weaponId?: string } = {}
  ) => {
    const lGroup = new THREE.Group();
    const color =
      kind === 'medkit'
        ? '#10b981'
        : kind === 'inhaler'
        ? '#facc15'
        : kind === 'vest'
        ? '#38bdf8'
        : kind === 'helmet'
        ? '#a855f7'
        : kind === 'gloo'
        ? '#06b6d4'
        : kind === 'token'
        ? '#fbbf24'
        : kind === 'ammo'
        ? '#f97316'
        : '#f43f5e';

    if (kind === 'token') {
      const coin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#d97706', emissiveIntensity: 0.7, metalness: 0.85, roughness: 0.2 })
      );
      coin.rotation.x = Math.PI / 2;
      coin.position.y = 0.58;
      lGroup.add(coin);
    } else if (kind === 'inhaler') {
      const cap = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.18, 0.34, 4, 8),
        new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.55 })
      );
      cap.position.y = 0.45;
      lGroup.add(cap);
    } else if (kind === 'gloo') {
      const puck = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.45, 0.25),
        new THREE.MeshStandardMaterial({ color: '#06b6d4', emissive: '#0284c7', emissiveIntensity: 0.65 })
      );
      puck.position.y = 0.36;
      lGroup.add(puck);
    } else {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.48, 0.76),
        new THREE.MeshStandardMaterial({
          color: kind === 'vest' || kind === 'helmet' ? color : '#ffffff',
          map: textures.woodCrateMap,
          roughness: 0.6,
          metalness: 0.25,
        })
      );
      crate.position.y = 0.26;
      lGroup.add(crate);
    }

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.038, 6, 20),
      new THREE.MeshBasicMaterial({ color })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.08;
    lGroup.add(halo);

    lGroup.position.set(lx, ly, lz);
    group.add(lGroup);
    lootMeshes.push({
      id: `loot-${lootMeshes.length}-${kind}`,
      kind,
      tier: extra.tier,
      weaponId: extra.weaponId,
      x: lx,
      y: ly,
      z: lz,
      mesh: lGroup,
      picked: false,
    });
  };

  /** TRUE ENTERABLE HOUSE: 4 separate perimeter walls, real open front & back doorways,
   *  peek windows (sill + lintel), interior tiled floor, exterior stair ramp, walkable rooftop! */
  const addEnterableHouse = (bx: number, bz: number, bw: number, bh: number, bd: number, withStairs = true) => {
    const by = isFlatArena ? 0 : groundHeightAt(id, bx, bz);
    const t = 0.42; // wall thickness
    const doorW = Math.min(2.6, bw * 0.32);
    const doorH = 2.65;
    const winW = Math.min(2.2, bd * 0.28);
    const winSillH = 1.15;
    const winTopH = 2.35;
    const roofY = by + bh;

    const bGroup = new THREE.Group();
    bGroup.position.set(bx, by, bz);

    // Raised foundation & tiled interior floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.26, bd), innerFloorMat);
    floor.position.y = 0.12;
    floor.receiveShadow = !isSoftwareGl;
    bGroup.add(floor);
    surfaces.push({
      minX: bx - bw * 0.5,
      maxX: bx + bw * 0.5,
      minZ: bz - bd * 0.5,
      maxZ: bz + bd * 0.5,
      y: by + 0.24,
      kind: 'floor',
    });

    // Helper: Solid wall box in local coords + matching world collider
    const addWallSeg = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, mat = wallMat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(lx, ly + sy * 0.5, lz);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = !isSoftwareGl;
      bGroup.add(m);
      colliders.push({
        minX: bx + lx - sx * 0.5,
        maxX: bx + lx + sx * 0.5,
        minZ: bz + lz - sz * 0.5,
        maxZ: bz + lz + sz * 0.5,
        height: sy,
        minY: by + ly,
        maxY: by + ly + sy,
      });
    };

    // Front (+Z) & Back (-Z) Walls with REAL OPEN DOORWAYS
    const sideW = (bw - doorW) * 0.5;
    ([-bd * 0.5 + t * 0.5, bd * 0.5 - t * 0.5] as const).forEach((wz) => {
      addWallSeg(-bw * 0.5 + sideW * 0.5, 0, wz, sideW, bh, t);
      addWallSeg(bw * 0.5 - sideW * 0.5, 0, wz, sideW, bh, t);
      // Door header lintel
      if (bh > doorH) {
        addWallSeg(0, doorH, wz, doorW, bh - doorH, t);
      }
      // Door frame trim awning
      const awning = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.8, 0.16, 0.75), roofMat);
      awning.position.set(0, doorH + 0.12, wz + (wz > 0 ? 0.35 : -0.35));
      bGroup.add(awning);
    });

    // Left (-X) & Right (+X) Walls with PEEK/SHOOT WINDOW OPENINGS
    const sideD = (bd - winW - t * 2) * 0.5;
    ([-bw * 0.5 + t * 0.5, bw * 0.5 - t * 0.5] as const).forEach((wx) => {
      if (sideD > 0.3) {
        addWallSeg(wx, 0, -bd * 0.5 + t + sideD * 0.5, t, bh, sideD);
        addWallSeg(wx, 0, bd * 0.5 - t - sideD * 0.5, t, bh, sideD);
      }
      // Window sill (crouch cover) & upper lintel (real open shooting gap between!)
      addWallSeg(wx, 0, 0, t, winSillH, winW);
      if (bh > winTopH) {
        addWallSeg(wx, winTopH, 0, t, bh - winTopH, winW);
      }
    });

    // Walkable Rooftop Slab + Low Parapet Edges (shoot down from high ground!)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.3, 0.28, bd + 0.3), roofMat);
    roof.position.y = bh + 0.12;
    roof.receiveShadow = !isSoftwareGl;
    bGroup.add(roof);
    surfaces.push({
      minX: bx - bw * 0.5 - 0.15,
      maxX: bx + bw * 0.5 + 0.15,
      minZ: bz - bd * 0.5 - 0.15,
      maxZ: bz + bd * 0.5 + 0.15,
      y: roofY + 0.24,
      kind: 'roof',
    });

    // Parapet trim (with gap on East side if stairs attach)
    const paraH = 0.65;
    const pBack = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.3, paraH, 0.22), roofMat);
    pBack.position.set(0, bh + 0.24 + paraH * 0.5, -bd * 0.5 - 0.04);
    bGroup.add(pBack);
    const pFront = pBack.clone();
    pFront.position.z = bd * 0.5 + 0.04;
    bGroup.add(pFront);
    const pLeft = new THREE.Mesh(new THREE.BoxGeometry(0.22, paraH, bd + 0.3), roofMat);
    pLeft.position.set(-bw * 0.5 - 0.04, bh + 0.24 + paraH * 0.5, 0);
    bGroup.add(pLeft);

    if (id === 'prime_nextera') {
      const neonEdge = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.38, 0.12, bd + 0.38), trimNeonMat);
      neonEdge.position.y = bh + 0.3;
      bGroup.add(neonEdge);
    }

    // Exterior Stair Ramp leading onto Rooftop!
    if (withStairs && !isLoneWolf) {
      const rampW = 2.0;
      const rampLen = Math.max(5.8, bh * 1.65);
      const rampX = bw * 0.5 + rampW * 0.5 + 0.05;
      const rampGeo = new THREE.BoxGeometry(rampW, 0.28, rampLen);
      const ramp = new THREE.Mesh(rampGeo, steelMat);
      const slopeAng = Math.atan2(bh + 0.22, rampLen);
      ramp.position.set(rampX, (bh + 0.22) * 0.5, 0);
      ramp.rotation.x = slopeAng; // climbs from +Z (ground) to -Z (rooftop)
      bGroup.add(ramp);
      // Support rail strut
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.2, bh, 0.2), steelMat);
      strut.position.set(rampX + rampW * 0.4, bh * 0.5, -rampLen * 0.35);
      bGroup.add(strut);
      surfaces.push({
        minX: bx + bw * 0.5,
        maxX: bx + bw * 0.5 + rampW + 0.25,
        minZ: bz - rampLen * 0.5 - 0.6,
        maxZ: bz + rampLen * 0.5 + 0.4,
        y: roofY + 0.24,
        kind: 'ramp',
        rampAxis: 'z',
        yStart: roofY + 0.24, // -Z end is high
        yEnd: by + 0.1, // +Z end is ground
      });
    }

    group.add(bGroup);
    houseSpots.push({ x: bx, z: bz, w: bw, d: bd, roofY: roofY + 0.24 });

    // Interior loot spawns inside every house (plus rooftop sniper spawn on big houses!)
    if (!isLoneWolf) {
      const kinds: LootKind[] = ['rifle', 'vest', 'helmet', 'medkit', 'inhaler', 'gloo', 'token', 'ammo'];
      const k1 = kinds[(houseSpots.length * 3) % kinds.length];
      const k2 = kinds[(houseSpots.length * 5 + 2) % kinds.length];
      addLootItem(k1, bx - bw * 0.2, by + 0.26, bz, {
        tier: k1 === 'vest' || k1 === 'helmet' ? (((houseSpots.length % 3) + 1) as 1 | 2 | 3) : undefined,
      });
      addLootItem(k2, bx + bw * 0.2, by + 0.26, bz - bd * 0.12, {
        tier: k2 === 'vest' || k2 === 'helmet' ? (((houseSpots.length % 2) + 2) as 2 | 3) : undefined,
      });
      if (houseSpots.length % 2 === 0) {
        addLootItem('token', bx, by + 0.26, bz + bd * 0.22);
      }
      if (withStairs && houseSpots.length % 3 === 0) {
        addLootItem('rifle', bx, roofY + 0.26, bz, { weaponId: 'phantom_awm' });
      }
    }
  };

  const addSandbagBarricade = (sx: number, sz: number, rotY: number) => {
    const sy = isFlatArena ? 0 : groundHeightAt(id, sx, sz);
    const sg = new THREE.Group();
    sg.position.set(sx, sy, sz);
    sg.rotation.y = rotY;
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.55, 5, 7), sandbagMat);
        bag.rotation.z = Math.PI / 2;
        bag.scale.set(0.82, 1, 1.18);
        bag.position.set(col * 0.92 + (row === 1 ? 0.15 : 0), 0.22 + row * 0.36, 0);
        sg.add(bag);
      }
    }
    group.add(sg);
    colliders.push({ minX: sx - 1.5, maxX: sx + 1.5, minZ: sz - 0.65, maxZ: sz + 0.65, height: 0.95, minY: sy, maxY: sy + 0.95 });
  };

  const addShippingContainer = (cx: number, cz: number, rotY: number, colorHex: string) => {
    const cy = isFlatArena ? 0 : groundHeightAt(id, cx, cz);
    const len = 7.4;
    const wid = 2.6;
    const ht = 2.7;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(wid, ht, len),
      new THREE.MeshStandardMaterial({ color: colorHex, map: textures.containerMap, roughness: 0.55, metalness: 0.45 })
    );
    mesh.position.set(cx, cy + ht * 0.5, cz);
    mesh.rotation.y = rotY;
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    group.add(mesh);
    const isEastWest = Math.abs(Math.sin(rotY)) > 0.7;
    const hx = isEastWest ? len * 0.5 : wid * 0.5;
    const hz = isEastWest ? wid * 0.5 : len * 0.5;
    colliders.push({ minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz, height: ht, minY: cy, maxY: cy + ht });
  };

  const addVendingMachine = (vx: number, vz: number) => {
    const vy = isFlatArena ? 0 : groundHeightAt(id, vx, vz);
    const vg = new THREE.Group();
    vg.position.set(vx, vy, vz);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 2.35, 1.0),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0369a1', emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.6 })
    );
    body.position.y = 1.18;
    vg.add(body);
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 1.15, 0.08),
      new THREE.MeshBasicMaterial({ color: '#bae6fd' })
    );
    screen.position.set(0, 1.4, 0.51);
    vg.add(screen);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.3, 0.06, 6, 22),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.08;
    vg.add(halo);
    group.add(vg);
    colliders.push({ minX: vx - 0.85, maxX: vx + 0.85, minZ: vz - 0.65, maxZ: vz + 0.65, height: 2.35, minY: vy, maxY: vy + 2.35 });
    vendingMachines.push({ id: `vm-${vendingMachines.length}`, x: vx, y: vy, z: vz });
  };

  const addZipline = (ax: number, az: number, bx: number, bz: number) => {
    const ay = groundHeightAt(id, ax, az) + 3.8;
    const by = groundHeightAt(id, bx, bz) + 3.8;
    const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.4 });
    [
      [ax, ay - 3.8, az],
      [bx, by - 3.8, bz],
    ].forEach(([px, py, pz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 4.4, 8), poleMat);
      pole.position.set(px, py + 2.2, pz);
      group.add(pole);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: '#facc15' }));
      beacon.position.set(px, py + 4.4, pz);
      group.add(beacon);
    });
    const cableGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(ax, ay, az),
      new THREE.Vector3(bx, by, bz),
    ]);
    group.add(new THREE.Line(cableGeo, new THREE.LineBasicMaterial({ color: '#facc15' })));
    ziplines.push({ id: `zip-${ziplines.length}`, ax, ay, az, bx, by, bz });
  };

  const addLaunchPad = (lx: number, lz: number, targetX: number, targetZ: number) => {
    const ly = groundHeightAt(id, lx, lz);
    const pg = new THREE.Group();
    pg.position.set(lx, ly, lz);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 2.05, 0.35, 16),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.75, roughness: 0.3 })
    );
    base.position.y = 0.18;
    pg.add(base);
    const padRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.12, 8, 22),
      new THREE.MeshBasicMaterial({ color: '#22d3ee' })
    );
    padRing.rotation.x = Math.PI / 2;
    padRing.position.y = 0.4;
    pg.add(padRing);
    group.add(pg);
    launchPads.push({ id: `pad-${launchPads.length}`, x: lx, y: ly, z: lz, targetX, targetZ });
  };

  // === BUILD MODE-SPECIFIC LAYOUT ===
  if (isLoneWolf) {
    // Tight symmetrical 1v1 Tactical Cage Arena
    const cageWallMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.65, roughness: 0.4 });
    [
      [0, -22, 46, 5.5, 1.2],
      [0, 22, 46, 5.5, 1.2],
      [-22, 0, 1.2, 5.5, 46],
      [22, 0, 1.2, 5.5, 46],
    ].forEach(([cx, cz, sx, sy, sz]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), cageWallMat);
      m.position.set(cx, sy * 0.5, cz);
      group.add(m);
      colliders.push({ minX: cx - sx * 0.5, maxX: cx + sx * 0.5, minZ: cz - sz * 0.5, maxZ: cz + sz * 0.5, height: sy, minY: 0, maxY: sy });
    });
    // Symmetrical crates & containers
    addShippingContainer(-7.5, -5, 0, '#e11d48');
    addShippingContainer(7.5, 5, 0, '#0284c7');
    addShippingContainer(0, 0, Math.PI / 2, '#f59e0b');
    addSandbagBarricade(-9, 8, 0.3);
    addSandbagBarricade(9, -8, 0.3);
    spawnPoints.push({ x: 0, y: 0, z: 16 }, { x: 0, y: 0, z: -16 });
  } else if (isClash) {
    // Compact 4v4 Clash Squad Compound (with enterable flank houses!)
    addEnterableHouse(-17, 0, 9.5, 3.8, 12.5, true);
    addEnterableHouse(17, 0, 9.5, 3.8, 12.5, true);
    addShippingContainer(-6.5, 0, 0, '#ea580c');
    addShippingContainer(6.5, 0, 0, '#0284c7');
    addSandbagBarricade(0, -10, 0);
    addSandbagBarricade(0, 10, 0);
    spawnPoints.push({ x: 0, y: 0, z: 26 }, { x: 0, y: 0, z: -26 });
  } else {
    // === FULL 420m × 420m BATTLE ROYALE MAP ===
    // Asphalt Road Loop + Cross Highways
    const roadMat = new THREE.MeshStandardMaterial({
      map: textures.roadMarkedMap,
      roughnessMap: textures.asphaltRough,
      roughness: 0.84,
      metalness: 0.05,
    });
    const road1 = new THREE.Mesh(new THREE.PlaneGeometry(11, half * 1.9), roadMat);
    road1.rotation.x = -Math.PI / 2;
    road1.position.y = 0.09;
    group.add(road1);
    const road2 = new THREE.Mesh(new THREE.PlaneGeometry(11, half * 1.9), roadMat);
    road2.rotation.x = -Math.PI / 2;
    road2.rotation.z = Math.PI / 2;
    road2.position.y = 0.1;
    group.add(road2);

    // Build TRUE ENTERABLE HOUSES around every named POI!
    map.pois.forEach((poi, idx) => {
      const countHere = poi.tier === 'hot' ? 2 : 1;
      for (let h = 0; h < countHere; h++) {
        const ox = h === 0 ? 0 : idx % 2 === 0 ? 18 : -18;
        const oz = h === 0 ? 0 : 12;
        const hx = THREE.MathUtils.clamp(poi.x + ox, -half + 32, half - 32);
        const hz = THREE.MathUtils.clamp(poi.z + oz, -half + 32, half - 32);
        // Avoid placing houses in Purgatory river channel
        const safeZ =
          map.hasRiver && Math.abs(hz - Math.sin(hx * 0.022) * 14) < 20 ? (hz >= 0 ? hz + 26 : hz - 26) : hz;
        const bw = 9.5 + ((idx + h) % 3) * 2.2;
        const bd = 8.5 + (idx % 2) * 2.5;
        const bh = id === 'prime_nextera' ? 4.4 : 3.9 + ((idx + h) % 2) * 0.6;
        addEnterableHouse(hx, safeZ, bw, bh, bd, (idx + h) % 2 === 0 || poi.tier === 'hot');
      }
      // Sandbag cover & vending machine at hot drops
      addSandbagBarricade(poi.x + 11, poi.z - 8, idx * 0.7);
      if (poi.tier === 'hot' || idx % 2 === 0) {
        addVendingMachine(poi.x - 10, poi.z + 9);
      }
    });

    // === BIOME SIGNATURE LANDMARKS & ROTATION TOOLS ===
    if (map.hasRiver) {
      // Wide Purgatory River Surface
      const riverMat = new THREE.MeshStandardMaterial({
        map: textures.waterMap,
        color: '#2596be',
        roughness: 0.22,
        metalness: 0.35,
        transparent: true,
        opacity: 0.88,
      });
      const riverPlane = new THREE.Mesh(new THREE.PlaneGeometry(half * 2.4, 34), riverMat);
      riverPlane.rotation.x = -Math.PI / 2;
      riverPlane.position.y = -0.65;
      group.add(riverPlane);

      // 3 Tactical Bridges crossing the River (Choke Points!)
      [-96, 0, 96].forEach((bx) => {
        const bz = Math.sin(bx * 0.022) * 14;
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.75, 42), roofMat);
        bridge.position.set(bx, 1.05, bz);
        group.add(bridge);
        surfaces.push({ minX: bx - 5.75, maxX: bx + 5.75, minZ: bz - 21, maxZ: bz + 21, y: 1.42, kind: 'bridge' });
        [-5.4, 5.4].forEach((side) => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 42), steelMat);
          rail.position.set(bx + side, 1.95, bz);
          group.add(rail);
          colliders.push({ minX: bx + side - 0.3, maxX: bx + side + 0.3, minZ: bz - 21, maxZ: bz + 21, height: 1.2, minY: 1.4, maxY: 2.6 });
        });
      });
    }

    if (map.hasRail) {
      // Alpine Train Tracks + Railcars
      const track = new THREE.Mesh(
        new THREE.PlaneGeometry(7.2, half * 1.95),
        new THREE.MeshStandardMaterial({ map: textures.railTrackMap, roughness: 0.85 })
      );
      track.rotation.x = -Math.PI / 2;
      track.rotation.z = Math.PI / 2;
      track.position.set(0, groundHeightAt(id, 0, 76) + 0.14, 76);
      group.add(track);
      [-55, -24, 18, 52].forEach((rx, idx) => {
        addShippingContainer(rx, 76, Math.PI / 2, idx % 2 === 0 ? '#1d4ed8' : '#b91c1c');
      });
    }

    if (map.hasTents) {
      // Kalahari Radar Dish + Military Field Tents
      const dishTower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 14, 8), steelMat);
      dishTower.position.set(-82, groundHeightAt(id, -82, -58) + 7, -58);
      group.add(dishTower);
      const tentMat = new THREE.MeshStandardMaterial({ color: '#c2a67d', roughness: 0.92 });
      [
        [-22, -18],
        [24, -14],
        [-20, 22],
      ].forEach(([tx, tz]) => {
        const ty = groundHeightAt(id, tx, tz);
        const tent = new THREE.Mesh(new THREE.ConeGeometry(4.2, 3.2, 4), tentMat);
        tent.position.set(tx, ty + 1.6, tz);
        tent.rotation.y = Math.PI / 4;
        group.add(tent);
      });
    }

    if (map.hasHarbor) {
      // Solara Ocean Water + Wooden Pier + Shipping Container Maze
      const ocean = new THREE.Mesh(
        new THREE.PlaneGeometry(half * 2.5, 110),
        new THREE.MeshStandardMaterial({ map: textures.waterMap, color: '#0ea5e9', roughness: 0.2, metalness: 0.35 })
      );
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.set(0, -1.05, -155);
      group.add(ocean);

      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(16, 0.7, 68),
        new THREE.MeshStandardMaterial({ map: textures.harborWoodMap, roughness: 0.8 })
      );
      pier.position.set(0, 0.65, -112);
      group.add(pier);
      surfaces.push({ minX: -8, maxX: 8, minZ: -146, maxZ: -78, y: 1.0, kind: 'pier' });

      // Container Maze
      const cColors = ['#ef4444', '#0284c7', '#f59e0b', '#10b981', '#7c3aed'];
      [
        [-14, 18, 0],
        [0, 12, Math.PI / 2],
        [14, 18, 0],
        [-10, 28, Math.PI / 2],
        [10, 30, Math.PI / 2],
        [-22, 24, 0],
        [22, 24, 0],
      ].forEach(([cx, cz, ry], i) => addShippingContainer(cx, cz, ry, cColors[i % cColors.length]));
    }

    if (map.hasSlideTrack) {
      // Elevated Glowing Fast Slide-Track Rail (Solara)
      const pts = [
        { x: 92, y: 5.2, z: -65 },
        { x: 96, y: 5.2, z: -15 },
        { x: 88, y: 5.2, z: 35 },
        { x: 64, y: 4.5, z: 75 },
      ];
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
      const railMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 36, 0.42, 8, false),
        new THREE.MeshBasicMaterial({ color: '#22d3ee' })
      );
      group.add(railMesh);
      pts.forEach((p) => {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, p.y, 8), steelMat);
        pillar.position.set(p.x, p.y * 0.5, p.z);
        group.add(pillar);
      });
      slideTracks.push({ points: pts });
    }

    if (map.hasPortals) {
      // 2-Way Teleport Portals (Prime Nextera)
      const pPairs: Array<{ ax: number; az: number; bx: number; bz: number; color: string }> = [
        { ax: 86, az: -62, bx: -84, bz: 84, color: '#22d3ee' },
        { ax: -78, az: -70, bx: 94, bz: 68, color: '#a855f7' },
      ];
      pPairs.forEach((pr, idx) => {
        const ay = groundHeightAt(id, pr.ax, pr.az);
        const by = groundHeightAt(id, pr.bx, pr.bz);
        const makeGate = (x: number, y: number, z: number) => {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(2.1, 0.22, 10, 28),
            new THREE.MeshBasicMaterial({ color: pr.color })
          );
          ring.position.set(x, y + 2.3, z);
          group.add(ring);
          const disc = new THREE.Mesh(
            new THREE.CircleGeometry(1.9, 20),
            new THREE.MeshBasicMaterial({ color: pr.color, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
          );
          disc.position.set(x, y + 2.3, z);
          group.add(disc);
        };
        makeGate(pr.ax, ay, pr.az);
        makeGate(pr.bx, by, pr.bz);
        portals.push(
          { id: `p-${idx}-a`, pairId: `pair-${idx}`, x: pr.ax, y: ay, z: pr.az, destX: pr.bx + 3.2, destZ: pr.bz, color: pr.color },
          { id: `p-${idx}-b`, pairId: `pair-${idx}`, x: pr.bx, y: by, z: pr.bz, destX: pr.ax - 3.2, destZ: pr.az, color: pr.color }
        );
      });
    }

    if (map.hasLowG) {
      // Anti-Gravity Jump Dome Zone (Prime Nextera)
      const lz: LowGZoneDef = { x: -86, z: -54, radius: 22 };
      lowGZones.push(lz);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(lz.radius, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
      );
      dome.position.set(lz.x, groundHeightAt(id, lz.x, lz.z), lz.z);
      group.add(dome);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(lz.radius, 0.25, 8, 48),
        new THREE.MeshBasicMaterial({ color: '#22d3ee' })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(lz.x, groundHeightAt(id, lz.x, lz.z) + 0.18, lz.z);
      group.add(ring);
    }

    // Ziplines connecting High-Ground POIs
    if (map.hasZiplines) {
      addZipline(6, -12, 48, -32);
      addZipline(-52, 26, -10, -2);
      if (map.hasRiver) {
        addZipline(-40, -28, -40, 28);
        addZipline(46, 28, 46, -28);
      } else {
        addZipline(40, 48, -28, 62);
      }
    }

    // Launch Pads for fast air rotation
    addLaunchPad(18, 22, -45, -35);
    addLaunchPad(-36, -24, 42, 34);
    addLaunchPad(58, -58, 0, 0);

    // Extra Shipping Containers & Ground Loot Scatter
    const scatterColors = ['#b91c1c', '#0369a1', '#b45309', '#15803d'];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.4;
      const r = 46 + (i % 3) * 28;
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      if (!map.hasRiver || Math.abs(cz - Math.sin(cx * 0.022) * 14) > 22) {
        addShippingContainer(cx, cz, ang, scatterColors[i % scatterColors.length]);
      }
    }
    // 120+ Total Ground Loot Pickups across towns, villages, huts, tents & jungle groves!
    const groundKinds: LootKind[] = ['rifle', 'ammo', 'medkit', 'rifle', 'vest', 'helmet', 'inhaler', 'gloo', 'rifle', 'token'];
    const lootWeapons = ['prime_m4a1', 'viper_ak', 'nova_mp5', 'titan_m1887', 'phantom_awm'];
    for (let i = 0; i < 96; i++) {
      const ang = i * 2.39996;
      const r = 10 + ((i * 19.7) % (half - 24));
      const lx = Math.cos(ang) * r;
      const lz = Math.sin(ang) * r;
      if (map.hasRiver && Math.abs(lz - Math.sin(lx * 0.022) * 14) < 18) continue;
      if (map.hasHarbor && lz < -88) continue;
      const kind = groundKinds[i % groundKinds.length];
      addLootItem(kind, lx, groundHeightAt(id, lx, lz), lz, {
        weaponId: kind === 'rifle' ? lootWeapons[i % lootWeapons.length] : undefined,
        tier: kind === 'vest' || kind === 'helmet' ? (((i % 3) + 1) as 1 | 2 | 3) : undefined,
      });
    }

    // === DENSE NATURAL COVER (InstancedMesh for crisp 50-60 FPS on mobile!) ===
    const propCount = isSoftwareGl ? 36 : 92;
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 4.4, 7);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: id === 'prime_alpine' ? '#4a3d35' : '#574130',
      map: textures.barkMap,
      roughness: 0.94,
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, propCount);
    const foliageTex = id === 'prime_alpine' ? textures.pineFoliageMap : textures.foliageMap;
    const leafGeo =
      id === 'prime_alpine'
        ? new THREE.ConeGeometry(2.15, 4.4, 7)
        : new THREE.IcosahedronGeometry(1.65, 1);
    const leafMatDark = new THREE.MeshStandardMaterial({
      color: id === 'prime_kalahari' ? '#9c563a' : id === 'prime_alpine' ? '#2c5448' : id === 'prime_nextera' ? '#334e68' : '#2d4b28',
      map: id === 'prime_kalahari' ? textures.redRockMap : foliageTex,
      roughness: 0.88,
    });
    const leafMatMid = new THREE.MeshStandardMaterial({
      color: id === 'prime_kalahari' ? '#c27a4d' : id === 'prime_alpine' ? '#d4e6f2' : id === 'prime_nextera' ? '#22d3ee' : '#4a6b36',
      map: id === 'prime_kalahari' ? textures.redRockMap : foliageTex,
      roughness: 0.84,
    });

    const clusterA = new THREE.InstancedMesh(leafGeo, leafMatDark, propCount * 2);
    const clusterB = new THREE.InstancedMesh(leafGeo, leafMatMid, propCount * 2);
    const dummy = new THREE.Object3D();
    let idxA = 0;
    let idxB = 0;

    for (let i = 0; i < propCount; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const r = 24 + ((i * 29.3) % (half - 32));
      const tx = Math.cos(ang) * r;
      const tz = Math.sin(ang) * r;
      if (map.hasRiver && Math.abs(tz - Math.sin(tx * 0.022) * 14) < 20) continue;
      if (map.hasHarbor && tz < -85) continue;
      const ty = groundHeightAt(id, tx, tz);
      const sc = 0.85 + (i % 5) * 0.16;

      if (id !== 'prime_kalahari') {
        dummy.position.set(tx, ty + 2.1 * sc, tz);
        dummy.scale.set(sc, sc * 1.1, sc);
        dummy.rotation.set(0, ang, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
      }

      const puffs: Array<[number, number, number, number]> =
        id === 'prime_kalahari'
          ? [
              [0, 1.1, 0, 1.6],
              [1.3, 0.7, 0.7, 1.1],
              [-1.1, 0.6, -0.8, 1.05],
              [0.3, 1.8, -0.3, 0.9],
            ]
          : id === 'prime_alpine'
          ? [
              [0, 3.8, 0, 1.2],
              [0, 5.4, 0, 0.95],
              [0, 6.8, 0, 0.72],
              [0, 7.6, 0, 0.5],
            ]
          : [
              [0, 5.0, 0, 1.45],
              [1.15, 4.15, 0.7, 1.16],
              [-1.0, 4.3, -0.65, 1.2],
              [0.25, 3.9, -1.05, 1.05],
            ];
      puffs.forEach(([ox, oy, oz, psc], pi) => {
        dummy.position.set(tx + ox * sc, ty + oy * sc, tz + oz * sc);
        dummy.scale.set(sc * psc, sc * psc * (id === 'prime_alpine' ? 0.95 : 0.78), sc * psc);
        dummy.rotation.set(pi * 0.5, ang + pi, id === 'prime_alpine' ? 0 : 0.25);
        dummy.updateMatrix();
        if (pi % 2 === 0 && idxA < clusterA.count) clusterA.setMatrixAt(idxA++, dummy.matrix);
        else if (idxB < clusterB.count) clusterB.setMatrixAt(idxB++, dummy.matrix);
      });
    }
    trunks.computeBoundingSphere();
    clusterA.computeBoundingSphere();
    clusterB.computeBoundingSphere();
    group.add(clusterA, clusterB);
    if (id !== 'prime_kalahari') group.add(trunks);
  }

  // Drivable Contoured 3D Vehicles (BR maps)
  const vehicles: VehicleRig[] = [];
  if (!isFlatArena) {
    const specs: Array<{ kind: VehicleKind; x: number; z: number; yaw: number }> = [
      { kind: 'jeep', x: 14, z: 22, yaw: 0.6 },
      { kind: 'buggy', x: -34, z: -18, yaw: -0.9 },
      { kind: 'bike', x: 32, z: -28, yaw: 1.5 },
      { kind: 'jeep', x: -64, z: 54, yaw: 0.2 },
    ];
    specs.forEach((sp) => {
      const v = buildVehicleRig(sp.kind, textures);
      v.x = sp.x;
      v.z = sp.z;
      v.yaw = sp.yaw;
      v.root.position.set(sp.x, groundHeightAt(id, sp.x, sp.z), sp.z);
      v.root.rotation.y = sp.yaw;
      group.add(v.root);
      vehicles.push(v);
    });
  }

  // Kickable Energy Football (Spawn Island warm-up)
  const football = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.55, 2),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#f59e0b', emissiveIntensity: 0.55, roughness: 0.28 })
  );
  football.position.set(3.4, (isFlatArena ? 0 : groundHeightAt(id, 3.4, 5.2)) + 0.55, 5.2);
  football.visible = !isFlatArena;
  group.add(football);

  // Shrinking Energy Safe Zone Wall
  const zoneMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 75, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  zoneMesh.position.y = 36;
  const initZoneR = isLoneWolf ? 24 : isClash ? 44 : half * 0.96;
  zoneMesh.scale.set(initZoneR, 1, initZoneR);
  group.add(zoneMesh);

  // Next Safe Zone White Circle Preview
  const nextZoneRingMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.97, 1.0, 48),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  nextZoneRingMesh.rotation.x = -Math.PI / 2;
  nextZoneRingMesh.position.y = 0.8;
  nextZoneRingMesh.scale.set(initZoneR * 0.65, initZoneR * 0.65, 1);
  nextZoneRingMesh.visible = !isFlatArena;
  group.add(nextZoneRingMesh);

  // Overhead Airdrop Cargo Plane
  const airdropPlane = buildAirdropPlane();
  airdropPlane.visible = false;
  group.add(airdropPlane);

  return {
    group,
    colliders,
    surfaces,
    zoneMesh,
    nextZoneRingMesh,
    vehicles,
    lootMeshes,
    football,
    ziplines,
    launchPads,
    portals,
    lowGZones,
    slideTracks,
    vendingMachines,
    airdropPlane,
    spawnPoints,
    houseSpots,
  };
}
