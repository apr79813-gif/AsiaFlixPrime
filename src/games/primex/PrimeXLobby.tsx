import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Coins,
  Gem,
  Settings,
  Shield,
  Sparkles,
  Swords,
  User,
  Users,
  Copy,
  Check,
  Gift,
  Target,
  Crosshair,
  Heart,
  PawPrint,
  Shirt,
  Flame,
  Trophy,
  Wifi,
  WifiOff,
  Film,
} from 'lucide-react';
import { AdConfig } from '../../services/supabaseService';
import { AdBannerSlot } from '../../components/AdBannerSlot';
import { detectActiveFestival } from '../../services/festivalThemeService';
import {
  ArcadeProfile,
  PrimeXRoleTag,
  addFriendByUid,
  buyOrEquipHero,
  buyOrEquipPet,
  buyOrEquipVaultItem,
  buyOrEquipWeaponSkin,
  claimArcadeMission,
  exchangeEventTokenItem,
  getRankTier,
  savePrimeXSettings,
  setArcadeRoleTag,
  setHeroSkillSlot,
  spinPrimeRoyale,
  toggleSquadMember,
  upgradeHero,
  upgradeWeaponEvo,
} from '../../services/arcadeService';
import {
  PRIMEX_HEROES,
  PRIMEX_MAPS,
  PRIMEX_PETS,
  PRIMEX_ROYALE_PRIZES,
  PRIMEX_VAULT_ITEMS,
  PRIMEX_WEAPONS,
  PrimeXMapId,
  PrimeXModeId,
  PrimeXTeamSize,
  PrimeXVaultSlot,
  getHeroById,
  getMapById,
  getPetById,
  getWeaponById,
  normalizeMapId,
} from './primeXCatalog';
import { createPrimeXTexturePack, PrimeXTexturePack } from './primeXTextures';
import {
  buildHumanoidRig,
  buildPetRig,
  createPrimeXWebGL,
  disposeObject3D,
  preloadPrimeXSoldierModels,
  scheduleNextFrame,
} from './PrimeXRenderer';
import { PrimeXSettingsModal } from './PrimeXSettingsModal';

interface PrimeXLobbyProps {
  profile: ArcadeProfile;
  onProfileChange: (next: ArcadeProfile) => void;
  selectedMode: PrimeXModeId;
  onSelectMode: (m: PrimeXModeId) => void;
  selectedMap: PrimeXMapId;
  onSelectMap: (m: PrimeXMapId) => void;
  isOnlineMode: boolean;
  onToggleOnlineMode: (online: boolean) => void;
  onStartMatch: () => void;
  onExit: () => void;
  roomCode?: string | null;
  adConfig?: AdConfig;
  isPhoneDevice?: boolean;
}

type LobbyTab = 'HOME' | 'CHARACTERS' | 'VAULT' | 'PETS' | 'ARMORY' | 'EVENTS' | 'MISSIONS' | 'PROFILE';

const VAULT_SLOTS: Array<{ id: PrimeXVaultSlot; label: string }> = [
  { id: 'bundle', label: 'Bundles' },
  { id: 'headgear', label: 'Headgear' },
  { id: 'visor', label: 'Visors' },
  { id: 'jacket', label: 'Jackets' },
  { id: 'pants', label: 'Pants' },
  { id: 'boots', label: 'Boots' },
  { id: 'backpack', label: 'Backpacks' },
  { id: 'parachute', label: 'Chutes' },
];

export const PrimeXLobby: React.FC<PrimeXLobbyProps> = ({
  profile,
  onProfileChange,
  selectedMode,
  onSelectMode,
  selectedMap,
  onSelectMap,
  isOnlineMode,
  onToggleOnlineMode,
  onStartMatch,
  onExit,
  roomCode,
  adConfig: adConfigProp,
  isPhoneDevice: isPhoneDeviceProp,
}) => {
  const bridge =
    typeof window !== 'undefined'
      ? ((window as any).__afpGameAdBridge as
          | {
              adConfig?: AdConfig;
              isPhoneDevice?: boolean;
              canWatchRewarded?: boolean;
              dailyRewardsLeft?: number;
              cooldownRemainingSec?: number;
            }
          | undefined)
      : undefined;
  const effectiveAdConfig = adConfigProp ?? bridge?.adConfig;
  const effectiveIsPhone = isPhoneDeviceProp ?? bridge?.isPhoneDevice ?? false;
  const canWatchRewarded = Boolean(
    bridge?.canWatchRewarded ??
      (effectiveAdConfig?.enabled &&
        effectiveAdConfig.showVideoAds !== false &&
        ((effectiveAdConfig.vastTagUrl && /^https?:\/\//i.test(effectiveAdConfig.vastTagUrl.trim())) ||
          (Array.isArray(effectiveAdConfig.videoAdUrls) &&
            effectiveAdConfig.videoAdUrls.some((u) => /^https?:\/\//i.test((u || '').trim())))))
  );
  const rewardsLeft = bridge?.dailyRewardsLeft ?? 5;
  const cooldownSec = bridge?.cooldownRemainingSec ?? 0;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const yawRef = useRef(0.28);
  const targetYawRef = useRef(0.28);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const sceneObjsRef = useRef<{
    scene: THREE.Scene;
    heroGroup: THREE.Group;
    textures: PrimeXTexturePack;
    petUpdate: ((t: number) => void) | null;
    heroRigUpdate: ((dt: number, o: { moveSpeed: number; firing: boolean; crouching: boolean; gliding: boolean }) => void) | null;
  } | null>(null);

  const petRootRef = useRef<THREE.Group | null>(null);
  const [soldierModelsVersion, setSoldierModelsVersion] = useState(0);
  const [tab, setTab] = useState<LobbyTab>('HOME');
  const [vaultSlot, setVaultSlot] = useState<PrimeXVaultSlot>('bundle');
  const [selectedWeaponId, setSelectedWeaponId] = useState<string>(profile.primeX.equippedPrimaryWeaponId || 'prime_m4a1');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);
  const [uidSearch, setUidSearch] = useState('');
  const [spinDeg, setSpinDeg] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [callout, setCallout] = useState<string | null>(null);
  const [teamSize, setTeamSize] = useState<PrimeXTeamSize>(() => {
    try {
      const saved = localStorage.getItem('primex_br_team_size');
      if (saved === 'solo' || saved === 'duo' || saved === 'squad') return saved;
    } catch {}
    return 'squad';
  });

  const handleSetTeamSize = (ts: PrimeXTeamSize) => {
    setTeamSize(ts);
    try {
      localStorage.setItem('primex_br_team_size', ts);
    } catch {}
  };

  const activeMap = getMapById(selectedMap);
  const normMapId = normalizeMapId(selectedMap);
  const festival = detectActiveFestival();
  const equippedHero = getHeroById(profile.primeX.equippedHeroId);
  const equippedPet = getPetById(profile.primeX.equippedPetId);
  const equippedWeapon = getWeaponById(profile.primeX.equippedPrimaryWeaponId);
  const rankTier = getRankTier(profile.level, profile.totalWins);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  // Preload optional Mixamo / GLB real human soldier models once on Lobby mount
  useEffect(() => {
    let cancelled = false;
    preloadPrimeXSoldierModels().then((loaded) => {
      if (!cancelled && loaded.length > 0) {
        setSoldierModelsVersion((v) => v + 1);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Mount Three.js 3D Lobby Stage once
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const webgl = createPrimeXWebGL(container, profile.primeX.settings.graphicsPreset);
    const textures = createPrimeXTexturePack(webgl.maxAnisotropy);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090e1c');
    scene.fog = new THREE.FogExp2('#090e1c', 0.045);
    scene.environment = webgl.envMap;

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    camera.position.set(0, 1.55, 4.9);
    camera.lookAt(0, 1.05, 0);

    // Hangar Backdrop & Dramatic Volumetric Rim Lights
    const hemi = new THREE.HemisphereLight('#ffd8a8', '#0f172a', 0.95);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#fff2d6', 2.7);
    key.position.set(4.5, 7.2, 5.2);
    key.castShadow = !webgl.isSoftwareGl;
    scene.add(key);
    const amberRim = new THREE.DirectionalLight('#f59e0b', 1.65);
    amberRim.position.set(-4.5, 3.4, -3.6);
    scene.add(amberRim);
    const cyanRim = new THREE.DirectionalLight('#22d3ee', 1.55);
    cyanRim.position.set(4.8, 2.4, -3.2);
    scene.add(cyanRim);

    // Glossy Reflective Hangar Floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(10.5, 56),
      new THREE.MeshStandardMaterial({
        map: textures.floorGridMap,
        roughness: 0.2,
        metalness: 0.78,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !webgl.isSoftwareGl;
    scene.add(floor);

    // Raised metallic turntable pedestal with dual glowing animated rings
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.82, 0.16, 48),
      new THREE.MeshStandardMaterial({ color: '#141926', roughness: 0.26, metalness: 0.85 })
    );
    pedestal.position.y = 0.08;
    scene.add(pedestal);
    const pRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.58, 0.024, 10, 64),
      new THREE.MeshBasicMaterial({ color: '#f59e0b' })
    );
    pRing.rotation.x = Math.PI / 2;
    pRing.position.y = 0.165;
    scene.add(pRing);
    const pRingOuter = new THREE.Mesh(
      new THREE.TorusGeometry(2.05, 0.015, 8, 64, Math.PI * 1.45),
      new THREE.MeshBasicMaterial({ color: '#22d3ee' })
    );
    pRingOuter.rotation.x = Math.PI / 2;
    pRingOuter.position.y = 0.03;
    scene.add(pRingOuter);

    // Subtle volumetric spotlight cones
    const beamMatAmber = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beamMatCyan = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.05,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beamL = new THREE.Mesh(new THREE.ConeGeometry(2.8, 7.5, 24, 1, true), beamMatAmber);
    beamL.position.set(-2.6, 3.6, -2.5);
    beamL.rotation.z = -0.35;
    scene.add(beamL);
    const beamR = new THREE.Mesh(new THREE.ConeGeometry(2.8, 7.5, 24, 1, true), beamMatCyan);
    beamR.position.set(2.6, 3.6, -2.5);
    beamR.rotation.z = 0.35;
    scene.add(beamR);

    // Floating dust / ember particles for living hangar atmosphere
    const dustCount = webgl.isSoftwareGl ? 36 : 90;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 9.5;
      dustPositions[i * 3 + 1] = 0.25 + Math.random() * 4.5;
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 7.5;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#fbbf24',
      size: 0.055,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Hangar curved backdrop pillars
    const archMat = new THREE.MeshStandardMaterial({ color: '#1b2232', roughness: 0.45, metalness: 0.72 });
    [-6.2, -3.2, 0, 3.2, 6.2].forEach((ax) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 7.2, 12), archMat);
      col.position.set(ax, 3.6, -7.2);
      scene.add(col);
    });

    const heroGroup = new THREE.Group();
    heroGroup.position.y = 0.16;
    scene.add(heroGroup);

    sceneObjsRef.current = { scene, heroGroup, textures, petUpdate: null, heroRigUpdate: null };

    const rafRef = { current: 0 };
    let last = performance.now();
    let elapsed = 0;

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;

      if (!draggingRef.current) {
        targetYawRef.current += dt * 0.12;
      }
      yawRef.current = THREE.MathUtils.lerp(yawRef.current, targetYawRef.current, Math.min(1, dt * 8));
      heroGroup.rotation.y = yawRef.current;

      // Animate hangar floor ring & drifting ember particles
      pRingOuter.rotation.z += dt * 0.35;
      const dAttr = dustGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < dustCount; i++) {
        let py = dAttr.getY(i) + dt * (0.22 + (i % 4) * 0.05);
        if (py > 4.8) py = 0.25;
        dAttr.setY(i, py);
      }
      dAttr.needsUpdate = true;

      sceneObjsRef.current?.heroRigUpdate?.(dt, {
        moveSpeed: 0,
        firing: false,
        crouching: false,
        gliding: false,
      });
      sceneObjsRef.current?.petUpdate?.(elapsed);

      webgl.renderer.render(scene, camera);
      scheduleNextFrame(webgl.isSoftwareGl, rafRef, tick);
    };
    tick();

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      webgl.renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      window.cancelAnimationFrame(rafRef.current);
      disposeObject3D(scene);
      textures.dispose();
      webgl.dispose();
      sceneObjsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.primeX.settings.graphicsPreset]);

  // Rebuild live 3D Hero + Pet + Squadmate whenever loadout changes
  useEffect(() => {
    const ctx = sceneObjsRef.current;
    if (!ctx) return;
    while (ctx.heroGroup.children.length > 0) {
      const child = ctx.heroGroup.children[0];
      ctx.heroGroup.remove(child);
      disposeObject3D(child);
    }

    const wId = profile.primeX.equippedPrimaryWeaponId;
    const wSkinId = profile.primeX.equippedWeaponSkins[wId];
    const evoLv = profile.primeX.weaponEvoLevels[wId] || 1;
    const rig = buildHumanoidRig(
      equippedHero,
      profile.primeX.equippedVault,
      equippedWeapon,
      wSkinId,
      evoLv,
      ctx.textures,
      0
    );
    ctx.heroGroup.add(rig.root);
    ctx.heroRigUpdate = rig.update;

    const petRig = buildPetRig(equippedPet);
    petRig.root.position.set(1.05, 0, -0.35);
    petRig.root.visible = tab === 'PETS';
    petRootRef.current = petRig.root;
    ctx.heroGroup.add(petRig.root);
    ctx.petUpdate = petRig.update;

    // Show up to 2 invited squad friends flanking behind hero
    profile.squad.slice(0, 2).forEach((sUid, idx) => {
      const f = profile.friends.find((x) => x.uid === sUid);
      if (!f) return;
      const mate = buildHumanoidRig(
        getHeroById(f.heroId),
        {
          headgear: 'hg_default',
          visor: 'vs_none',
          jacket: 'jk_default',
          pants: 'pt_default',
          boots: 'bt_default',
          backpack: 'bp_default',
          parachute: 'pc_default',
        },
        getWeaponById('prime_m4a1'),
        'm4_std',
        1,
        ctx.textures,
        idx + 1
      );
      mate.root.position.set(idx === 0 ? -1.4 : 1.55, 0, -1.25);
      mate.root.scale.setScalar(0.92);
      ctx.heroGroup.add(mate.root);
    });
  }, [
    equippedHero,
    equippedPet,
    equippedWeapon,
    profile.primeX.equippedVault,
    profile.primeX.equippedPrimaryWeaponId,
    profile.primeX.equippedWeaponSkins,
    profile.primeX.weaponEvoLevels,
    profile.squad,
    profile.friends,
    soldierModelsVersion,
  ]);

  // Show floating pet ONLY when user explicitly selects the PETS tab
  useEffect(() => {
    if (petRootRef.current) {
      petRootRef.current.visible = tab === 'PETS';
    }
  }, [tab]);

  const handleSpin = (useFree: boolean) => {
    if (spinning) return;
    const res = spinPrimeRoyale(useFree);
    if (!res.ok) {
      flash(res.message);
      return;
    }
    setSpinning(true);
    const targetSlice = (res.prizeIndex || 0) * (360 / PRIMEX_ROYALE_PRIZES.length);
    setSpinDeg((d) => d + 1440 + (360 - targetSlice));
    window.setTimeout(() => {
      setSpinning(false);
      onProfileChange(res.profile);
      flash(res.message);
    }, 1500);
  };

  return (
    <div className="relative w-full h-full bg-[#090e1c] text-white overflow-hidden select-none">
      {/* Isolated Full-Bleed 3D WebGL Pedestal */}
      <div
        ref={stageRef}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          draggingRef.current = true;
          lastXRef.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          const dx = e.clientX - lastXRef.current;
          lastXRef.current = e.clientX;
          targetYawRef.current += dx * 0.012;
        }}
        onPointerUp={() => { draggingRef.current = false; }}
        onPointerLeave={() => { draggingRef.current = false; }}
      />

      {/* TOP BAR (Solid translucent dark — ZERO backdrop-blur over WebGL) */}
      <header className="absolute top-0 left-0 right-0 z-20 px-3 py-2 bg-gradient-to-b from-[#060913]/95 via-[#060913]/75 to-transparent flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="w-8 h-8 rounded-lg bg-[#111827]/95 hover:bg-rose-600 border border-white/15 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Back to Game Zone"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setTab('PROFILE')}
            className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0d1426]/95 border border-cyan-400/30 hover:border-cyan-300 cursor-pointer min-w-0"
          >
            <div
              className="w-7 h-7 rounded-md flex items-center justify-center font-black text-xs shrink-0"
              style={{ background: `linear-gradient(135deg, ${equippedHero.accentHex}, #0f172a)` }}
            >
              {equippedHero.name.slice(0, 1)}
            </div>
            <div className="text-left leading-tight min-w-0">
              <div className="text-[11px] font-black text-white truncate max-w-[110px]">{profile.playerName}</div>
              <div className="text-[9px] font-bold text-amber-300">Lv.{profile.level} · {rankTier}</div>
            </div>
          </button>
          <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-black">
            <span className="px-2 py-1 rounded-lg bg-[#0d1426]/95 border border-amber-400/30 text-amber-300 inline-flex items-center gap-1">
              <Coins className="w-3 h-3" /> {profile.coins}
            </span>
            <span className="px-2 py-1 rounded-lg bg-[#0d1426]/95 border border-fuchsia-400/30 text-fuchsia-300 inline-flex items-center gap-1">
              <Gem className="w-3 h-3" /> {profile.gems}
            </span>
            <span className="px-2 py-1 rounded-lg bg-[#0d1426]/95 border border-cyan-400/30 text-cyan-300 inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> {profile.eventTokens}
            </span>
          </div>
        </div>

        {/* Bold Metallic Top-Right Branding + Optional Rewarded Free Coins */}
        <div className="flex items-center gap-2 pointer-events-auto shrink-0">
          {canWatchRewarded && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('afp-open-rewarded-ad'))}
              disabled={rewardsLeft <= 0 || cooldownSec > 0}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 border cursor-pointer transition-all ${
                rewardsLeft <= 0 || cooldownSec > 0
                  ? 'bg-white/10 text-zinc-400 border-white/15 cursor-not-allowed'
                  : 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-black border-emerald-200 hover:brightness-110 shadow-[0_0_12px_rgba(52,211,153,0.35)]'
              }`}
              title={`Watch short ad for +150 Free Coins (${rewardsLeft}/5 left today)`}
            >
              <Film className="w-3 h-3" />
              <span>
                {rewardsLeft <= 0 ? '5/5' : cooldownSec > 0 ? `${cooldownSec}s` : '+150 Free Coins'}
              </span>
            </button>
          )}
          <div className="text-right hidden md:block">
            <div className="text-sm font-black tracking-widest bg-gradient-to-r from-white via-cyan-200 to-amber-300 bg-clip-text text-transparent">
              ASIAFLIX PRIMEX
            </div>
            <div className="text-[8px] font-black uppercase tracking-[0.25em] text-cyan-400/90">
              Tactical 3D Esports
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-8 h-8 rounded-lg bg-[#111827]/95 hover:bg-cyan-600 border border-white/15 flex items-center justify-center cursor-pointer"
            aria-label="Controls and Sensitivity"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Toast Notice */}
      {toast && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 px-4 py-1.5 rounded-lg bg-[#0c1a2e]/95 border border-cyan-400/50 text-cyan-100 text-xs font-black shadow-lg">
          {toast}
        </div>
      )}

      {/* Callout Bubble */}
      {callout && (
        <div className="absolute top-16 right-4 z-30 px-3 py-1.5 rounded-lg bg-amber-500/95 text-black text-xs font-black shadow">
          {callout}
        </div>
      )}

      {/* LEFT NAVIGATION RAIL */}
      <nav className="absolute left-2 top-14 bottom-12 z-20 flex flex-col gap-1 w-[92px] sm:w-[116px] overflow-y-auto no-scrollbar">
        {([
          { id: 'HOME', label: 'Lobby', icon: Shield },
          { id: 'CHARACTERS', label: 'Characters', icon: User },
          { id: 'VAULT', label: 'Vault', icon: Shirt },
          { id: 'PETS', label: 'Pets', icon: PawPrint },
          { id: 'ARMORY', label: 'Armory', icon: Crosshair },
          { id: 'EVENTS', label: 'Prime Spin', icon: Gift },
          { id: 'MISSIONS', label: 'Missions', icon: Target },
          { id: 'PROFILE', label: 'Profile', icon: Trophy },
        ] as const).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-1.5 px-2 py-2 rounded-lg text-[10px] font-black uppercase border transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'bg-gradient-to-r from-amber-500 to-rose-600 text-white border-amber-200/60 shadow'
                  : 'bg-[#0b1224]/92 text-zinc-200 border-white/10 hover:bg-[#16213e]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* SUB-TAB DRAWER PANEL (Leaves right side & center open so 3D hero stays visible) */}
      {tab !== 'HOME' && (
        <aside className="absolute left-[100px] sm:left-[124px] top-14 bottom-12 z-20 w-[min(360px,calc(100vw-116px))] bg-[#080d1b]/94 border border-cyan-500/30 rounded-xl flex flex-col overflow-hidden shadow-2xl">
          <div className="px-3 py-2 border-b border-white/10 bg-[#0d152a] flex items-center justify-between shrink-0">
            <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300">{tab}</span>
            <button
              type="button"
              onClick={() => setTab('HOME')}
              className="text-[10px] font-black text-zinc-300 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2 text-[11px]">
            {/* CHARACTERS */}
            {tab === 'CHARACTERS' && (
              <>
                <div className="p-2 rounded-lg bg-[#111b33] border border-cyan-500/25 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-white">{equippedHero.name} · Lv.{profile.primeX.heroLevels[equippedHero.id] || 1}</span>
                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                      {equippedHero.skillType}
                    </span>
                  </div>
                  <p className="text-[10px] text-zinc-300 leading-snug">{equippedHero.skillName}: {equippedHero.skillDesc}</p>
                  <button
                    type="button"
                    onClick={() => {
                      const r = upgradeHero(equippedHero.id);
                      onProfileChange(r.profile);
                      flash(r.message);
                    }}
                    className="w-full py-1 rounded bg-emerald-500 text-black text-[10px] font-black cursor-pointer"
                  >
                    Upgrade Hero (Lv.{(profile.primeX.heroLevels[equippedHero.id] || 1) < 6 ? `${(profile.primeX.heroLevels[equippedHero.id] || 1) * 120} Coins` : 'MAX'})
                  </button>
                  <div className="grid grid-cols-3 gap-1 pt-1">
                    {([0, 1, 2] as const).map((slot) => (
                      <select
                        key={slot}
                        value={profile.primeX.skillSlots[slot]}
                        onChange={(e) => onProfileChange(setHeroSkillSlot(slot, e.target.value))}
                        className="bg-black/60 border border-white/15 rounded px-1 py-1 text-[9px] text-cyan-200 font-bold"
                      >
                        {PRIMEX_HEROES.map((h) => (
                          <option key={h.id} value={h.id}>S{slot + 1}: {h.name}</option>
                        ))}
                      </select>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PRIMEX_HEROES.map((h) => {
                    const owned = profile.primeX.ownedHeroes.includes(h.id);
                    const eq = profile.primeX.equippedHeroId === h.id;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => {
                          const r = buyOrEquipHero(h.id);
                          onProfileChange(r.profile);
                          flash(r.message);
                        }}
                        className={`text-left p-2 rounded-lg border cursor-pointer ${
                          eq ? 'bg-amber-500/20 border-amber-400' : 'bg-[#0f172a] border-white/10 hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-black text-white truncate">{h.name}</span>
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: h.accentHex }} />
                        </div>
                        <div className="text-[9px] text-zinc-400 truncate">{h.role} · {h.skillType}</div>
                        <div className="text-[9px] font-black mt-1 text-amber-300">
                          {eq ? 'Equipped' : owned ? 'Equip' : h.priceCoins > 0 ? `${h.priceCoins} Coins` : `${h.priceGems} Gems`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* VAULT */}
            {tab === 'VAULT' && (
              <>
                <div className="flex gap-1 overflow-x-auto no-scrollbar pb-1">
                  {VAULT_SLOTS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setVaultSlot(s.id)}
                      className={`px-2 py-1 rounded text-[9px] font-black whitespace-nowrap cursor-pointer ${
                        vaultSlot === s.id ? 'bg-cyan-500 text-black' : 'bg-white/10 text-zinc-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5">
                  {PRIMEX_VAULT_ITEMS.filter((v) => v.slot === vaultSlot).map((item) => {
                    const owned = profile.primeX.ownedVaultIds.includes(item.id);
                    const eq = item.slot !== 'bundle' && profile.primeX.equippedVault[item.slot] === item.id;
                    return (
                      <div key={item.id} className="p-2 rounded-lg bg-[#0f172a] border border-white/10 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 rounded border border-white/20 shrink-0" style={{ background: `linear-gradient(135deg, ${item.primaryHex}, ${item.accentHex})` }} />
                          <div className="min-w-0">
                            <div className="font-black text-white truncate">{item.name}</div>
                            <div className="text-[9px] text-zinc-400 truncate">{item.rarity} · {item.desc}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const r = buyOrEquipVaultItem(item.id);
                            onProfileChange(r.profile);
                            flash(r.message);
                          }}
                          className={`px-2 py-1 rounded text-[9px] font-black shrink-0 cursor-pointer ${
                            eq ? 'bg-emerald-500 text-black' : owned ? 'bg-white/15 text-white' : 'bg-amber-400 text-black'
                          }`}
                        >
                          {eq ? 'On' : owned ? 'Wear' : item.priceGems > 0 && item.priceCoins === 0 ? `${item.priceGems}G` : `${item.priceCoins}C`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* PETS */}
            {tab === 'PETS' && (
              <div className="space-y-1.5">
                {PRIMEX_PETS.map((pet) => {
                  const owned = profile.primeX.ownedPets.includes(pet.id);
                  const eq = profile.primeX.equippedPetId === pet.id;
                  return (
                    <div key={pet.id} className="p-2.5 rounded-lg bg-[#0f172a] border border-white/10 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-black text-white">{pet.name}</div>
                        <div className="text-[9px] text-cyan-300 font-bold">{pet.perkName}: {pet.perkDesc}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const r = buyOrEquipPet(pet.id);
                          onProfileChange(r.profile);
                          flash(r.message);
                        }}
                        className={`px-2.5 py-1 rounded text-[9px] font-black shrink-0 cursor-pointer ${
                          eq ? 'bg-emerald-500 text-black' : owned ? 'bg-white/15 text-white' : 'bg-amber-400 text-black'
                        }`}
                      >
                        {eq ? 'Active' : owned ? 'Select' : pet.priceGems > 0 && pet.priceCoins === 0 ? `${pet.priceGems}G` : `${pet.priceCoins}C`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ARMORY */}
            {tab === 'ARMORY' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1">
                  {PRIMEX_WEAPONS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedWeaponId(w.id)}
                      className={`p-1.5 rounded text-left border cursor-pointer ${
                        selectedWeaponId === w.id ? 'bg-rose-500/20 border-rose-400' : 'bg-[#0f172a] border-white/10'
                      }`}
                    >
                      <div className="font-black text-white text-[10px] truncate">{w.name}</div>
                      <div className="text-[9px] text-zinc-400">{w.class} · DMG {w.damage} · Evo Lv.{profile.primeX.weaponEvoLevels[w.id] || 1}</div>
                    </button>
                  ))}
                </div>
                {(() => {
                  const w = getWeaponById(selectedWeaponId);
                  const evoLv = profile.primeX.weaponEvoLevels[w.id] || 1;
                  return (
                    <div className="p-2 rounded-lg bg-[#111b33] border border-cyan-500/30 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-white">{w.name} ({w.class})</span>
                        <span className="text-[10px] font-black text-amber-300">Evo Lv.{evoLv}/3</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const r = upgradeWeaponEvo(w.id);
                          onProfileChange(r.profile);
                          flash(r.message);
                        }}
                        className="w-full py-1 rounded bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-white text-[10px] font-black cursor-pointer"
                      >
                        {evoLv < 3 ? `Upgrade Evo (${evoLv === 1 ? 6 : 12} Event Tokens)` : 'Evo MAXED'}
                      </button>
                      {w.skins.map((sk) => {
                        const owned = profile.primeX.ownedWeaponSkins.includes(sk.id);
                        const eq = profile.primeX.equippedWeaponSkins[w.id] === sk.id;
                        return (
                          <div key={sk.id} className="p-2 rounded bg-black/40 border border-white/10 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-black text-white text-[10px] truncate">{sk.name}</div>
                              <div className="text-[9px] text-cyan-200 truncate">{sk.evoPerks.join(' · ')}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const r = buyOrEquipWeaponSkin(w.id, sk.id);
                                onProfileChange(r.profile);
                                flash(r.message);
                              }}
                              className={`px-2 py-1 rounded text-[9px] font-black shrink-0 cursor-pointer ${
                                eq ? 'bg-emerald-500 text-black' : owned ? 'bg-white/15 text-white' : 'bg-amber-400 text-black'
                              }`}
                            >
                              {eq ? 'On' : owned ? 'Equip' : sk.priceGems > 0 && sk.priceCoins === 0 ? `${sk.priceGems}G` : `${sk.priceCoins}C`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* EVENTS & PRIME ROYALE SPIN */}
            {tab === 'EVENTS' && (
              <div className="space-y-2.5 text-center">
                {festival && (
                  <div className="p-2 rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-200 text-[10px] font-black">
                    {festival.emoji} {festival.name} Special Event Active
                  </div>
                )}
                <div className="relative w-36 h-36 mx-auto flex items-center justify-center">
                  <div
                    className="w-36 h-36 rounded-full border-4 border-amber-400 relative transition-transform duration-[1400ms] ease-out"
                    style={{
                      transform: `rotate(${spinDeg}deg)`,
                      background: 'conic-gradient(#06b6d4 0deg 45deg, #f43f5e 45deg 90deg, #a855f7 90deg 135deg, #f59e0b 135deg 180deg, #10b981 180deg 225deg, #3b82f6 225deg 270deg, #ec4899 270deg 315deg, #eab308 315deg 360deg)',
                    }}
                  >
                    <div className="absolute inset-6 rounded-full bg-[#0a0f1f] border border-white/25 flex items-center justify-center text-[9px] font-black text-amber-300">
                      PRIME<br />ROYALE
                    </div>
                  </div>
                  <div className="absolute -top-1 w-0 h-0 border-l-[6px] border-r-[6px] border-t-[12px] border-l-transparent border-r-transparent border-t-white" />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={spinning}
                    onClick={() => handleSpin(true)}
                    className="py-2 rounded-lg bg-emerald-500 text-black text-[10px] font-black cursor-pointer disabled:opacity-50"
                  >
                    Daily Free Spin
                  </button>
                  <button
                    type="button"
                    disabled={spinning}
                    onClick={() => handleSpin(false)}
                    className="py-2 rounded-lg bg-amber-400 text-black text-[10px] font-black cursor-pointer disabled:opacity-50"
                  >
                    Spin (80 Coins)
                  </button>
                </div>
                <div className="text-left space-y-1 pt-2 border-t border-white/10">
                  <div className="text-[10px] font-black text-cyan-300">Token Exchange ({profile.eventTokens} Tokens)</div>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        const r = exchangeEventTokenItem(10, 'gems');
                        onProfileChange(r.profile);
                        flash(r.message);
                      }}
                      className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-[9px] font-black cursor-pointer"
                    >
                      10 Tok → 25 Gems
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const r = exchangeEventTokenItem(6, 'coins');
                        onProfileChange(r.profile);
                        flash(r.message);
                      }}
                      className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-[9px] font-black cursor-pointer"
                    >
                      6 Tok → 220 Coins
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* MISSIONS */}
            {tab === 'MISSIONS' && (
              <div className="space-y-1.5">
                {profile.dailyMissions.map((m) => {
                  const ready = m.progress >= m.target && !m.claimed;
                  return (
                    <div key={m.id} className="p-2 rounded-lg bg-[#0f172a] border border-white/10 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-black text-white text-[10px] truncate">{m.label}</div>
                        <div className="text-[9px] text-zinc-400">{m.progress}/{m.target} · +{m.rewardCoins}C +{m.rewardGems || 5}G</div>
                      </div>
                      <button
                        type="button"
                        disabled={!ready}
                        onClick={() => {
                          onProfileChange(claimArcadeMission(m.id));
                          flash(`Claimed +${m.rewardCoins} Coins!`);
                        }}
                        className={`px-2 py-1 rounded text-[9px] font-black cursor-pointer shrink-0 ${
                          m.claimed ? 'bg-emerald-500/20 text-emerald-300' : ready ? 'bg-amber-400 text-black' : 'bg-white/10 text-zinc-500'
                        }`}
                      >
                        {m.claimed ? 'Done' : ready ? 'Claim' : 'Go'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* PROFILE */}
            {tab === 'PROFILE' && (
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-lg bg-[#111b33] border border-amber-400/35 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-white">{profile.playerName}</span>
                    <span className="inline-flex items-center gap-1 text-rose-400 text-[10px] font-black">
                      <Heart className="w-3 h-3" /> {profile.likes}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-mono text-cyan-300">UID: {profile.uid}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(profile.uid).catch(() => {});
                        setCopiedUid(true);
                        window.setTimeout(() => setCopiedUid(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 text-amber-300 font-black cursor-pointer"
                    >
                      {copiedUid ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedUid ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap pt-1">
                    {(['Rusher', 'Sniper', 'Support', 'IGL'] as PrimeXRoleTag[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => onProfileChange(setArcadeRoleTag(r))}
                        className={`px-2 py-0.5 rounded text-[9px] font-black cursor-pointer ${
                          profile.roleTag === r ? 'bg-amber-400 text-black' : 'bg-white/10 text-zinc-300'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="p-2 rounded-lg bg-[#0f172a] border border-white/10">
                    <div className="text-sm font-black text-amber-300">{profile.totalWins}</div>
                    <div className="text-[9px] text-zinc-400">Wins</div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#0f172a] border border-white/10">
                    <div className="text-sm font-black text-cyan-300">{profile.totalKills}</div>
                    <div className="text-[9px] text-zinc-400">KOs</div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#0f172a] border border-white/10">
                    <div className="text-sm font-black text-emerald-300">{profile.honorScore}</div>
                    <div className="text-[9px] text-zinc-400">Honor</div>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] font-black text-zinc-300 uppercase">Match History</div>
                  {profile.matchHistory.length === 0 ? (
                    <div className="text-[10px] text-zinc-500">No PrimeX matches yet. Hit START!</div>
                  ) : (
                    profile.matchHistory.slice(0, 6).map((m) => (
                      <div key={m.id} className="px-2 py-1.5 rounded bg-black/40 border border-white/10 flex items-center justify-between text-[10px]">
                        <span className="font-bold text-white uppercase">{m.mode} · #{m.rank}/{m.total}</span>
                        <span className={m.won ? 'text-amber-300 font-black' : 'text-zinc-400 font-bold'}>
                          {m.kills} KOs · {m.damage} DMG
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* RIGHT FRIENDS / SQUAD & START DOCK */}
      <aside className="absolute right-2 top-12 bottom-2 z-20 w-[168px] sm:w-[216px] flex flex-col justify-end gap-1.5 pointer-events-none max-h-[calc(100%-3.5rem)] overflow-hidden">
        {/* Squad / Friends Box */}
        <div className="bg-[#080d1b]/92 border border-white/15 rounded-xl p-1.5 sm:p-2 space-y-1 pointer-events-auto min-h-0 flex-1 max-h-[38%] overflow-y-auto no-scrollbar">
          <div className="flex items-center justify-between text-[9.5px] font-black uppercase text-cyan-300">
            <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" /> Squad ({1 + profile.squad.length}/4)</span>
            {roomCode && <span className="font-mono text-amber-300">{roomCode}</span>}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const r = addFriendByUid(uidSearch);
              onProfileChange(r.profile);
              flash(r.message);
              if (r.ok) setUidSearch('');
            }}
            className="flex gap-1"
          >
            <input
              value={uidSearch}
              onChange={(e) => setUidSearch(e.target.value)}
              placeholder="Add UID..."
              className="w-full px-1.5 py-1 rounded bg-black/60 border border-white/15 text-[9px] text-white"
            />
            <button type="submit" className="px-2 rounded bg-cyan-500 text-black text-[9px] font-black cursor-pointer">+</button>
          </form>
          <div className="space-y-1">
            {profile.friends.slice(0, 4).map((f) => {
              const invited = profile.squad.includes(f.uid);
              return (
                <div key={f.uid} className="flex items-center justify-between gap-1 text-[9.5px] bg-white/[0.05] px-1.5 py-1 rounded">
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{f.name}</div>
                    <div className="text-[8px] text-zinc-400">{f.status} · {f.rank}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onProfileChange(toggleSquadMember(f.uid))}
                    className={`px-1.5 py-0.5 rounded text-[8px] font-black cursor-pointer shrink-0 ${
                      invited ? 'bg-emerald-500 text-black' : 'bg-white/15 text-white'
                    }`}
                  >
                    {invited ? 'In' : '+'}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="flex gap-1 pt-0.5">
            {['Rush!', 'Hold!', 'Need Loot'].map((msg) => (
              <button
                key={msg}
                type="button"
                onClick={() => {
                  setCallout(`${profile.playerName}: ${msg}`);
                  window.setTimeout(() => setCallout(null), 2200);
                }}
                className="flex-1 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[8px] font-bold text-zinc-200 cursor-pointer"
              >
                {msg}
              </button>
            ))}
          </div>
        </div>

        {/* Mode / Map / Online Toggle + Golden START Button */}
        <div className="bg-[#080d1b]/94 border border-amber-400/35 rounded-xl p-1.5 sm:p-2 space-y-1 pointer-events-auto shrink-0">
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onToggleOnlineMode(false)}
              className={`py-1 rounded text-[9px] font-black inline-flex items-center justify-center gap-1 cursor-pointer ${
                !isOnlineMode ? 'bg-emerald-500 text-black' : 'bg-white/10 text-zinc-300'
              }`}
            >
              <WifiOff className="w-3 h-3" /> Offline
            </button>
            <button
              type="button"
              onClick={() => onToggleOnlineMode(true)}
              className={`py-1 rounded text-[9px] font-black inline-flex items-center justify-center gap-1 cursor-pointer ${
                isOnlineMode ? 'bg-cyan-500 text-black' : 'bg-white/10 text-zinc-300'
              }`}
            >
              <Wifi className="w-3 h-3" /> Online
            </button>
          </div>
          <select
            value={selectedMode}
            onChange={(e) => onSelectMode(e.target.value as PrimeXModeId)}
            className="w-full px-2 py-1.5 rounded-lg bg-black/75 border border-white/20 text-[10px] font-black text-white uppercase cursor-pointer"
          >
            <option value="br">Battle Royale (50P)</option>
            <option value="clash">4v4 Clash Squad</option>
            <option value="lone_wolf">1v1 Lone Wolf</option>
            <option value="training">Training Ground</option>
          </select>

          {selectedMode === 'br' && (
            <div className="grid grid-cols-3 gap-1">
              {(['solo', 'duo', 'squad'] as PrimeXTeamSize[]).map((ts) => (
                <button
                  key={ts}
                  type="button"
                  onClick={() => handleSetTeamSize(ts)}
                  className={`py-1 rounded text-[9px] font-black uppercase border cursor-pointer ${
                    teamSize === ts
                      ? 'bg-amber-400 text-black border-amber-200'
                      : 'bg-white/10 text-zinc-300 border-white/10'
                  }`}
                >
                  {ts}
                </button>
              ))}
            </div>
          )}

          {/* 6 Selectable 420m Maps */}
          <div className="grid grid-cols-2 gap-1 max-h-[76px] sm:max-h-[96px] overflow-y-auto pr-0.5">
            {PRIMEX_MAPS.map((m) => {
              const active = normMapId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMap(m.id)}
                  className={`px-1.5 py-1 rounded-md border text-left transition cursor-pointer ${
                    active
                      ? 'bg-[#12203b] border-cyan-400 text-white'
                      : 'bg-black/55 border-white/10 text-zinc-300 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: m.accentHex }} />
                    <span className="text-[8.5px] font-black truncate">{m.name.replace('Prime ', '')}</span>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="text-[8px] font-bold text-cyan-200/90 leading-tight px-0.5 truncate" title={activeMap.subtitle}>
            {activeMap.tagline}
          </div>

          <button
            type="button"
            onClick={onStartMatch}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:brightness-110 active:scale-[0.98] text-black text-sm font-black uppercase tracking-widest shadow-lg cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <Swords className="w-4 h-4" /> START
          </button>
        </div>
      </aside>

      {/* Bottom Center Hero Pill */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-lg bg-[#080d1b]/88 border border-white/15 flex items-center gap-2 text-[10px] font-black pointer-events-none">
        <Flame className="w-3.5 h-3.5 text-amber-400" />
        <span className="text-white">{equippedHero.name}</span>
        <span className="text-cyan-300">{equippedWeapon.name}</span>
        <span className="text-zinc-400 hidden sm:inline">Drag 360°</span>
      </div>

      {/* Unobtrusive Compact Lobby Banner (desktop/tablet Lobby Home only — never covers 3D hero or START) */}
      {tab === 'HOME' && effectiveAdConfig && !effectiveIsPhone && (
        <div className="hidden lg:block absolute bottom-10 left-[128px] right-[230px] z-10 max-w-[740px] mx-auto pointer-events-auto">
          <AdBannerSlot slot="home" adConfig={effectiveAdConfig} isPhoneDevice={effectiveIsPhone} compact />
        </div>
      )}

      <PrimeXSettingsModal
        open={settingsOpen}
        settings={profile.primeX.settings}
        onChange={(next) => onProfileChange(savePrimeXSettings(next))}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
};
