import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import {
  Crosshair,
  Zap,
  Settings,
  ArrowLeft,
  Camera,
  Car,
  RotateCw,
  Trophy,
  Flame,
  Wifi,
  ShoppingBag,
  Backpack,
  MessageSquare,
  Map as MapIcon,
  X,
  Wind,
  Bomb,
  Eye,
  Plane,
  ArrowUp,
  ArrowDown,
  PersonStanding,
  Footprints,
  Check,
  RotateCcw,
  Hand,
  Move,
} from 'lucide-react';
import { RealtimeChannel } from '@supabase/supabase-js';
import {
  ArcadeProfile,
  recordPrimeXMatch,
  savePrimeXSettings,
  triggerArcadeHaptic,
} from '../../services/arcadeService';
import {
  PRIMEX_HEROES,
  PRIMEX_LONE_WOLF_PRESETS,
  PRIMEX_VENDING_ITEMS,
  PRIMEX_WEAPONS,
  PrimeXMapId,
  PrimeXModeId,
  PrimeXTeamSize,
  PrimeXVendingItem,
  getHeroById,
  getMapById,
  getPetById,
  getWeaponById,
} from './primeXCatalog';
import { createPrimeXTexturePack } from './primeXTextures';
import {
  HumanoidRig,
  LootKind,
  VehicleRig,
  buildAirdropCrateMesh,
  buildFppWeaponViewModel,
  buildGlooWallMesh,
  buildHumanoidRig,
  buildMapScene,
  buildPetRig,
  createPrimeXWebGL,
  disposeObject3D,
  getDaytimeFogHex,
  groundHeightAt,
  hasLineOfSight,
  preloadPrimeXSoldierModels,
  scheduleNextFrame,
  surfaceHeightAt,
} from './PrimeXRenderer';
import { primeXAudio } from './primeXAudio';
import { PrimeXSettingsModal } from './PrimeXSettingsModal';

interface PrimeX3DGameProps {
  profile: ArcadeProfile;
  onProfileChange: (next: ArcadeProfile) => void;
  mode: PrimeXModeId;
  mapId: PrimeXMapId;
  isOnlineMode: boolean;
  realtimeChannel?: RealtimeChannel | null;
  onBackToLobby: () => void;
}

type MatchPhase = 'spawn' | 'plane' | 'drop' | 'play' | 'summary';

type HudBtnId =
  | 'joystick'
  | 'sprint'
  | 'backpack'
  | 'medkit'
  | 'inhaler'
  | 'gloo'
  | 'skill'
  | 'leftFire'
  | 'fire'
  | 'scope'
  | 'reload'
  | 'jump'
  | 'crouch'
  | 'prone'
  | 'grenade'
  | 'freeLook'
  | 'camSwitch';

interface HudBtnLayout {
  xPct: number;
  yPct: number;
  scale: number;
  opacity: number;
}

const HUD_LAYOUT_KEY = 'primex_custom_hud_v2';

// Ergonomic Free Fire Bottom-Left & Bottom-Right thumb arcs
const DEFAULT_HUD_LAYOUT: Record<HudBtnId, HudBtnLayout> = {
  // Bottom-Left arc (Movement, Support, Camera)
  joystick: { xPct: 14, yPct: 79, scale: 1.0, opacity: 0.92 },
  sprint: { xPct: 14, yPct: 57, scale: 0.94, opacity: 0.9 },
  camSwitch: { xPct: 24, yPct: 60, scale: 0.92, opacity: 0.92 },
  backpack: { xPct: 5.5, yPct: 62, scale: 0.92, opacity: 0.92 },
  medkit: { xPct: 5.5, yPct: 75, scale: 0.96, opacity: 0.94 },
  inhaler: { xPct: 5.5, yPct: 88, scale: 0.9, opacity: 0.9 },
  leftFire: { xPct: 8.5, yPct: 45, scale: 0.92, opacity: 0.9 },
  skill: { xPct: 26, yPct: 74, scale: 0.96, opacity: 0.94 },
  gloo: { xPct: 26, yPct: 88, scale: 0.96, opacity: 0.94 },
  // Bottom-Right arc (Combat & Stance)
  fire: { xPct: 84, yPct: 76, scale: 1.04, opacity: 0.96 },
  scope: { xPct: 92, yPct: 58, scale: 0.96, opacity: 0.94 },
  reload: { xPct: 81, yPct: 56, scale: 0.92, opacity: 0.92 },
  jump: { xPct: 94.5, yPct: 72, scale: 0.94, opacity: 0.94 },
  crouch: { xPct: 93, yPct: 86, scale: 0.94, opacity: 0.94 },
  prone: { xPct: 82.5, yPct: 91, scale: 0.9, opacity: 0.92 },
  grenade: { xPct: 72, yPct: 86, scale: 0.92, opacity: 0.92 },
  freeLook: { xPct: 72, yPct: 58, scale: 0.88, opacity: 0.9 },
};

const HUD_BTN_LABELS: Record<HudBtnId, string> = {
  joystick: 'Joystick',
  sprint: 'Run',
  camSwitch: 'TPP / FPP',
  backpack: 'Bag',
  medkit: 'Heal',
  inhaler: 'EP Boost',
  gloo: 'Gloo Wall',
  skill: 'Skill',
  leftFire: 'Left Fire',
  fire: 'Fire',
  scope: 'Scope',
  reload: 'Reload',
  jump: 'Jump',
  crouch: 'Crouch',
  prone: 'Prone',
  grenade: 'Grenade',
  freeLook: 'Look',
};

const ZONE_ROUNDS = [
  { startR: 210, endR: 135, waitSec: 45, shrinkSec: 30, dps: 2.0 },
  { startR: 135, endR: 78, waitSec: 35, shrinkSec: 25, dps: 3.5 },
  { startR: 78, endR: 34, waitSec: 30, shrinkSec: 20, dps: 5.5 },
  { startR: 34, endR: 8, waitSec: 25, shrinkSec: 20, dps: 9.0 },
] as const;

function loadHudLayout(): Record<HudBtnId, HudBtnLayout> {
  try {
    const raw = localStorage.getItem(HUD_LAYOUT_KEY);
    if (!raw) return { ...DEFAULT_HUD_LAYOUT };
    const parsed = JSON.parse(raw) as Partial<Record<HudBtnId, Partial<HudBtnLayout>>>;
    const out = { ...DEFAULT_HUD_LAYOUT };
    (Object.keys(DEFAULT_HUD_LAYOUT) as HudBtnId[]).forEach((k) => {
      const p = parsed[k];
      if (p && typeof p.xPct === 'number' && typeof p.yPct === 'number') {
        out[k] = {
          xPct: THREE.MathUtils.clamp(p.xPct, 4, 96),
          yPct: THREE.MathUtils.clamp(p.yPct, 8, 95),
          scale: THREE.MathUtils.clamp(typeof p.scale === 'number' ? p.scale : 1, 0.6, 1.4),
          opacity: THREE.MathUtils.clamp(typeof p.opacity === 'number' ? p.opacity : 0.92, 0.3, 1.0),
        };
      }
    });
    return out;
  } catch {
    return { ...DEFAULT_HUD_LAYOUT };
  }
}

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

interface BotEntity {
  id: string;
  squadId: string;
  name: string;
  team: 'enemy' | 'ally';
  weaponId: string;
  weaponName: string;
  hasWeapon: boolean;
  inPlane: boolean;
  ejectAt: number;
  chuteOpen: boolean;
  landed: boolean;
  dropTargetX: number;
  dropTargetZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  shield: number;
  state: 'loot' | 'roam' | 'engage' | 'cover' | 'rotate_zone';
  targetId: string | null;
  alive: boolean;
  rigIndex: number; // -1 if simulated off-screen (mobile 18-rig LOD pool)
  fireCd: number;
  firingFlash: number;
  moveAngle: number;
  changeDirTimer: number;
  dissolveTimer: number;
}

interface DamagePopup {
  id: number;
  text: string;
  xPct: number;
  yPct: number;
  isHead: boolean;
  life: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface ShieldWallEntity {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  life: number;
}

interface GrenadeEntity {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
}

interface TracerBeam {
  line: THREE.Line;
  life: number;
}

interface AirdropMarker {
  x: number;
  z: number;
  picked: boolean;
}

interface HudSnapshot {
  phase: MatchPhase;
  countdown: number;
  inPlaneCount: number;
  altitude: number;
  chuteOpen: boolean;
  planeLine: { ax: number; az: number; bx: number; bz: number; px: number; pz: number } | null;
  slotIds: [string, string, string];
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  ep: number;
  vestLv: 0 | 1 | 2 | 3;
  helmLv: 0 | 1 | 2 | 3;
  alive: number;
  total: number;
  kills: number;
  damage: number;
  survivalSec: number;
  tokens: number;
  zoneRadius: number;
  zonePhase: number;
  zoneTimer: number;
  zoneShrinking: boolean;
  outOfZone: boolean;
  inLowG: boolean;
  ammo: number;
  magSize: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadPct: number;
  activeSlot: 0 | 1 | 2;
  scopeLevel: 0 | 2 | 4;
  viewMode: 'tpp' | 'fpp';
  stance: 'stand' | 'crouch' | 'prone';
  autoSprint: boolean;
  medkits: number;
  inhalers: number;
  grenades: number;
  healingPct: number;
  shieldsLeft: number;
  skillCd: number;
  skillReady: boolean;
  inVehicle: boolean;
  nearVehicleKind: string | null;
  nearZipline: boolean;
  nearLaunchPad: boolean;
  nearVending: boolean;
  nearPortal: boolean;
  nearSlideTrack: boolean;
  nearLootLabel: string | null;
  onTransit: boolean;
  hitMarker: boolean;
  pingMs: number;
  compassDeg: number;
  feed: string[];
  damagePopups: DamagePopup[];
  clashScore: [number, number];
  clashRound: number;
  clashCash: number;
  clashBuyOpen: boolean;
  loneWolfPickOpen: boolean;
  loneWolfPicker: 'player' | 'enemy';
  vendingOpen: boolean;
  rank: number;
  won: boolean;
  rewards: { coins: number; gems: number; xp: number; leveledUp: boolean } | null;
  minimapDots: Array<{ x: number; z: number; kind: 'enemy' | 'ally' | 'veh' | 'vm' | 'airdrop' }>;
  playerPos: { x: number; z: number };
  airdropAlert: string | null;
  teamSize: PrimeXTeamSize;
}

const RIG_POOL_SIZE = 16;
const MOBILE_RIG_POOL_SIZE = 10;
const QUICK_CHATS = ['Push together!', 'I need a Medkit!', 'Enemy spotted!', 'Nice shot!', 'Wait for Zone!'];

export const PrimeX3DGame: React.FC<PrimeX3DGameProps> = ({
  profile,
  onProfileChange,
  mode,
  mapId,
  isOnlineMode,
  onBackToLobby,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hudEditOpen, setHudEditOpen] = useState(false);
  const [hudLayout, setHudLayout] = useState<Record<HudBtnId, HudBtnLayout>>(() => loadHudLayout());
  const [selectedHudBtn, setSelectedHudBtn] = useState<HudBtnId>('fire');
  const draggingHudRef = useRef<{ id: HudBtnId; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [backpackOpen, setBackpackOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const settingsRef = useRef(profile.primeX.settings);
  settingsRef.current = profile.primeX.settings;

  const teamSize: PrimeXTeamSize = (() => {
    try {
      const saved = localStorage.getItem('primex_br_team_size');
      if (saved === 'solo' || saved === 'duo' || saved === 'squad') return saved;
    } catch {}
    return 'squad';
  })();

  const hero = getHeroById(profile.primeX.equippedHeroId);
  const pet = getPetById(profile.primeX.equippedPetId);
  const mapDef = getMapById(mapId);
  const isClash = mode === 'clash';
  const isLoneWolf = mode === 'lone_wolf';
  const isTraining = mode === 'training';
  const isBR = mode === 'br';
  const initialTotal = isLoneWolf ? 2 : isClash ? 8 : isTraining ? 12 : 50;

  const slotsRef = useRef<[string, string, string]>(
    isBR
      ? ['', '', 'prime_katana']
      : [
          profile.primeX.equippedPrimaryWeaponId || 'prime_m4a1',
          profile.primeX.equippedSecondaryWeaponId || 'nova_mp5',
          'prime_katana',
        ]
  );
  const safeWeapon = (id: string) => getWeaponById(id || 'prime_katana');

  const inputRef = useRef({
    keys: new Set<string>(),
    joyX: 0,
    joyY: 0,
    firing: false,
    autoSprint: false,
    freeLook: false,
    freeLookYaw: 0,
    dragActive: false,
    lastDragX: 0,
    lastDragY: 0,
  });

  const actionRef = useRef<{
    reload: () => void;
    jump: () => void;
    toggleCrouch: () => void;
    toggleProne: () => void;
    toggleAutoSprint: () => void;
    toggleFreeLook: () => void;
    toggleScope: () => void;
    useMedkit: () => void;
    useInhaler: () => void;
    throwGrenade: () => void;
    deployShieldWall: () => void;
    useActiveSkill: () => void;
    toggleVehicle: () => void;
    boostVehicle: () => void;
    useZipline: () => void;
    useLaunchPad: () => void;
    usePortal: () => void;
    useSlideTrack: () => void;
    manualLoot: () => void;
    buyVending: (item: PrimeXVendingItem) => void;
    closeVending: () => void;
    openVending: () => void;
    switchSlot: (s: 0 | 1 | 2) => void;
    emote: () => void;
    quickChat: (msg: string) => void;
    buyClashWeapon: (wId: string) => void;
    buyClashItem: (kind: 'vest3' | 'gloo' | 'inhaler' | 'medkit') => void;
    closeClashBuy: () => void;
    pickLoneWolfPreset: (presetId: string) => void;
    skipSpawn: () => void;
    ejectPlane: () => void;
    openChute: () => void;
    toggleViewMode: () => void;
  }>({
    reload: () => {},
    jump: () => {},
    toggleCrouch: () => {},
    toggleProne: () => {},
    toggleAutoSprint: () => {},
    toggleFreeLook: () => {},
    toggleScope: () => {},
    useMedkit: () => {},
    useInhaler: () => {},
    throwGrenade: () => {},
    deployShieldWall: () => {},
    useActiveSkill: () => {},
    toggleVehicle: () => {},
    boostVehicle: () => {},
    useZipline: () => {},
    useLaunchPad: () => {},
    usePortal: () => {},
    useSlideTrack: () => {},
    manualLoot: () => {},
    buyVending: () => {},
    closeVending: () => {},
    openVending: () => {},
    switchSlot: () => {},
    emote: () => {},
    quickChat: () => {},
    buyClashWeapon: () => {},
    buyClashItem: () => {},
    closeClashBuy: () => {},
    pickLoneWolfPreset: () => {},
    skipSpawn: () => {},
    ejectPlane: () => {},
    openChute: () => {},
    toggleViewMode: () => {},
  });

  const [hud, setHud] = useState<HudSnapshot>({
    phase: isBR ? 'spawn' : 'play',
    countdown: isBR ? 5 : 0,
    inPlaneCount: isBR ? 50 : 0,
    altitude: isBR ? 78 : 0,
    chuteOpen: false,
    planeLine: null,
    slotIds: [...slotsRef.current] as [string, string, string],
    hp: 200,
    maxHp: 200,
    shield: isBR ? 0 : 60,
    maxShield: 100,
    ep: isBR ? 0 : 40,
    vestLv: isBR ? 0 : 1,
    helmLv: isBR ? 0 : 1,
    alive: initialTotal,
    total: initialTotal,
    kills: 0,
    damage: 0,
    survivalSec: 0,
    tokens: isBR ? 0 : 2,
    zoneRadius: isLoneWolf ? 24 : isClash ? 44 : 210,
    zonePhase: 1,
    zoneTimer: 45,
    zoneShrinking: false,
    outOfZone: false,
    inLowG: false,
    ammo: isBR ? 1 : 30,
    magSize: isBR ? 1 : 30,
    reserveAmmo: isBR ? 0 : 180,
    reloading: false,
    reloadPct: 0,
    activeSlot: isBR ? 2 : 0,
    scopeLevel: 0,
    viewMode: 'tpp',
    stance: 'stand',
    autoSprint: false,
    medkits: isBR ? 0 : 3,
    inhalers: isBR ? 0 : 2,
    grenades: isBR ? 0 : 2,
    healingPct: 0,
    shieldsLeft: isBR ? 0 : 4,
    skillCd: 0,
    skillReady: true,
    inVehicle: false,
    nearVehicleKind: null,
    nearZipline: false,
    nearLaunchPad: false,
    nearVending: false,
    nearPortal: false,
    nearSlideTrack: false,
    nearLootLabel: null,
    onTransit: false,
    hitMarker: false,
    pingMs: isOnlineMode ? 44 : 0,
    compassDeg: 0,
    feed: [],
    damagePopups: [],
    clashScore: [0, 0],
    clashRound: 1,
    clashCash: 1600,
    clashBuyOpen: isClash,
    loneWolfPickOpen: isLoneWolf,
    loneWolfPicker: 'player',
    vendingOpen: false,
    rank: 1,
    won: false,
    rewards: null,
    minimapDots: [],
    playerPos: { x: 0, z: 0 },
    airdropAlert: null,
    teamSize,
  });

  const finishMatch = useCallback(
    async (won: boolean, rank: number, total: number, kills: number, damage: number, survivalSec: number) => {
      if (won) primeXAudio.playVictory();
      const res = await recordPrimeXMatch({
        mode,
        mapId,
        rank,
        total,
        kills,
        damage,
        survivalSec,
        won,
      });
      onProfileChange(res.profile);
      setHud((h) => ({
        ...h,
        phase: 'summary',
        won,
        rank,
        kills,
        damage,
        survivalSec,
        rewards: {
          coins: res.coinsEarned,
          gems: res.gemsEarned,
          xp: res.xpEarned,
          leveledUp: res.leveledUp,
        },
      }));
    },
    [mode, mapId, onProfileChange]
  );

  useEffect(() => {
    primeXAudio.enabled = profile.primeX.settings.sfxEnabled;
  }, [profile.primeX.settings.sfxEnabled]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isFlatArena = isClash || isLoneWolf;
    const webgl = createPrimeXWebGL(container, settingsRef.current.graphicsPreset);
    const textures = createPrimeXTexturePack(webgl.maxAnisotropy);

    const scene = new THREE.Scene();
    const skyHaze = getDaytimeFogHex(mapDef.id, mapDef.fogHex);
    scene.background = new THREE.Color(skyHaze.hex);
    scene.fog = new THREE.FogExp2(skyHaze.hex, isLoneWolf ? 0.006 : isClash ? 0.0045 : skyHaze.density);
    scene.environment = webgl.envMap;

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.15,
      540
    );
    scene.add(camera);

    // Kick off cached GLB soldier preload (no-op if already loaded by Lobby)
    preloadPrimeXSoldierModels().catch(() => {});

    // First-Person foreground weapon viewmodel (visible only when player toggles FPP)
    const fppPivot = new THREE.Group();
    fppPivot.position.set(0.24, -0.22, -0.44);
    fppPivot.rotation.set(0, Math.PI, 0);
    fppPivot.visible = false;
    camera.add(fppPivot);
    let fppWeaponId = '';
    let fppWeaponBuilt: ReturnType<typeof buildFppWeaponViewModel> | null = null;
    const syncFppViewModel = (wId: string) => {
      if (wId === fppWeaponId && fppWeaponBuilt) return;
      fppWeaponId = wId;
      while (fppPivot.children.length > 0) {
        const ch = fppPivot.children[0];
        fppPivot.remove(ch);
        disposeObject3D(ch);
      }
      if (!wId) {
        fppWeaponBuilt = null;
        return;
      }
      const wDef = safeWeapon(wId);
      fppWeaponBuilt = buildFppWeaponViewModel(
        wDef,
        profile.primeX.equippedWeaponSkins[wId],
        profile.primeX.weaponEvoLevels[wId] || 1,
        textures
      );
      fppWeaponBuilt.group.scale.setScalar(0.85);
      fppPivot.add(fppWeaponBuilt.group);
    };

    const built = buildMapScene(mapDef, textures, webgl.isSoftwareGl, mode);
    scene.add(built.group);

    // Passive skills check (3 slots + equipped hero)
    const activeSkillIds = new Set([hero.id, ...profile.primeX.skillSlots]);
    const hasZaraPassive = activeSkillIds.has('zara');
    const hasNyxPassive = activeSkillIds.has('nyx');
    const hasElenaPassive = activeSkillIds.has('elena');

    // Reset slots cleanly for BR unarmed drop vs armed modes
    if (isBR) {
      slotsRef.current = ['', '', 'prime_katana'];
    } else {
      slotsRef.current = [
        profile.primeX.equippedPrimaryWeaponId || 'prime_m4a1',
        profile.primeX.equippedSecondaryWeaponId || 'nova_mp5',
        'prime_katana',
      ];
    }

    const maxHp = 200 + hero.maxHpBonus;
    let phase: MatchPhase = isBR ? 'spawn' : 'play';
    let phaseTimer = isBR ? 5 : 0;
    let chuteOpen = false;
    // Randomized diagonal Cargo Aeroplane flight path across the 420m island
    const planeAng = Math.random() * Math.PI * 2;
    const planeOffset = (Math.random() - 0.5) * 90;
    const pHalf = 205;
    const pDirX = Math.cos(planeAng);
    const pDirZ = Math.sin(planeAng);
    const planeStartX = -pDirX * pHalf - pDirZ * planeOffset;
    const planeStartZ = -pDirZ * pHalf + pDirX * planeOffset;
    const planeEndX = pDirX * pHalf - pDirZ * planeOffset;
    const planeEndZ = pDirZ * pHalf + pDirX * planeOffset;
    const planeYaw = Math.atan2(planeEndX - planeStartX, planeEndZ - planeStartZ);
    const planeAlt = 78;
    let planeT = 0;
    const planeDuration = 19;

    let px = 0;
    let pz = isLoneWolf ? 16 : isClash ? 26 : 0;
    let py = isFlatArena ? 0 : surfaceHeightAt(mapDef.id, built.surfaces, px, pz, 0, false);
    let vy = 0;
    let yaw = isFlatArena ? Math.PI : planeYaw;
    let pitch = 0.08;
    let hp = maxHp;
    let shield = isBR ? 0 : pet.id === 'frost_wing' ? 72 : 55;
    let maxShield = 100;
    let ep = isBR ? 0 : 40;
    let vestLv: 0 | 1 | 2 | 3 = isBR ? 0 : 1;
    let helmLv: 0 | 1 | 2 | 3 = isBR ? 0 : 1;
    let stance: 'stand' | 'crouch' | 'prone' = 'stand';
    let grounded = true;
    let activeSlot: 0 | 1 | 2 = isBR ? 2 : 0;
    let scopeLevel: 0 | 2 | 4 = 0;
    let viewMode: 'tpp' | 'fpp' = 'tpp';
    const ammoBySlot = [
      isBR ? 0 : safeWeapon(slotsRef.current[0]).magSize,
      isBR ? 0 : safeWeapon(slotsRef.current[1]).magSize,
      1,
    ];
    let reserveAmmo = isBR ? 0 : 180;
    let reloading = false;
    let reloadElapsed = 0;
    let medkits = isBR ? 0 : isLoneWolf ? 1 : 3;
    let inhalers = isBR ? 0 : 2;
    let grenades = isBR ? 0 : isLoneWolf ? 1 : 2;
    let healingElapsed = 0;
    let shieldsLeft = isBR ? 0 : isLoneWolf ? 3 : 4;
    let tokens = isBR ? 0 : 2;
    let skillCd = 0;
    let skillActiveTimer = 0;
    let kills = 0;
    let damage = 0;
    let survivalSec = 0;
    let fireCd = 0;
    let hitMarkerTimer = 0;
    let activeVehicle: VehicleRig | null = null;
    let matchEnded = false;
    let spawnGraceTimer = 0;
    let epTickTimer = 0;
    let pandaTickTimer = 0;
    let portalCd = 0;

    // 4 Timed Safe Zone Rounds (210->135->78->34->8m)
    let zonePhase = 1;
    let zoneTimer = isBR ? ZONE_ROUNDS[0].waitSec : 28;
    let zoneShrinking = false;
    let zoneRadius = isLoneWolf ? 24 : isClash ? 44 : ZONE_ROUNDS[0].startR;
    let nextZoneRadius = isLoneWolf ? 10 : isClash ? 12 : ZONE_ROUNDS[0].endR;

    // Transit animations (Zipline / Launch Pad / Slide Track)
    let transit: {
      kind: 'zip' | 'pad' | 'slide';
      t: number;
      dur: number;
      ax: number;
      ay: number;
      az: number;
      bx: number;
      by: number;
      bz: number;
      arcH: number;
    } | null = null;

    // Sky Airdrop Timer
    let airdropTimer = isBR ? 65 : 9999;
    let airdropFlying = false;
    let airdropDropDone = false;
    let airdropTargetX = 0;
    let airdropTargetZ = 0;
    let airdropAlert: string | null = null;
    let airdropAlertTimer = 0;
    const airdropMarkers: AirdropMarker[] = [];

    // Round states (Clash Squad Best-of-7, Lone Wolf Best-of-9)
    let clashScore: [number, number] = [0, 0];
    let clashRound = 1;
    let clashCash = 1600;
    let clashBuyOpen = isClash;
    let loneWolfPickOpen = isLoneWolf;
    let loneWolfPicker: 'player' | 'enemy' = 'player';
    let vendingOpen = false;
    let roundResetTimer = 0;

    const feed: string[] = [];
    const damagePopups: DamagePopup[] = [];
    let popupIdCounter = 1;
    const pushFeed = (txt: string) => {
      feed.unshift(txt);
      if (feed.length > 4) feed.pop();
    };

    const playerRig = buildHumanoidRig(
      hero,
      profile.primeX.equippedVault,
      safeWeapon(slotsRef.current[0]),
      profile.primeX.equippedWeaponSkins[slotsRef.current[0]],
      profile.primeX.weaponEvoLevels[slotsRef.current[0]] || 1,
      textures,
      0
    );
    playerRig.setArmed?.(!isBR);
    scene.add(playerRig.root);

    // Keep sculpted pet strictly in Lobby showcase — hide floating blue cross in combat!
    const petRig = buildPetRig(pet);
    petRig.root.visible = false;
    scene.add(petRig.root);

    const ballVel = new THREE.Vector3(0, 0, 0);
    const scratchA = new THREE.Vector3();
    const scratchB = new THREE.Vector3();

    // === MOBILE 10-RIG / DESKTOP 16-RIG LOD POOL (all 50 combatants simulated in logic) ===
    const isMobileViewport =
      typeof window !== 'undefined' &&
      (window.innerWidth < 900 || navigator.maxTouchPoints > 0);
    const botTotal = isLoneWolf ? 1 : isClash ? 7 : isTraining ? 11 : 49;
    const rigPoolSize = Math.min(isMobileViewport ? MOBILE_RIG_POOL_SIZE : RIG_POOL_SIZE, botTotal);
    const rigPool: HumanoidRig[] = [];
    for (let r = 0; r < rigPoolSize; r++) {
      const rHero = PRIMEX_HEROES[r % PRIMEX_HEROES.length];
      const rWep = PRIMEX_WEAPONS[r % 4];
      const rig = buildHumanoidRig(
        rHero,
        {
          headgear: r % 3 === 0 ? 'hg_phantom' : r % 5 === 0 ? 'hg_samurai' : 'hg_default',
          visor: r % 4 === 0 ? 'vs_neon' : 'vs_none',
          jacket: r % 4 === 0 ? 'jk_arctic' : 'jk_default',
          pants: 'pt_default',
          boots: 'bt_default',
          backpack: r % 3 === 0 ? 'bp_katana' : 'bp_default',
          parachute: 'pc_default',
        },
        rWep,
        rWep.skins[0].id,
        1,
        textures,
        r + 1
      );
      rig.root.visible = false;
      scene.add(rig.root);
      rigPool.push(rig);
    }

    const bots: BotEntity[] = [];
    const botNames = [
      'ShadowViper', 'NovaBot', 'KaitoOP', 'RohanX', 'ZaraPro', 'FrostByte',
      'AryanGG', 'NyxZero', 'CyberAce', 'Blaze7', 'EchoOP', 'ViperX',
      'Reaper99', 'KobraIND', 'TitanBoy', 'NeonQueen', 'HawkEye', 'FluxBR',
    ];

    for (let i = 0; i < botTotal; i++) {
      const isAlly =
        isClash ? i < 3 : isBR && teamSize === 'duo' ? i === 0 : isBR && teamSize === 'squad' ? i < 3 : false;
      const bWep = PRIMEX_WEAPONS[i % 4];
      const squadId = isClash || isLoneWolf
        ? isAlly ? 'player-squad' : 'enemy-squad'
        : teamSize === 'solo'
        ? `solo-${i}`
        : isAlly
        ? 'player-squad'
        : `sq-${Math.floor(i / (teamSize === 'duo' ? 2 : 4))}`;

      const poiTarget = mapDef.pois[i % mapDef.pois.length];
      const ang = (i / botTotal) * Math.PI * 2 + (i % 5) * 0.12;
      const rad = isLoneWolf ? 0 : isClash ? 10 : isTraining ? 18 + (i % 3) * 14 : 38 + (i % 6) * 24;
      const bx = isLoneWolf ? 0 : isClash ? ((i % 4) - 1.5) * 5.2 : isBR ? planeStartX : Math.cos(ang) * rad;
      const bz = isLoneWolf ? -16 : isClash ? (isAlly ? 24 : -24) : isBR ? planeStartZ : Math.sin(ang) * rad;
      const by = isFlatArena ? 0 : isBR ? planeAlt : groundHeightAt(mapDef.id, bx, bz);
      const botMaxHp = isLoneWolf ? 190 : isTraining ? 120 : 100 + (i % 5) * 12;
      const botShield = isBR ? 0 : isTraining ? 0 : isLoneWolf ? 60 : (i % 3) * 20;

      bots.push({
        id: `bot-${i}`,
        squadId,
        name: botNames[i % botNames.length] + (i >= botNames.length ? `_${i}` : ''),
        team: isAlly ? 'ally' : 'enemy',
        weaponId: bWep.id,
        weaponName: bWep.name,
        hasWeapon: !isBR,
        inPlane: isBR,
        ejectAt: 0.08 + (i / Math.max(1, botTotal)) * 0.78 + (Math.random() - 0.5) * 0.04,
        chuteOpen: false,
        landed: !isBR,
        dropTargetX: poiTarget.x + (Math.random() - 0.5) * 38,
        dropTargetZ: poiTarget.z + (Math.random() - 0.5) * 38,
        x: bx,
        y: by,
        z: bz,
        yaw: isBR ? planeYaw : ang,
        hp: botMaxHp,
        maxHp: botMaxHp,
        shield: botShield,
        state: isBR ? 'loot' : 'roam',
        targetId: null,
        alive: true,
        rigIndex: -1,
        fireCd: 0.7 + Math.random() * 1.4,
        firingFlash: 0,
        moveAngle: Math.random() * Math.PI * 2,
        changeDirTimer: 1.4 + Math.random() * 2.4,
        dissolveTimer: 0,
      });
    }

    const sparks: SparkParticle[] = [];
    const shieldWalls: ShieldWallEntity[] = [];
    const grenadesList: GrenadeEntity[] = [];
    const tracers: TracerBeam[] = [];
    const sparkGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const grenGeo = new THREE.SphereGeometry(0.22, 8, 8);
    const grenMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.6 });

    const spawnSparks = (pos: THREE.Vector3, color: string, count = 8) => {
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color }));
        m.position.copy(pos);
        scene.add(m);
        sparks.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 9,
          vy: 2 + Math.random() * 5.5,
          vz: (Math.random() - 0.5) * 9,
          life: 0.45,
        });
      }
    };

    const spawnTracer = (from: THREE.Vector3, to: THREE.Vector3, color: string) => {
      const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
      scene.add(line);
      tracers.push({ line, life: 0.085 });
    };

    const dropLootCrate = (lx: number, lz: number) => {
      const ly = isFlatArena ? 0 : groundHeightAt(mapDef.id, lx, lz);
      const kinds: LootKind[] = ['medkit', 'inhaler', 'ammo', 'token', 'gloo'];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const color = kind === 'medkit' ? '#10b981' : kind === 'inhaler' ? '#facc15' : kind === 'gloo' ? '#06b6d4' : '#f59e0b';
      const lGroup = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.45, 0.75),
        new THREE.MeshStandardMaterial({ map: textures.woodCrateMap, roughness: 0.6 })
      );
      box.position.y = 0.24;
      lGroup.add(box);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 6, 18), new THREE.MeshBasicMaterial({ color }));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.08;
      lGroup.add(halo);
      lGroup.position.set(lx, ly, lz);
      scene.add(lGroup);
      built.lootMeshes.push({ id: `drop-${Date.now()}-${Math.random()}`, kind, x: lx, y: ly, z: lz, mesh: lGroup, picked: false });
    };

    const collideWorld = (nx: number, nz: number, curY: number, radius = 0.52): [number, number] => {
      const bound = isLoneWolf ? 21 : isClash ? 45 : mapDef.size * 0.48;
      let cx = THREE.MathUtils.clamp(nx, -bound, bound);
      let cz = THREE.MathUtils.clamp(nz, -bound, bound);
      for (let i = 0; i < built.colliders.length; i++) {
        const c = built.colliders[i];
        const lo = c.minY ?? -10;
        const hi = c.maxY ?? lo + c.height;
        // Skip wall collisions if player/bot is standing cleanly on top of rooftop!
        if (curY >= hi - 0.2 || curY + 1.6 < lo) continue;
        if (cx > c.minX - radius && cx < c.maxX + radius && cz > c.minZ - radius && cz < c.maxZ + radius) {
          const dLeft = Math.abs(cx - (c.minX - radius));
          const dRight = Math.abs(c.maxX + radius - cx);
          const dTop = Math.abs(cz - (c.minZ - radius));
          const dBottom = Math.abs(c.maxZ + radius - cz);
          const minD = Math.min(dLeft, dRight, dTop, dBottom);
          if (minD === dLeft) cx = c.minX - radius;
          else if (minD === dRight) cx = c.maxX + radius;
          else if (minD === dTop) cz = c.minZ - radius;
          else cz = c.maxZ + radius;
        }
      }
      // Solid curved Gloo Wall collision
      for (let i = 0; i < shieldWalls.length; i++) {
        const sw = shieldWalls[i];
        if (Math.hypot(cx - sw.x, cz - sw.z) < 2.2 && Math.abs(curY - sw.y) < 2.5) {
          const dx = cx - sw.x;
          const dz = cz - sw.z;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          cx = sw.x + (dx / len) * 2.25;
          cz = sw.z + (dz / len) * 2.25;
        }
      }
      return [cx, cz];
    };

    const collectLoot = (lm: (typeof built.lootMeshes)[number]) => {
      lm.picked = true;
      lm.mesh.visible = false;
      primeXAudio.playReload();
      if (lm.kind === 'airdrop') {
        slotsRef.current[0] = 'phantom_awm';
        ammoBySlot[0] = getWeaponById('phantom_awm').magSize;
        reserveAmmo += 36;
        vestLv = 3;
        helmLv = 3;
        maxShield = 120;
        shield = 120;
        shieldsLeft += 2;
        tokens += 3;
        const m = airdropMarkers.find((a) => Math.hypot(a.x - lm.x, a.z - lm.z) < 2);
        if (m) m.picked = true;
        pushFeed('AIRDROP CLAIMED: Phantom-AWM + Lv.3 Armor!');
      } else if (lm.kind === 'medkit') {
        medkits += 1;
        pushFeed('+1 Medkit');
      } else if (lm.kind === 'inhaler') {
        inhalers += 1;
        pushFeed('+1 Inhaler');
      } else if (lm.kind === 'vest') {
        const t = lm.tier || 2;
        if (t >= vestLv) {
          vestLv = t;
          maxShield = t === 3 ? 120 : t === 2 ? 90 : 65;
          shield = Math.max(shield, maxShield);
        }
        pushFeed(`Lv.${t} Vest Equipped`);
      } else if (lm.kind === 'helmet') {
        const t = lm.tier || 2;
        helmLv = Math.max(helmLv, t) as 1 | 2 | 3;
        pushFeed(`Lv.${helmLv} Helmet Equipped`);
      } else if (lm.kind === 'gloo') {
        shieldsLeft += 2;
        pushFeed('+2 Gloo Walls');
      } else if (lm.kind === 'token') {
        tokens += 2;
        pushFeed('+2 Prime Tokens');
      } else if (lm.kind === 'ammo') {
        reserveAmmo += 60;
        pushFeed('+60 Ammo');
      } else if (lm.kind === 'rifle') {
        const wid = lm.weaponId || (['prime_m4a1', 'viper_ak', 'nova_mp5', 'titan_m1887', 'phantom_awm'][Math.floor(Math.random() * 5)]);
        const targetSlot: 0 | 1 = !slotsRef.current[0] ? 0 : !slotsRef.current[1] ? 1 : 0;
        slotsRef.current[targetSlot] = wid;
        ammoBySlot[targetSlot] = getWeaponById(wid).magSize;
        reserveAmmo += 45;
        if (activeSlot === 2 || !slotsRef.current[activeSlot]) {
          activeSlot = targetSlot;
        }
        playerRig.setArmed?.(true);
        pushFeed(`Looted ${getWeaponById(wid).name}!`);
      }
    };

    const resetRoundPositions = () => {
      px = 0;
      pz = isLoneWolf ? 16 : 26;
      py = 0;
      vy = 0;
      yaw = Math.PI;
      hp = maxHp;
      shield = vestLv === 3 ? 110 : 75;
      ep = 40;
      bots.forEach((b, idx) => {
        b.alive = true;
        b.hp = b.maxHp;
        b.shield = isLoneWolf ? 60 : 40;
        b.x = isLoneWolf ? 0 : ((idx % 4) - 1.5) * 5.2;
        b.z = isLoneWolf ? -16 : b.team === 'ally' ? 24 : -24;
        b.y = 0;
      });
      shieldWalls.forEach((sw) => scene.remove(sw.mesh));
      shieldWalls.length = 0;
    };

    const applyPlayerDamage = (rawAmt: number, attackerName: string) => {
      if (matchEnded || phase !== 'play' || spawnGraceTimer > 0) return;
      const helmMit = helmLv === 3 ? 0.72 : helmLv === 2 ? 0.82 : helmLv === 1 ? 0.92 : 1;
      let amt = rawAmt * helmMit;
      if (skillActiveTimer > 0 && hero.id === 'rohan') amt *= 0.65;
      if (shield > 0) {
        const absorb = Math.min(shield, amt * 0.72);
        shield -= absorb;
        amt -= absorb;
      }
      hp = Math.max(0, hp - amt);
      if (hp <= 0) {
        if (isLoneWolf || isClash) {
          clashScore = [clashScore[0], clashScore[1] + 1];
          const winTarget = isLoneWolf ? 5 : 4;
          pushFeed(`${attackerName} won Round ${clashRound}!`);
          if (clashScore[1] >= winTarget) {
            matchEnded = true;
            finishMatch(false, 2, isLoneWolf ? 2 : 8, kills, damage, survivalSec);
          } else {
            clashRound += 1;
            clashCash += 1400;
            if (isClash) clashBuyOpen = true;
            if (isLoneWolf) {
              loneWolfPicker = loneWolfPicker === 'player' ? 'enemy' : 'player';
              if (loneWolfPicker === 'enemy') {
                const p = PRIMEX_LONE_WOLF_PRESETS[clashRound % PRIMEX_LONE_WOLF_PRESETS.length];
                slotsRef.current[0] = p.primaryId;
                slotsRef.current[1] = p.secondaryId;
                ammoBySlot[0] = getWeaponById(p.primaryId).magSize;
                ammoBySlot[1] = getWeaponById(p.secondaryId).magSize;
                pushFeed(`Opponent chose ${p.name}!`);
              } else {
                loneWolfPickOpen = true;
              }
            }
            resetRoundPositions();
          }
        } else {
          matchEnded = true;
          const aliveEnemies = bots.filter((b) => b.alive && b.team === 'enemy').length;
          finishMatch(false, aliveEnemies + 1, botTotal + 1, kills, damage, survivalSec);
        }
      }
    };

    // === ACTIONS ===
    actionRef.current = {
      reload: () => {
        const w = getWeaponById(slotsRef.current[activeSlot]);
        if (reloading || w.class === 'MELEE' || ammoBySlot[activeSlot] >= w.magSize || reserveAmmo <= 0) return;
        reloading = true;
        reloadElapsed = 0;
        primeXAudio.playReload();
      },
      jump: () => {
        if (transit) return;
        if (grounded && !activeVehicle) {
          const inLowG = built.lowGZones.some((z) => Math.hypot(px - z.x, pz - z.z) <= z.radius);
          vy = inLowG ? 14.5 : 8.2;
          grounded = false;
          stance = 'stand';
        }
      },
      toggleCrouch: () => {
        stance = stance === 'crouch' ? 'stand' : 'crouch';
      },
      toggleProne: () => {
        stance = stance === 'prone' ? 'stand' : 'prone';
      },
      toggleAutoSprint: () => {
        inputRef.current.autoSprint = !inputRef.current.autoSprint;
      },
      toggleFreeLook: () => {
        inputRef.current.freeLook = !inputRef.current.freeLook;
        if (!inputRef.current.freeLook) inputRef.current.freeLookYaw = 0;
      },
      toggleScope: () => {
        const w = getWeaponById(slotsRef.current[activeSlot]);
        if (w.class === 'MELEE') return;
        scopeLevel = scopeLevel === 0 ? (w.class === 'SR' ? 4 : 2) : scopeLevel === 2 ? 4 : 0;
      },
      toggleViewMode: () => {
        viewMode = viewMode === 'tpp' ? 'fpp' : 'tpp';
        triggerArcadeHaptic(12);
      },
      useMedkit: () => {
        if (medkits <= 0 || healingElapsed > 0 || hp >= maxHp) return;
        healingElapsed = 0.01;
        medkits -= 1;
        pushFeed('Using Medkit...');
      },
      useInhaler: () => {
        if (inhalers <= 0) return;
        inhalers -= 1;
        hp = Math.min(maxHp, hp + 35);
        ep = Math.min(100, ep + 45);
        primeXAudio.playReload();
        pushFeed('Inhaler: +35 HP / +45 EP!');
      },
      throwGrenade: () => {
        if (grenades <= 0 || phase !== 'play') return;
        grenades -= 1;
        const m = new THREE.Mesh(grenGeo, grenMat);
        m.position.set(px, py + 1.6, pz);
        scene.add(m);
        grenadesList.push({
          mesh: m,
          x: px,
          y: py + 1.6,
          z: pz,
          vx: Math.sin(yaw) * 18,
          vy: 8.5,
          vz: Math.cos(yaw) * 18,
          fuse: 1.65,
        });
        pushFeed('Frag Grenade Out!');
      },
      deployShieldWall: () => {
        if (shieldsLeft <= 0 || phase !== 'play') return;
        shieldsLeft -= 1;
        const wx = px + Math.sin(yaw) * 3.8;
        const wz = pz + Math.cos(yaw) * 3.8;
        const wy = isFlatArena ? 0 : surfaceHeightAt(mapDef.id, built.surfaces, wx, wz, py, false);
        const wall = buildGlooWallMesh();
        wall.position.set(wx, wy + 1.25, wz);
        wall.rotation.y = yaw;
        scene.add(wall);
        shieldWalls.push({ mesh: wall, x: wx, y: wy, z: wz, yaw, hp: 280, life: 22 });
        primeXAudio.playShieldWall();
        triggerArcadeHaptic(24);
      },
      useActiveSkill: () => {
        if (skillCd > 0 || phase !== 'play') return;
        const cdScale = pet.id === 'neon_kitsune' ? 0.88 : 1;
        skillCd = Math.max(10, Math.round((hero.cooldownSec || 20) * cdScale));
        skillActiveTimer = 6;
        if (hero.id === 'kael') {
          shield = Math.min(maxShield, shield + 45);
          pushFeed('Aegis Surge: +45 Shield & Speed!');
        } else if (hero.id === 'vex' || hero.id === 'sora') {
          hp = Math.min(maxHp, hp + 50);
          pushFeed(`${hero.skillName}: +50 HP!`);
        } else if (hero.id === 'aryan') {
          ammoBySlot[activeSlot] = getWeaponById(slotsRef.current[activeSlot]).magSize;
          pushFeed('Nitro Dash: Instant Reload + Boost!');
        } else {
          shield = Math.min(maxShield, shield + 25);
          pushFeed(`${hero.skillName} Activated!`);
        }
        primeXAudio.playReload();
      },
      toggleVehicle: () => {
        if (activeVehicle) {
          activeVehicle = null;
          px += 2.2;
          return;
        }
        const near = built.vehicles.find((v) => Math.hypot(v.x - px, v.z - pz) < 5.2);
        if (near) {
          activeVehicle = near;
          scopeLevel = 0;
          pushFeed(`Driving ${near.kind.toUpperCase()}`);
        }
      },
      boostVehicle: () => {
        if (activeVehicle) activeVehicle.speed = Math.min(34, activeVehicle.speed + 14);
      },
      useZipline: () => {
        if (transit) return;
        const z = built.ziplines.find(
          (zl) => Math.hypot(px - zl.ax, pz - zl.az) < 6.5 || Math.hypot(px - zl.bx, pz - zl.bz) < 6.5
        );
        if (!z) return;
        const fromA = Math.hypot(px - z.ax, pz - z.az) <= Math.hypot(px - z.bx, pz - z.bz);
        transit = {
          kind: 'zip',
          t: 0,
          dur: Math.max(1.2, Math.hypot(z.bx - z.ax, z.bz - z.az) / 24),
          ax: fromA ? z.ax : z.bx,
          ay: fromA ? z.ay : z.by,
          az: fromA ? z.az : z.bz,
          bx: fromA ? z.bx : z.ax,
          by: fromA ? z.by : z.ay,
          bz: fromA ? z.bz : z.az,
          arcH: 1.5,
        };
        pushFeed('Zipline Glide!');
      },
      useLaunchPad: () => {
        if (transit) return;
        const p = built.launchPads.find((lp) => Math.hypot(px - lp.x, pz - lp.z) < 5.5);
        if (!p) return;
        const ty = groundHeightAt(mapDef.id, p.targetX, p.targetZ);
        transit = { kind: 'pad', t: 0, dur: 2.3, ax: px, ay: py, az: pz, bx: p.targetX, by: ty, bz: p.targetZ, arcH: 34 };
        pushFeed('LAUNCHED!');
      },
      usePortal: () => {
        if (portalCd > 0) return;
        const p = built.portals.find((pt) => Math.hypot(px - pt.x, pz - pt.z) < 5.2);
        if (!p) return;
        px = p.destX;
        pz = p.destZ;
        py = groundHeightAt(mapDef.id, px, pz);
        portalCd = 2.0;
        scratchA.set(px, py + 1.2, pz);
        spawnSparks(scratchA, p.color, 14);
        pushFeed('Teleported!');
      },
      useSlideTrack: () => {
        if (transit || !built.slideTracks.length) return;
        const pts = built.slideTracks[0].points;
        const start = pts[0];
        const end = pts[pts.length - 1];
        transit = { kind: 'slide', t: 0, dur: 3.4, ax: start.x, ay: start.y, az: start.z, bx: end.x, by: end.y, bz: end.z, arcH: 1 };
        pushFeed('Fast Slide-Track!');
      },
      manualLoot: () => {
        const near = built.lootMeshes.find((lm) => !lm.picked && Math.hypot(lm.x - px, lm.z - pz) < 3.8);
        if (near) collectLoot(near);
      },
      openVending: () => {
        vendingOpen = true;
      },
      closeVending: () => {
        vendingOpen = false;
      },
      buyVending: (item) => {
        if (tokens < item.cost) return;
        tokens -= item.cost;
        if (item.kind === 'weapon' && item.weaponId) {
          slotsRef.current[0] = item.weaponId;
          ammoBySlot[0] = getWeaponById(item.weaponId).magSize;
          reserveAmmo += 45;
        } else if (item.kind === 'gloo') {
          shieldsLeft += item.amount;
        } else if (item.kind === 'vest3') {
          vestLv = 3;
          maxShield = 120;
          shield = 120;
        } else if (item.kind === 'helmet3') {
          helmLv = 3;
        } else if (item.kind === 'medkit') {
          medkits += item.amount;
        } else if (item.kind === 'inhaler') {
          inhalers += item.amount;
        } else if (item.kind === 'revive') {
          hp = maxHp;
          shield = maxShield;
        }
        primeXAudio.playReload();
        pushFeed(`Bought ${item.name}!`);
      },
      switchSlot: (s) => {
        activeSlot = s;
        reloading = false;
        scopeLevel = 0;
      },
      emote: () => {
        pushFeed(`${profile.playerName} dropped an emote!`);
      },
      quickChat: (msg) => {
        pushFeed(`${profile.playerName}: ${msg}`);
      },
      buyClashWeapon: (wId) => {
        const w = getWeaponById(wId);
        if (clashCash < w.priceClash) return;
        clashCash -= w.priceClash;
        slotsRef.current[0] = w.id;
        ammoBySlot[0] = w.magSize;
        reserveAmmo = 180;
        primeXAudio.playReload();
        pushFeed(`Equipped ${w.name}`);
      },
      buyClashItem: (kind) => {
        const cost = kind === 'vest3' ? 800 : kind === 'gloo' ? 300 : 250;
        if (clashCash < cost) return;
        clashCash -= cost;
        if (kind === 'vest3') {
          vestLv = 3;
          maxShield = 120;
          shield = 120;
        } else if (kind === 'gloo') shieldsLeft += 2;
        else if (kind === 'inhaler') inhalers += 2;
        else medkits += 1;
        primeXAudio.playReload();
      },
      closeClashBuy: () => {
        clashBuyOpen = false;
      },
      pickLoneWolfPreset: (presetId) => {
        const p = PRIMEX_LONE_WOLF_PRESETS.find((x) => x.id === presetId) || PRIMEX_LONE_WOLF_PRESETS[0];
        slotsRef.current[0] = p.primaryId;
        slotsRef.current[1] = p.secondaryId;
        ammoBySlot[0] = getWeaponById(p.primaryId).magSize;
        ammoBySlot[1] = getWeaponById(p.secondaryId).magSize;
        loneWolfPickOpen = false;
        pushFeed(`Round ${clashRound}: ${p.name}!`);
      },
      skipSpawn: () => {
        if (phase === 'spawn') {
          phase = 'plane';
          planeT = 0;
          px = planeStartX;
          pz = planeStartZ;
          py = planeAlt;
          yaw = planeYaw;
          built.airdropPlane.visible = true;
          pushFeed('Boarding Tactical Cargo Plane! Pick your drop!');
        }
      },
      ejectPlane: () => {
        if (phase === 'plane') {
          phase = 'drop';
          chuteOpen = false;
          grounded = false;
          built.airdropPlane.visible = planeT < 0.96;
          pushFeed('Ejected! Steer to a town & loot fast!');
        }
      },
      openChute: () => {
        if (phase === 'drop' && !chuteOpen) {
          chuteOpen = true;
          pushFeed('Parachute Deployed!');
        }
      },
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      inputRef.current.keys.add(k);
      if (k === 'r') actionRef.current.reload();
      if (k === ' ') {
        if (phase === 'plane') actionRef.current.ejectPlane();
        else if (phase === 'drop') actionRef.current.openChute();
        else actionRef.current.jump();
      }
      if (k === 'c') actionRef.current.toggleCrouch();
      if (k === 'z') actionRef.current.toggleProne();
      if (k === 'g') actionRef.current.deployShieldWall();
      if (k === 'q') actionRef.current.useActiveSkill();
      if (k === 'e') {
        if (phase === 'plane') actionRef.current.ejectPlane();
        else actionRef.current.useZipline();
      }
      if (k === 'f') {
        if (phase === 'plane') actionRef.current.ejectPlane();
        else actionRef.current.toggleVehicle();
      }
      if (k === '1') actionRef.current.switchSlot(0);
      if (k === '2') actionRef.current.switchSlot(1);
      if (k === '3') actionRef.current.switchSlot(2);
    };
    const onKeyUp = (e: KeyboardEvent) => inputRef.current.keys.delete(e.key.toLowerCase());
    const onLook = (e: Event) => {
      const d = (e as CustomEvent<{ dx: number; dy: number }>).detail;
      if (inputRef.current.freeLook) {
        inputRef.current.freeLookYaw = THREE.MathUtils.clamp(inputRef.current.freeLookYaw - d.dx * 0.0055, -2.2, 2.2);
      } else {
        yaw -= d.dx * 0.0055;
      }
      pitch = THREE.MathUtils.clamp(pitch + d.dy * 0.0038, -0.45, 0.72);
    };
    const onResize = () => {
      if (!container) return;
      camera.aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      webgl.renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('primex-look', onLook);
    window.addEventListener('resize', onResize);

    const rafRef = { current: 0 };
    let lastTs = performance.now();
    let hudTick = 0;

    // Pre-allocated temp vectors (reused across frames to eliminate GC spikes)
    const camTarget = new THREE.Vector3();
    const camPos = new THREE.Vector3();
    const rayDir = new THREE.Vector3();
    const muzzleWorld = new THREE.Vector3();
    const hitPoint = new THREE.Vector3();

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (matchEnded) {
        webgl.renderer.render(scene, camera);
        scheduleNextFrame(webgl.isSoftwareGl, rafRef, tick);
        return;
      }

      if (spawnGraceTimer > 0) spawnGraceTimer = Math.max(0, spawnGraceTimer - dt);
      if (portalCd > 0) portalCd = Math.max(0, portalCd - dt);
      if (roundResetTimer > 0) roundResetTimer = Math.max(0, roundResetTimer - dt);
      if (airdropAlertTimer > 0) {
        airdropAlertTimer -= dt;
        if (airdropAlertTimer <= 0) airdropAlert = null;
      }

      // EP -> HP Passive Regeneration
      if (phase === 'play' && ep > 0 && hp < maxHp) {
        epTickTimer += dt;
        if (epTickTimer >= 1.2) {
          epTickTimer = 0;
          ep = Math.max(0, ep - 2);
          hp = Math.min(maxHp, hp + 2);
        }
      }
      // Panda Bot Pet perk
      if (phase === 'play' && pet.id === 'panda_bot' && hp < maxHp) {
        pandaTickTimer += dt;
        if (pandaTickTimer >= 3.0) {
          pandaTickTimer = 0;
          hp = Math.min(maxHp, hp + 2);
        }
      }

      // Spawn Island -> Tactical Cargo Aeroplane -> Free-Fall / Parachute Drop -> Unarmed Looting!
      if (phase === 'spawn') {
        phaseTimer -= dt;
        if (phaseTimer <= 0) {
          actionRef.current.skipSpawn();
        }
      } else if (phase === 'plane') {
        survivalSec += dt;
        planeT += dt / planeDuration;
        px = THREE.MathUtils.lerp(planeStartX, planeEndX, Math.min(1, planeT));
        pz = THREE.MathUtils.lerp(planeStartZ, planeEndZ, Math.min(1, planeT));
        py = planeAlt;
        built.airdropPlane.visible = true;
        built.airdropPlane.position.set(px, py, pz);
        built.airdropPlane.rotation.y = planeYaw;
        if (planeT >= 0.94) {
          actionRef.current.ejectPlane();
        }
      } else if (phase === 'drop') {
        survivalSec += dt;
        // Keep plane flying across & fading off after player ejects
        if (planeT < 1.08) {
          planeT += dt / planeDuration;
          built.airdropPlane.visible = true;
          built.airdropPlane.position.set(
            THREE.MathUtils.lerp(planeStartX, planeEndX, planeT),
            planeAlt,
            THREE.MathUtils.lerp(planeStartZ, planeEndZ, planeT)
          );
          built.airdropPlane.rotation.y = planeYaw;
        } else if (!airdropFlying) {
          built.airdropPlane.visible = false;
        }
        const gY = surfaceHeightAt(mapDef.id, built.surfaces, px, pz, 0, false);
        const agl = py - gY;
        if (!chuteOpen && agl <= 45) {
          chuteOpen = true;
          pushFeed('Parachute Auto-Deployed!');
        }
        const dropSpeed = chuteOpen ? (pet.id === 'volt_falcon' ? 9.8 : 8.2) : 16.5;
        const steerSpeed = chuteOpen ? 19.5 : 23.0;
        py -= dropSpeed * dt;
        // Steer with joystick/WASD relative to look yaw
        let sf = 1;
        let sr = 0;
        if (Math.hypot(inputRef.current.joyX, inputRef.current.joyY) > 0.08) {
          sr = inputRef.current.joyX;
          sf = Math.max(0.25, -inputRef.current.joyY);
        } else {
          if (inputRef.current.keys.has('w') || inputRef.current.keys.has('arrowup')) sf = 1.2;
          if (inputRef.current.keys.has('s') || inputRef.current.keys.has('arrowdown')) sf = 0.25;
          if (inputRef.current.keys.has('a') || inputRef.current.keys.has('arrowleft')) sr = -1;
          if (inputRef.current.keys.has('d') || inputRef.current.keys.has('arrowright')) sr = 1;
        }
        px += (Math.sin(yaw) * sf - Math.cos(yaw) * sr) * steerSpeed * dt;
        pz += (Math.cos(yaw) * sf + Math.sin(yaw) * sr) * steerSpeed * dt;
        const bound = mapDef.size * 0.46;
        px = THREE.MathUtils.clamp(px, -bound, bound);
        pz = THREE.MathUtils.clamp(pz, -bound, bound);
        if (py <= gY) {
          py = gY;
          grounded = true;
          chuteOpen = false;
          phase = 'play';
          spawnGraceTimer = 3.5;
          pushFeed('Landed Unarmed! Loot guns & armor fast!');
        }
      } else {
        survivalSec += dt;
        // Keep plane flying out smoothly if still finishing route
        if (!airdropFlying && planeT < 1.08 && isBR) {
          planeT += dt / planeDuration;
          built.airdropPlane.position.set(
            THREE.MathUtils.lerp(planeStartX, planeEndX, planeT),
            planeAlt,
            THREE.MathUtils.lerp(planeStartZ, planeEndZ, planeT)
          );
          if (planeT >= 1.08) built.airdropPlane.visible = false;
        }
      }

      // Transit animations (Zipline / Launch Pad / Slide-Track)
      if (transit) {
        transit.t += dt / transit.dur;
        const u = THREE.MathUtils.clamp(transit.t, 0, 1);
        px = THREE.MathUtils.lerp(transit.ax, transit.bx, u);
        pz = THREE.MathUtils.lerp(transit.az, transit.bz, u);
        py = THREE.MathUtils.lerp(transit.ay, transit.by, u) + Math.sin(u * Math.PI) * transit.arcH;
        if (u >= 1) {
          py = surfaceHeightAt(mapDef.id, built.surfaces, px, pz, py, isFlatArena);
          grounded = true;
          transit = null;
        }
      }

      // Movement Input
      let moveF = 0;
      let moveR = 0;
      if (inputRef.current.keys.has('w') || inputRef.current.keys.has('arrowup')) moveF += 1;
      if (inputRef.current.keys.has('s') || inputRef.current.keys.has('arrowdown')) moveF -= 1;
      if (inputRef.current.keys.has('d') || inputRef.current.keys.has('arrowright')) moveR += 1;
      if (inputRef.current.keys.has('a') || inputRef.current.keys.has('arrowleft')) moveR -= 1;
      if (Math.hypot(inputRef.current.joyX, inputRef.current.joyY) > 0.08) {
        moveR = inputRef.current.joyX;
        moveF = -inputRef.current.joyY;
      } else if (inputRef.current.autoSprint && phase === 'play' && !transit) {
        moveF = 1;
      }

      const moveLen = Math.hypot(moveF, moveR);
      const inLowG = built.lowGZones.some((z) => Math.hypot(px - z.x, pz - z.z) <= z.radius);

      if (!transit && phase !== 'drop') {
        if (activeVehicle) {
          activeVehicle.speed = THREE.MathUtils.clamp(
            activeVehicle.speed + moveF * 24 * dt - activeVehicle.speed * 1.4 * dt,
            -10,
            activeVehicle.kind === 'bike' ? 32 : 26
          );
          if (Math.abs(moveR) > 0.05) {
            activeVehicle.yaw -= moveR * 2.1 * dt * Math.sign(activeVehicle.speed || 1);
          }
          const nx = activeVehicle.x + Math.sin(activeVehicle.yaw) * activeVehicle.speed * dt;
          const nz = activeVehicle.z + Math.cos(activeVehicle.yaw) * activeVehicle.speed * dt;
          const [cx, cz] = collideWorld(nx, nz, py, 1.35);
          activeVehicle.x = cx;
          activeVehicle.z = cz;
          const vyGround = groundHeightAt(mapDef.id, cx, cz);
          activeVehicle.root.position.set(cx, vyGround, cz);
          activeVehicle.root.rotation.y = activeVehicle.yaw;
          activeVehicle.wheels.forEach((w) => {
            w.rotation.x += activeVehicle!.speed * dt * 1.8;
          });
          px = cx;
          pz = cz;
          py = vyGround;
          yaw = activeVehicle.yaw;
        } else {
          const baseSpeed = stance === 'prone' ? 3.2 : stance === 'crouch' ? 5.2 : 9.4;
          const boostMul = skillActiveTimer > 0 && (hero.id === 'kael' || hero.id === 'aryan') ? 1.25 : 1;
          const moveSpeed = baseSpeed * hero.speedMul * boostMul;
          if (moveLen > 0.01) {
            const nF = moveF / Math.max(1, moveLen);
            const nR = moveR / Math.max(1, moveLen);
            const dx = (Math.sin(yaw) * nF - Math.cos(yaw) * nR) * moveSpeed * dt;
            const dz = (Math.cos(yaw) * nF + Math.sin(yaw) * nR) * moveSpeed * dt;
            const [cx, cz] = collideWorld(px + dx, pz + dz, py, 0.52);
            px = cx;
            pz = cz;
          }
          const gY = surfaceHeightAt(mapDef.id, built.surfaces, px, pz, py, isFlatArena);
          if (!grounded || py > gY + 0.05) {
            vy -= (inLowG ? 9.5 : 22) * dt;
            py += vy * dt;
            if (py <= gY) {
              py = gY;
              vy = 0;
              grounded = true;
            }
          } else {
            py = gY;
            grounded = true;
          }
        }
      }

      // Auto-warp when stepping inside Nextera Teleport Portal
      if (portalCd <= 0 && phase === 'play' && !transit) {
        const hitPortal = built.portals.find((pt) => Math.hypot(px - pt.x, pz - pt.z) < 2.3);
        if (hitPortal) actionRef.current.usePortal();
      }

      // Spawn Island kickable football
      if (phase === 'spawn' && built.football.visible) {
        const dBall = Math.hypot(px - built.football.position.x, pz - built.football.position.z);
        if (dBall < 1.5) {
          ballVel.x = (built.football.position.x - px) * 14;
          ballVel.z = (built.football.position.z - pz) * 14;
          ballVel.y = 4.2;
        }
        built.football.position.addScaledVector(ballVel, dt);
        ballVel.multiplyScalar(0.95);
        ballVel.y -= 12 * dt;
        const bGround = groundHeightAt(mapDef.id, built.football.position.x, built.football.position.z) + 0.55;
        if (built.football.position.y < bGround) {
          built.football.position.y = bGround;
          ballVel.y = Math.abs(ballVel.y) * 0.45;
        }
      }

      // Loot pickup (auto or manual)
      if (phase === 'play' && !transit) {
        for (let i = 0; i < built.lootMeshes.length; i++) {
          const lm = built.lootMeshes[i];
          if (lm.picked) continue;
          if (settingsRef.current.autoPickup && Math.hypot(lm.x - px, lm.z - pz) < 2.15 && Math.abs(lm.y - py) < 2.0) {
            collectLoot(lm);
          }
        }
      }

      // 4 Timed Safe Zone Rounds (210 -> 135 -> 78 -> 34 -> 8m)
      const roundIdx = Math.min(ZONE_ROUNDS.length - 1, Math.max(0, zonePhase - 1));
      const zr = ZONE_ROUNDS[roundIdx];
      if (phase === 'play' && isBR) {
        zoneTimer -= dt;
        if (!zoneShrinking && zoneTimer <= 0) {
          zoneShrinking = true;
          zoneTimer = zr.shrinkSec;
          pushFeed(`⚠ Zone ${zonePhase} is shrinking!`);
        } else if (zoneShrinking) {
          const shrinkRate = (zr.startR - zr.endR) / zr.shrinkSec;
          zoneRadius = Math.max(zr.endR, zoneRadius - shrinkRate * dt);
          if (zoneRadius <= zr.endR + 0.4 || zoneTimer <= 0) {
            zoneShrinking = false;
            if (zonePhase < ZONE_ROUNDS.length) {
              zonePhase += 1;
              nextZoneRadius = ZONE_ROUNDS[zonePhase - 1].endR;
              zoneTimer = ZONE_ROUNDS[zonePhase - 1].waitSec;
            } else {
              nextZoneRadius = 8;
              zoneTimer = 0;
            }
          }
        }
      }
      built.zoneMesh.scale.set(zoneRadius, 1, zoneRadius);
      built.nextZoneRingMesh.scale.set(nextZoneRadius, nextZoneRadius, 1);

      const outOfZone = phase === 'play' && Math.hypot(px, pz) > zoneRadius;
      if (outOfZone) hp = Math.max(0, hp - zr.dps * dt);

      // Overhead Sky Airdrop Plane & Golden Crate (every 120s in BR)
      if (phase === 'play' && isBR) {
        airdropTimer -= dt;
        if (airdropTimer <= 0 && !airdropFlying) {
          airdropFlying = true;
          airdropDropDone = false;
          airdropTargetX = (Math.random() - 0.5) * zoneRadius * 0.9;
          airdropTargetZ = (Math.random() - 0.5) * zoneRadius * 0.9;
          built.airdropPlane.visible = true;
          built.airdropPlane.position.set(-190, 56, airdropTargetZ);
          built.airdropPlane.rotation.y = Math.PI / 2;
          airdropAlert = 'AIRDROP INCOMING!';
          airdropAlertTimer = 5.0;
          pushFeed('Airdrop Plane overhead — watch the red beam!');
        }
        if (airdropFlying) {
          built.airdropPlane.position.x += 34 * dt;
          if (!airdropDropDone && built.airdropPlane.position.x >= airdropTargetX) {
            airdropDropDone = true;
            const ay = groundHeightAt(mapDef.id, airdropTargetX, airdropTargetZ);
            const crateMesh = buildAirdropCrateMesh(textures);
            crateMesh.position.set(airdropTargetX, ay, airdropTargetZ);
            scene.add(crateMesh);
            built.lootMeshes.push({
              id: `airdrop-${Date.now()}`,
              kind: 'airdrop',
              x: airdropTargetX,
              y: ay,
              z: airdropTargetZ,
              mesh: crateMesh,
              picked: false,
            });
            airdropMarkers.push({ x: airdropTargetX, z: airdropTargetZ, picked: false });
          }
          if (built.airdropPlane.position.x > 210) {
            airdropFlying = false;
            built.airdropPlane.visible = false;
            airdropTimer = 120;
          }
        }
      }

      // Timers
      if (skillCd > 0) skillCd = Math.max(0, skillCd - dt);
      if (skillActiveTimer > 0) skillActiveTimer = Math.max(0, skillActiveTimer - dt);
      if (hitMarkerTimer > 0) hitMarkerTimer = Math.max(0, hitMarkerTimer - dt);

      // Healing channel
      if (healingElapsed > 0) {
        const healTime = pet.id === 'shadow_fang' ? 2.1 : hero.id === 'sora' ? 1.85 : 2.6;
        healingElapsed += dt;
        if (healingElapsed >= healTime) {
          healingElapsed = 0;
          hp = Math.min(maxHp, hp + 85);
          pushFeed('+85 HP Restored');
        }
      }

      // Reload
      const curW = safeWeapon(slotsRef.current[activeSlot]);
      if (reloading) {
        reloadElapsed += dt * 1000;
        if (reloadElapsed >= curW.reloadMs) {
          const need = curW.magSize - ammoBySlot[activeSlot];
          const take = Math.min(need, reserveAmmo);
          ammoBySlot[activeSlot] += take;
          reserveAmmo -= take;
          reloading = false;
        }
      }

      // Weapon Firing
      if (fireCd > 0) fireCd -= dt * 1000;
      if (inputRef.current.firing && phase === 'play' && !reloading && !activeVehicle && !vendingOpen && !clashBuyOpen && !loneWolfPickOpen && fireCd <= 0) {
        if (curW.class !== 'MELEE' && ammoBySlot[activeSlot] <= 0) {
          actionRef.current.reload();
        } else {
          if (curW.class !== 'MELEE') ammoBySlot[activeSlot] -= 1;
          const fireRate = skillActiveTimer > 0 && hero.id === 'dante' ? curW.fireRateMs * 0.8 : curW.fireRateMs;
          fireCd = fireRate;
          primeXAudio.playShot(curW.class);
          triggerArcadeHaptic(12);

          playerRig.muzzlePoint.getWorldPosition(muzzleWorld);
          const spreadMul = hasElenaPassive && (scopeLevel > 0 || stance !== 'stand') ? 0.72 : 1;
          rayDir.set(Math.sin(yaw), -pitch * 0.85, Math.cos(yaw)).normalize();
          rayDir.x += (Math.random() - 0.5) * curW.spread * spreadMul;
          rayDir.y += (Math.random() - 0.5) * curW.spread * spreadMul * 0.5;
          rayDir.normalize();

          let hitBot: BotEntity | null = null;
          let bestDist = curW.range;
          for (let i = 0; i < bots.length; i++) {
            const b = bots[i];
            if (!b.alive || b.team === 'ally') continue;
            const bx = b.x - px;
            const bz = b.z - pz;
            const dist = Math.hypot(bx, bz);
            if (dist > bestDist) continue;
            const proj = bx * rayDir.x + bz * rayDir.z;
            if (proj <= 0) continue;
            const perp = Math.abs(bx * rayDir.z - bz * rayDir.x);
            if (perp < 1.1 && hasLineOfSight(px, pz, b.x, b.z, built.colliders, shieldWalls, py + 1.4)) {
              bestDist = dist;
              hitBot = b;
            }
          }

          if (hitBot) {
            const isHead = Math.random() < (scopeLevel > 0 ? 0.34 : 0.16);
            const dmgMul = hero.damageMul * (hasNyxPassive && scopeLevel > 0 ? 1.16 : 1) * (isHead ? 1.65 : 1);
            const rawDmg = Math.round(curW.damage * dmgMul);
            damage += rawDmg;
            if (hitBot.shield > 0) {
              const abs = Math.min(hitBot.shield, rawDmg * 0.55);
              hitBot.shield -= abs;
              hitBot.hp -= rawDmg - abs;
            } else {
              hitBot.hp -= rawDmg;
            }
            hitMarkerTimer = 0.14;
            primeXAudio.playHitMarker();
            hitPoint.set(hitBot.x, hitBot.y + (isHead ? 1.68 : 1.25), hitBot.z);
            spawnSparks(hitPoint, isHead ? '#ef4444' : '#fbbf24', 6);
            spawnTracer(muzzleWorld, hitPoint, curW.accentHex);

            // Screen-projected floating damage popup
            const proj = hitPoint.clone().project(camera);
            if (proj.z >= -1 && proj.z <= 1) {
              damagePopups.push({
                id: popupIdCounter++,
                text: String(rawDmg),
                xPct: THREE.MathUtils.clamp((proj.x * 0.5 + 0.5) * 100 + (Math.random() - 0.5) * 2.5, 10, 90),
                yPct: THREE.MathUtils.clamp((-proj.y * 0.5 + 0.5) * 100 - 2, 10, 88),
                isHead,
                life: 0.72,
              });
              if (damagePopups.length > 8) damagePopups.shift();
            }

            if (hitBot.hp <= 0) {
              hitBot.alive = false;
              hitBot.dissolveTimer = 1.0;
              kills += 1;
              if (hasZaraPassive) {
                hp = Math.min(maxHp, hp + 30);
                shield = Math.min(maxShield, shield + 20);
              }
              clashCash += 650;
              tokens += 1;
              primeXAudio.playHitMarker(true);
              pushFeed(`YOU KO'd ${hitBot.name} (${curW.name})`);
              dropLootCrate(hitBot.x, hitBot.z);
            }
          } else {
            hitPoint.copy(muzzleWorld).addScaledVector(rayDir, Math.min(curW.range, 65));
            spawnTracer(muzzleWorld, hitPoint, '#fde68a');
          }
        }
      }

      // Grenade physics & blast
      for (let i = grenadesList.length - 1; i >= 0; i--) {
        const g = grenadesList[i];
        g.fuse -= dt;
        g.vy -= 18 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.z += g.vz * dt;
        const gy = isFlatArena ? 0 : groundHeightAt(mapDef.id, g.x, g.z);
        if (g.y < gy + 0.22) {
          g.y = gy + 0.22;
          g.vy = Math.abs(g.vy) * 0.35;
          g.vx *= 0.65;
          g.vz *= 0.65;
        }
        g.mesh.position.set(g.x, g.y, g.z);
        if (g.fuse <= 0) {
          scratchA.set(g.x, g.y + 0.6, g.z);
          spawnSparks(scratchA, '#f97316', 18);
          bots.forEach((b) => {
            if (!b.alive || b.team === 'ally') return;
            const d = Math.hypot(b.x - g.x, b.z - g.z);
            if (d < 8.5) {
              const dmg = Math.round(95 * (1 - d / 10));
              b.hp -= dmg;
              damage += dmg;
              if (b.hp <= 0) {
                b.alive = false;
                b.dissolveTimer = 1.0;
                kills += 1;
                pushFeed(`YOU blasted ${b.name}!`);
                dropLootCrate(b.x, b.z);
              }
            }
          });
          scene.remove(g.mesh);
          grenadesList.splice(i, 1);
        }
      }

      // Decay floating damage numbers
      for (let i = damagePopups.length - 1; i >= 0; i--) {
        damagePopups[i].life -= dt;
        damagePopups[i].yPct -= 8 * dt;
        if (damagePopups[i].life <= 0) damagePopups.splice(i, 1);
      }

      // === TRUE BOT-VS-BOT AI + PLANE DROP + UNARMED LOOTING + 18-RIG MOBILE LOD POOL ===
      let botsTargetingPlayer = 0;
      const aliveBotsDist: Array<{ bot: BotEntity; dist: number }> = [];

      for (let i = 0; i < bots.length; i++) {
        const b = bots[i];
        if (!b.alive) {
          if (b.dissolveTimer > 0) b.dissolveTimer = Math.max(0, b.dissolveTimer - dt * 1.4);
          continue;
        }

        // Plane / Parachute drop simulation for all 49 BR bots!
        if (b.inPlane) {
          if (phase === 'plane' || phase === 'drop' || phase === 'play') {
            b.x = THREE.MathUtils.lerp(planeStartX, planeEndX, Math.min(1, planeT));
            b.z = THREE.MathUtils.lerp(planeStartZ, planeEndZ, Math.min(1, planeT));
            b.y = planeAlt;
            if (planeT >= b.ejectAt) {
              b.inPlane = false;
              b.chuteOpen = false;
            }
          }
          continue;
        }
        if (!b.landed) {
          const gY = groundHeightAt(mapDef.id, b.x, b.z);
          if (!b.chuteOpen && b.y - gY < 45) b.chuteOpen = true;
          const dSpd = b.chuteOpen ? 8.0 : 14.5;
          b.y -= dSpd * dt;
          const dx = b.dropTargetX - b.x;
          const dz = b.dropTargetZ - b.z;
          const dLen = Math.hypot(dx, dz);
          if (dLen > 1.5) {
            const steer = b.chuteOpen ? 12.5 : 15;
            b.x += (dx / dLen) * steer * dt;
            b.z += (dz / dLen) * steer * dt;
            b.yaw = Math.atan2(dx, dz);
          }
          if (b.y <= gY) {
            b.y = gY;
            b.chuteOpen = false;
            b.landed = true;
            b.state = 'loot';
          }
          aliveBotsDist.push({ bot: b, dist: Math.hypot(b.x - px, b.z - pz) });
          continue;
        }

        aliveBotsDist.push({ bot: b, dist: Math.hypot(b.x - px, b.z - pz) });

        if (phase !== 'play' && phase !== 'drop') continue;
        // Out of zone damage for bots
        if (isBR && Math.hypot(b.x, b.z) > zoneRadius) {
          b.hp -= 3.2 * dt;
          if (b.hp <= 0) {
            b.alive = false;
            pushFeed(`${b.name} eliminated by Safe Zone`);
            continue;
          }
        }

        // Unarmed BR bots actively loot nearby rifles first!
        if (!b.hasWeapon && isBR) {
          let nearestGun: (typeof built.lootMeshes)[number] | null = null;
          let bestLootDist = 90;
          for (let li = 0; li < built.lootMeshes.length; li++) {
            const lm = built.lootMeshes[li];
            if (lm.picked || lm.kind !== 'rifle') continue;
            const ld = Math.hypot(lm.x - b.x, lm.z - b.z);
            if (ld < bestLootDist) {
              bestLootDist = ld;
              nearestGun = lm;
            }
          }
          if (nearestGun) {
            b.state = 'loot';
            b.yaw = Math.atan2(nearestGun.x - b.x, nearestGun.z - b.z);
            const [cx, cz] = collideWorld(b.x + Math.sin(b.yaw) * 6.2 * dt, b.z + Math.cos(b.yaw) * 6.2 * dt, b.y, 0.52);
            b.x = cx;
            b.z = cz;
            if (bestLootDist < 2.2) {
              nearestGun.picked = true;
              nearestGun.mesh.visible = false;
              const pickedWid = nearestGun.weaponId || PRIMEX_WEAPONS[i % 4].id;
              b.weaponId = pickedWid;
              b.weaponName = getWeaponById(pickedWid).name;
              b.hasWeapon = true;
            }
            b.y = isFlatArena ? 0 : surfaceHeightAt(mapDef.id, built.surfaces, b.x, b.z, b.y, false);
            continue;
          } else {
            // Fallback pickup if all rifle loot is cleared near bot
            b.hasWeapon = true;
          }
        }

        // Find nearest visible target (other enemy bots OR human player)
        let bestTarget: { id: string; x: number; z: number; dist: number; isPlayer: boolean; bot?: BotEntity } | null = null;
        if (phase === 'play' && b.team === 'enemy' && spawnGraceTimer <= 0 && botsTargetingPlayer < 2) {
          const dp = Math.hypot(px - b.x, pz - b.z);
          if (dp < 42 && hasLineOfSight(b.x, b.z, px, pz, built.colliders, shieldWalls, b.y + 1.4)) {
            bestTarget = { id: 'player', x: px, z: pz, dist: dp, isPlayer: true };
          }
        }
        for (let j = 0; j < bots.length; j++) {
          if (i === j) continue;
          const o = bots[j];
          if (!o.alive || !o.landed || o.squadId === b.squadId || (b.team === 'ally' && o.team === 'ally')) continue;
          const db = Math.hypot(o.x - b.x, o.z - b.z);
          if (db < 44 && (!bestTarget || db < bestTarget.dist)) {
            if (hasLineOfSight(b.x, b.z, o.x, o.z, built.colliders, shieldWalls, b.y + 1.4)) {
              bestTarget = { id: o.id, x: o.x, z: o.z, dist: db, isPlayer: false, bot: o };
            }
          }
        }

        if (bestTarget && !isTraining) {
          if (bestTarget.isPlayer) botsTargetingPlayer += 1;
          b.state = 'engage';
          b.yaw = Math.atan2(bestTarget.x - b.x, bestTarget.z - b.z);
          if (bestTarget.dist > 14) {
            const [cx, cz] = collideWorld(b.x + Math.sin(b.yaw) * 4.2 * dt, b.z + Math.cos(b.yaw) * 4.2 * dt, b.y, 0.52);
            b.x = cx;
            b.z = cz;
          }
          b.fireCd -= dt;
          if (b.fireCd <= 0) {
            b.fireCd = 0.65 + Math.random() * 0.6;
            b.firingFlash = 0.14;
            const bWep = getWeaponById(b.weaponId);
            const rawDmg = Math.round(bWep.damage * 0.42);
            if (b.rigIndex >= 0) {
              scratchA.set(b.x, b.y + 1.35, b.z);
              scratchB.set(bestTarget.x, b.y + 1.25, bestTarget.z);
              spawnTracer(scratchA, scratchB, '#f87171');
            }
            if (bestTarget.isPlayer) {
              applyPlayerDamage(rawDmg, b.name);
            } else if (bestTarget.bot) {
              bestTarget.bot.hp -= rawDmg;
              if (bestTarget.bot.hp <= 0) {
                bestTarget.bot.alive = false;
                bestTarget.bot.dissolveTimer = 0.9;
                pushFeed(`${b.name} (${b.weaponName}) KO'd ${bestTarget.bot.name}`);
                dropLootCrate(bestTarget.bot.x, bestTarget.bot.z);
              }
            }
          }
        } else {
          // Rotate inward toward Safe Zone or roam
          const dCenter = Math.hypot(b.x, b.z);
          if (isBR && dCenter > zoneRadius * 0.85) {
            b.state = 'rotate_zone';
            b.moveAngle = Math.atan2(-b.x, -b.z);
          } else {
            b.state = 'roam';
            b.changeDirTimer -= dt;
            if (b.changeDirTimer <= 0) {
              b.changeDirTimer = 1.6 + Math.random() * 2.5;
              b.moveAngle = Math.random() * Math.PI * 2;
            }
          }
          const spd = 4.6;
          const [cx, cz] = collideWorld(b.x + Math.sin(b.moveAngle) * spd * dt, b.z + Math.cos(b.moveAngle) * spd * dt, b.y, 0.52);
          b.x = cx;
          b.z = cz;
          b.yaw = b.moveAngle;
        }
        b.y = isFlatArena ? 0 : surfaceHeightAt(mapDef.id, built.surfaces, b.x, b.z, b.y, false);
        if (b.firingFlash > 0) b.firingFlash = Math.max(0, b.firingFlash - dt);
      }

      // Bind the 18 closest alive combatants (including parachuting bots!) to the sculpted 3D rig pool!
      aliveBotsDist.sort((a, b) => a.dist - b.dist);
      bots.forEach((b) => {
        b.rigIndex = -1;
      });
      rigPool.forEach((r) => {
        r.root.visible = false;
      });
      for (let k = 0; k < Math.min(rigPool.length, aliveBotsDist.length); k++) {
        const entry = aliveBotsDist[k].bot;
        entry.rigIndex = k;
        const rig = rigPool[k];
        rig.root.visible = true;
        rig.root.position.set(entry.x, entry.y, entry.z);
        rig.root.rotation.y = entry.yaw;
        rig.setArmed?.(entry.hasWeapon && entry.landed);
        rig.update(dt, {
          moveSpeed: entry.state === 'engage' ? 4 : 5,
          firing: entry.firingFlash > 0,
          crouching: false,
          gliding: !entry.landed && entry.chuteOpen,
          freeFall: !entry.landed && !entry.chuteOpen,
        });
      }

      // Check Victory / Round Completion
      const aliveEnemiesCount = bots.filter((b) => b.alive && b.team === 'enemy').length;
      if (phase === 'play' && !matchEnded && aliveEnemiesCount === 0) {
        if (isLoneWolf || isClash) {
          clashScore = [clashScore[0] + 1, clashScore[1]];
          const winTarget = isLoneWolf ? 5 : 4;
          pushFeed(`Round ${clashRound} Victory!`);
          if (clashScore[0] >= winTarget) {
            matchEnded = true;
            finishMatch(true, 1, isLoneWolf ? 2 : 8, kills, damage, survivalSec);
          } else {
            clashRound += 1;
            clashCash += 1600;
            if (isClash) clashBuyOpen = true;
            if (isLoneWolf) {
              loneWolfPicker = loneWolfPicker === 'player' ? 'enemy' : 'player';
              if (loneWolfPicker === 'player') loneWolfPickOpen = true;
              else {
                const p = PRIMEX_LONE_WOLF_PRESETS[clashRound % PRIMEX_LONE_WOLF_PRESETS.length];
                slotsRef.current[0] = p.primaryId;
                slotsRef.current[1] = p.secondaryId;
                ammoBySlot[0] = getWeaponById(p.primaryId).magSize;
                ammoBySlot[1] = getWeaponById(p.secondaryId).magSize;
              }
            }
            resetRoundPositions();
          }
        } else if (!isTraining) {
          matchEnded = true;
          finishMatch(true, 1, botTotal + 1, kills, damage, survivalSec);
        }
      }

      // Update Player rig (hide during vehicle, plane, or active FPP view; keep pet hidden in combat!)
      const isFppNow = viewMode === 'fpp' && phase === 'play' && !activeVehicle;
      const activeWeaponId = slotsRef.current[activeSlot];
      const hasActiveGun = Boolean(activeWeaponId) && safeWeapon(activeWeaponId).class !== 'MELEE';
      playerRig.root.visible = !activeVehicle && phase !== 'plane' && !isFppNow;
      playerRig.root.position.set(px, py, pz);
      playerRig.root.rotation.y = yaw;
      playerRig.setArmed?.(phase === 'play' && hasActiveGun);
      playerRig.update(dt, {
        moveSpeed: moveLen > 0.05 ? (stance === 'prone' ? 2 : 9) : 0,
        firing: inputRef.current.firing,
        crouching: stance === 'crouch' || stance === 'prone',
        gliding: (phase === 'drop' && chuteOpen) || transit?.kind === 'pad',
        freeFall: phase === 'drop' && !chuteOpen,
      });
      petRig.root.visible = false;

      // Update FPP foreground weapon viewmodel (bob + recoil + muzzle flash)
      if (isFppNow && scopeLevel === 0 && Boolean(activeWeaponId)) {
        syncFppViewModel(activeWeaponId);
        fppPivot.visible = true;
        const bobT = performance.now() * 0.008;
        const bobAmt = moveLen > 0.05 ? 0.012 : 0.003;
        const recoilKick = inputRef.current.firing && hasActiveGun ? 0.032 : 0;
        fppPivot.position.set(
          0.24 + Math.cos(bobT) * bobAmt,
          -0.22 + Math.abs(Math.sin(bobT)) * bobAmt * 0.9,
          -0.44 + recoilKick
        );
        if (fppWeaponBuilt) {
          const fm = fppWeaponBuilt.flash.material as THREE.MeshBasicMaterial;
          if (inputRef.current.firing && hasActiveGun) {
            fm.opacity = 0.85;
            if (fppWeaponBuilt.flashLight) fppWeaponBuilt.flashLight.intensity = 3.2;
            fppWeaponBuilt.flash.rotation.z += dt * 40;
          } else {
            fm.opacity = Math.max(0, fm.opacity - dt * 16);
            if (fppWeaponBuilt.flashLight) {
              fppWeaponBuilt.flashLight.intensity = Math.max(0, fppWeaponBuilt.flashLight.intensity - dt * 36);
            }
          }
        }
      } else {
        fppPivot.visible = false;
      }

      // Clean transient FX
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= dt;
        sp.vy -= 14 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        if (sp.life <= 0) {
          scene.remove(sp.mesh);
          sparks.splice(i, 1);
        }
      }
      for (let i = tracers.length - 1; i >= 0; i--) {
        tracers[i].life -= dt;
        if (tracers[i].life <= 0) {
          scene.remove(tracers[i].line);
          tracers[i].line.geometry.dispose();
          tracers.splice(i, 1);
        }
      }
      for (let i = shieldWalls.length - 1; i >= 0; i--) {
        shieldWalls[i].life -= dt;
        if (shieldWalls[i].life <= 0 || shieldWalls[i].hp <= 0) {
          scene.remove(shieldWalls[i].mesh);
          shieldWalls.splice(i, 1);
        }
      }

      // Free Fire TPP Over-Right-Shoulder (with STRICT anti-wall-clipping) + FPP Tactical Toggle
      const camYaw = yaw + (inputRef.current.freeLook ? inputRef.current.freeLookYaw : 0);
      if (phase === 'plane') {
        camTarget.set(px + Math.sin(planeYaw) * 10, py - 14, pz + Math.cos(planeYaw) * 10);
        camPos.set(
          px - Math.sin(planeYaw) * 32 - Math.cos(planeYaw) * 4,
          py + 15,
          pz - Math.cos(planeYaw) * 32 + Math.sin(planeYaw) * 4
        );
        camera.fov = 68;
      } else if (isFppNow) {
        const eyeH = stance === 'prone' ? 0.65 : stance === 'crouch' ? 1.18 : 1.62;
        camPos.set(px, py + eyeH, pz);
        camTarget.set(
          px + Math.sin(camYaw) * 16,
          py + eyeH - pitch * 12,
          pz + Math.cos(camYaw) * 16
        );
        camera.fov = scopeLevel === 4 ? 26 : scopeLevel === 2 ? 40 : 68;
      } else {
        const rawDist = scopeLevel === 4 ? 1.4 : scopeLevel === 2 ? 2.6 : activeVehicle ? 7.4 : phase === 'drop' ? 9.5 : 4.9;
        const camHeight = stance === 'prone' ? 1.15 : stance === 'crouch' ? 1.92 : activeVehicle ? 3.5 : phase === 'drop' ? 4.2 : 2.5;
        const shoulder = scopeLevel > 0 ? 0.35 : 0.78;
        const headX = px;
        const headY = py + (stance === 'prone' ? 0.8 : 1.55);
        const headZ = pz;
        camTarget.set(px + Math.sin(camYaw) * 8, headY - pitch * 4.5, pz + Math.cos(camYaw) * 8);

        let desiredX = px - Math.sin(camYaw) * rawDist - Math.cos(camYaw) * shoulder;
        let desiredY = py + camHeight + pitch * 2.1;
        let desiredZ = pz - Math.cos(camYaw) * rawDist + Math.sin(camYaw) * shoulder;

        // STRICT Anti-Wall-Clipping step-sample against ALL colliders & terrain height
        if (phase === 'play' && !activeVehicle) {
          const steps = 14;
          let hitFrac = 1.0;
          for (let s = 1; s <= steps; s++) {
            const frac = s / steps;
            const sx = headX + (desiredX - headX) * frac;
            const sy = headY + (desiredY - headY) * frac;
            const sz = headZ + (desiredZ - headZ) * frac;
            let blocked = false;
            for (let ci = 0; ci < built.colliders.length; ci++) {
              const c = built.colliders[ci];
              const lo = c.minY ?? -10;
              const hi = c.maxY ?? lo + c.height;
              if (sy < lo - 0.1 || sy > hi + 0.18) continue;
              if (sx >= c.minX - 0.28 && sx <= c.maxX + 0.28 && sz >= c.minZ - 0.28 && sz <= c.maxZ + 0.28) {
                blocked = true;
                break;
              }
            }
            if (blocked) {
              hitFrac = (s - 1) / steps;
              break;
            }
          }
          if (hitFrac < 1.0) {
            const safeDist = Math.max(0.65, hitFrac * rawDist - 0.35);
            const pull = safeDist / Math.max(0.01, rawDist);
            desiredX = headX + (desiredX - headX) * pull;
            desiredY = headY + (desiredY - headY) * pull;
            desiredZ = headZ + (desiredZ - headZ) * pull;
          }
        }
        const terrainMinY = (isFlatArena ? 0 : groundHeightAt(mapDef.id, desiredX, desiredZ)) + 0.55;
        camPos.set(desiredX, Math.max(terrainMinY, desiredY), desiredZ);
        camera.fov = scopeLevel === 4 ? 26 : scopeLevel === 2 ? 40 : 62;
      }
      camera.updateProjectionMatrix();
      camera.position.lerp(camPos, Math.min(1, dt * (isFppNow ? 26 : 16)));
      camera.lookAt(camTarget);

      webgl.renderer.render(scene, camera);

      // Throttled HUD snapshot update (~7Hz) for rock-solid 60fps
      hudTick += dt;
      if (hudTick >= 0.14) {
        hudTick = 0;
        const nearVeh = built.vehicles.find((v) => Math.hypot(v.x - px, v.z - pz) < 5.2);
        const nearZip = built.ziplines.some(
          (zl) => Math.hypot(px - zl.ax, pz - zl.az) < 6.5 || Math.hypot(px - zl.bx, pz - zl.bz) < 6.5
        );
        const nearPad = built.launchPads.some((lp) => Math.hypot(px - lp.x, pz - lp.z) < 5.5);
        const nearVm = built.vendingMachines.some((vm) => Math.hypot(px - vm.x, pz - vm.z) < 4.5);
        const nearPort = built.portals.some((pt) => Math.hypot(px - pt.x, pz - pt.z) < 5.2);
        const nearSlide = built.slideTracks.some((st) => Math.hypot(px - st.points[0].x, pz - st.points[0].z) < 5.8);
        const nearLoot = built.lootMeshes.find((lm) => !lm.picked && Math.hypot(lm.x - px, lm.z - pz) < 3.8);

        const dots: HudSnapshot['minimapDots'] = [];
        for (let i = 0; i < bots.length; i++) {
          if (!bots[i].alive) continue;
          if (Math.hypot(bots[i].x - px, bots[i].z - pz) < 160 || hero.id === 'kabir' && skillActiveTimer > 0) {
            dots.push({ x: bots[i].x, z: bots[i].z, kind: bots[i].team === 'ally' ? 'ally' : 'enemy' });
          }
        }
        built.vehicles.forEach((v) => dots.push({ x: v.x, z: v.z, kind: 'veh' }));
        built.vendingMachines.forEach((vm) => dots.push({ x: vm.x, z: vm.z, kind: 'vm' }));
        airdropMarkers.filter((a) => !a.picked).forEach((a) => dots.push({ x: a.x, z: a.z, kind: 'airdrop' }));

        setHud({
          phase,
          countdown: Math.max(0, Math.ceil(phaseTimer)),
          inPlaneCount: (phase === 'plane' ? 1 : 0) + bots.filter((b) => b.alive && b.inPlane).length,
          altitude: Math.max(0, Math.round(py - (isFlatArena ? 0 : groundHeightAt(mapDef.id, px, pz)))),
          chuteOpen,
          planeLine: isBR && (phase === 'plane' || phase === 'drop')
            ? {
                ax: planeStartX,
                az: planeStartZ,
                bx: planeEndX,
                bz: planeEndZ,
                px: THREE.MathUtils.lerp(planeStartX, planeEndX, Math.min(1, planeT)),
                pz: THREE.MathUtils.lerp(planeStartZ, planeEndZ, Math.min(1, planeT)),
              }
            : null,
          slotIds: [...slotsRef.current] as [string, string, string],
          hp: Math.round(hp),
          maxHp,
          shield: Math.round(shield),
          maxShield,
          ep: Math.round(ep),
          vestLv,
          helmLv,
          alive: bots.filter((b) => b.alive).length + 1,
          total: botTotal + 1,
          kills,
          damage,
          survivalSec,
          tokens,
          zoneRadius: Math.round(zoneRadius),
          zonePhase,
          zoneTimer: Math.max(0, Math.ceil(zoneTimer)),
          zoneShrinking,
          outOfZone,
          inLowG,
          ammo: ammoBySlot[activeSlot],
          magSize: curW.magSize,
          reserveAmmo,
          reloading,
          reloadPct: Math.min(100, Math.round((reloadElapsed / Math.max(1, curW.reloadMs)) * 100)),
          activeSlot,
          scopeLevel,
          viewMode,
          stance,
          autoSprint: inputRef.current.autoSprint,
          medkits,
          inhalers,
          grenades,
          healingPct: healingElapsed > 0 ? Math.min(100, Math.round((healingElapsed / 2.6) * 100)) : 0,
          shieldsLeft,
          skillCd: Math.ceil(skillCd),
          skillReady: skillCd <= 0,
          inVehicle: Boolean(activeVehicle),
          nearVehicleKind: nearVeh?.kind || null,
          nearZipline: nearZip,
          nearLaunchPad: nearPad,
          nearVending: nearVm,
          nearPortal: nearPort,
          nearSlideTrack: nearSlide,
          nearLootLabel: nearLoot ? (nearLoot.kind === 'airdrop' ? 'AIRDROP' : nearLoot.kind === 'rifle' ? getWeaponById(nearLoot.weaponId || 'prime_m4a1').name : nearLoot.kind.toUpperCase()) : null,
          onTransit: Boolean(transit),
          hitMarker: hitMarkerTimer > 0,
          pingMs: isOnlineMode ? 36 + Math.round(Math.random() * 14) : 0,
          compassDeg: ((Math.round((-yaw * 180) / Math.PI) % 360) + 360) % 360,
          feed: [...feed],
          damagePopups: damagePopups.map((d) => ({ ...d })),
          clashScore: [...clashScore] as [number, number],
          clashRound,
          clashCash,
          clashBuyOpen,
          loneWolfPickOpen,
          loneWolfPicker,
          vendingOpen,
          rank: bots.filter((b) => b.alive && b.team === 'enemy').length + 1,
          won: false,
          rewards: null,
          minimapDots: dots,
          playerPos: { x: px, z: pz },
          airdropAlert,
          teamSize,
        });
      }

      scheduleNextFrame(webgl.isSoftwareGl, rafRef, tick);
    };

    scheduleNextFrame(webgl.isSoftwareGl, rafRef, tick);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('primex-look', onLook);
      window.removeEventListener('resize', onResize);
      window.cancelAnimationFrame(rafRef.current);
      disposeObject3D(scene);
      textures.dispose();
      webgl.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, mapId]);

  const sensScale =
    hud.scopeLevel === 4
      ? profile.primeX.settings.scope4xSensitivity / 100
      : hud.scopeLevel === 2
      ? profile.primeX.settings.scope2xSensitivity / 100
      : profile.primeX.settings.generalSensitivity / 100;

  const mapHalf = mapDef.size * 0.5;
  const toMapPct = (val: number) => THREE.MathUtils.clamp(((val + mapHalf) / mapDef.size) * 100, 2, 98);

  const hudWrapProps = (id: HudBtnId) => {
    const cfg = hudLayout[id];
    const isSel = hudEditOpen && selectedHudBtn === id;
    return {
      style: {
        left: `${cfg.xPct}%`,
        top: `${cfg.yPct}%`,
        transform: `translate(-50%, -50%) scale(${cfg.scale})`,
        opacity: hudEditOpen ? Math.max(0.55, cfg.opacity) : cfg.opacity,
      } as React.CSSProperties,
      onPointerDown: hudEditOpen
        ? (e: React.PointerEvent) => {
            e.stopPropagation();
            e.preventDefault();
            setSelectedHudBtn(id);
            draggingHudRef.current = {
              id,
              startX: e.clientX,
              startY: e.clientY,
              origX: cfg.xPct,
              origY: cfg.yPct,
            };
          }
        : undefined,
      className: `absolute z-30 ${hudEditOpen ? `cursor-move touch-none rounded-full ${isSel ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.75)]' : 'ring-1 ring-white/40'}` : ''}`,
    };
  };

  const circleGlassBtn =
    'rounded-full bg-black/52 hover:bg-black/72 active:scale-95 border border-white/30 backdrop-blur-sm flex flex-col items-center justify-center gap-[1px] text-white shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition cursor-pointer leading-none';
  const hudMicroLbl = 'text-[7.5px] sm:text-[8px] font-black uppercase tracking-wider text-white/90 leading-none';

  return (
    <div
      className="relative w-full h-full bg-[#090e1c] text-white overflow-hidden select-none touch-none"
      onPointerMove={(e) => {
        const drag = draggingHudRef.current;
        if (!drag || !hudEditOpen) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const dxPct = ((e.clientX - drag.startX) / Math.max(1, rect.width)) * 100;
        const dyPct = ((e.clientY - drag.startY) / Math.max(1, rect.height)) * 100;
        setHudLayout((prev) => ({
          ...prev,
          [drag.id]: {
            ...prev[drag.id],
            xPct: THREE.MathUtils.clamp(Math.round((drag.origX + dxPct) * 10) / 10, 4, 96),
            yPct: THREE.MathUtils.clamp(Math.round((drag.origY + dyPct) * 10) / 10, 8, 95),
          },
        }));
      }}
      onPointerUp={() => {
        draggingHudRef.current = null;
      }}
      onPointerCancel={() => {
        draggingHudRef.current = null;
      }}
    >
      {/* Full-Bleed WebGL Canvas (ZERO backdrop-blur over canvas) */}
      <div ref={containerRef} className="absolute inset-0" />

      {/* Floating Damage Numbers (clean tactical gold headshots / white body hits) */}
      <div className="pointer-events-none absolute inset-0 z-25 overflow-hidden">
        {hud.damagePopups.map((dp) => (
          <div
            key={dp.id}
            style={{
              left: `${dp.xPct}%`,
              top: `${dp.yPct}%`,
              opacity: Math.min(1, dp.life * 2.2),
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 font-black drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
              dp.isHead ? 'text-amber-300 text-base sm:text-lg' : 'text-white text-xs sm:text-sm'
            }`}
          >
            {dp.isHead ? `★${dp.text}` : dp.text}
          </div>
        ))}
      </div>

      {/* Drag-Aim Touch Surface */}
      <div
        className="absolute inset-0 z-10"
        onPointerDown={(e) => {
          inputRef.current.dragActive = true;
          inputRef.current.lastDragX = e.clientX;
          inputRef.current.lastDragY = e.clientY;
        }}
        onPointerMove={(e) => {
          if (!inputRef.current.dragActive) return;
          const dx = e.clientX - inputRef.current.lastDragX;
          const dy = e.clientY - inputRef.current.lastDragY;
          inputRef.current.lastDragX = e.clientX;
          inputRef.current.lastDragY = e.clientY;
          window.dispatchEvent(new CustomEvent('primex-look', { detail: { dx: dx * sensScale, dy: dy * sensScale } }));
        }}
        onPointerUp={() => { inputRef.current.dragActive = false; }}
        onPointerCancel={() => { inputRef.current.dragActive = false; }}
      />

      {/* Crosshair + Scope Overlay + Hit Marker */}
      {hud.phase !== 'summary' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          {hud.scopeLevel > 0 ? (
            <div className="relative w-52 h-52 sm:w-64 sm:h-64 rounded-full border-2 border-cyan-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.68)] flex items-center justify-center">
              <div className="absolute w-full h-px bg-cyan-400/60" />
              <div className="absolute h-full w-px bg-cyan-400/60" />
              <div className="w-2 h-2 rounded-full bg-rose-500" />
              <span className="absolute bottom-3 text-[10px] font-black text-cyan-300">{hud.scopeLevel}x</span>
            </div>
          ) : (
            <div className="relative w-9 h-9 flex items-center justify-center">
              <div className={`w-1.5 h-1.5 rounded-full ${hud.hitMarker ? 'bg-rose-500 scale-125' : 'bg-white'}`} />
              <div className="absolute -top-0.5 w-0.5 h-2 bg-white/80" />
              <div className="absolute -bottom-0.5 w-0.5 h-2 bg-white/80" />
              <div className="absolute -left-0.5 h-0.5 w-2 bg-white/80" />
              <div className="absolute -right-0.5 h-0.5 w-2 bg-white/80" />
              {hud.hitMarker && <div className="absolute inset-1 border-2 border-amber-400 rotate-45 opacity-95" />}
              {hud.reloading && profile.primeX.settings.reloadOnCrosshair && (
                <div className="absolute -bottom-4 text-[9px] font-black text-amber-300 bg-black/80 px-1 rounded">
                  {hud.reloadPct}%
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TOP-LEFT: Colored Minimap (with roads, Safe Zone & dashed Plane Flight Path) + Quick Icons */}
      <div className="absolute top-2 left-2 z-30 flex items-start gap-2">
        <button
          type="button"
          onClick={() => setFullMapOpen(true)}
          className="w-[82px] h-[82px] sm:w-[98px] sm:h-[98px] rounded-xl border-2 border-white/45 relative overflow-hidden cursor-pointer shrink-0 shadow-xl"
          style={{ backgroundColor: mapDef.groundHex }}
          aria-label="Open Full Map"
        >
          {/* Subtle island road cross */}
          <span className="absolute left-1/2 top-0 bottom-0 w-1 -translate-x-1/2 bg-black/30" />
          <span className="absolute top-1/2 left-0 right-0 h-1 -translate-y-1/2 bg-black/30" />

          {/* Dashed Aeroplane Flight Path */}
          {hud.planeLine && (
            <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100">
              <line
                x1={toMapPct(hud.planeLine.ax)}
                y1={toMapPct(hud.planeLine.az)}
                x2={toMapPct(hud.planeLine.bx)}
                y2={toMapPct(hud.planeLine.bz)}
                stroke="#ffffff"
                strokeWidth="2"
                strokeDasharray="4 4"
                opacity="0.92"
              />
              <circle
                cx={toMapPct(hud.planeLine.px)}
                cy={toMapPct(hud.planeLine.pz)}
                r="3.2"
                fill="#facc15"
                stroke="#000"
                strokeWidth="1"
              />
            </svg>
          )}

          {/* Safe Zone Circle */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              className="rounded-full border-2 border-white/85"
              style={{
                width: `${Math.min(94, (hud.zoneRadius / mapHalf) * 92)}%`,
                height: `${Math.min(94, (hud.zoneRadius / mapHalf) * 92)}%`,
              }}
            />
          </div>
          {hud.minimapDots.map((d, i) => {
            const dx = ((d.x - hud.playerPos.x) / 145) * 44;
            const dz = ((d.z - hud.playerPos.z) / 145) * 44;
            if (Math.abs(dx) > 46 || Math.abs(dz) > 46) return null;
            return (
              <span
                key={i}
                className={`absolute rounded-full ${
                  d.kind === 'airdrop'
                    ? 'w-2 h-2 bg-rose-500 ring-1 ring-amber-300'
                    : d.kind === 'vm'
                    ? 'w-1.5 h-1.5 bg-cyan-300'
                    : d.kind === 'enemy'
                    ? 'w-1.5 h-1.5 bg-rose-500'
                    : d.kind === 'ally'
                    ? 'w-1.5 h-1.5 bg-emerald-300'
                    : 'w-1.5 h-1.5 bg-amber-300'
                }`}
                style={{ left: `calc(50% + ${dx}px)`, top: `calc(50% + ${dz}px)` }}
              />
            );
          })}
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white border-2 border-sky-500 shadow" />
          <span className="absolute bottom-0.5 right-1 px-1 rounded bg-black/55 text-[7px] font-black text-white inline-flex items-center gap-0.5">
            <MapIcon className="w-2.5 h-2.5" /> MAP
          </span>
        </button>

        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={onBackToLobby}
            className="w-8 h-8 rounded-full bg-black/45 border border-white/25 backdrop-blur-sm flex items-center justify-center cursor-pointer"
            aria-label="Exit to Lobby"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-8 h-8 rounded-full bg-black/45 border border-white/25 backdrop-blur-sm flex items-center justify-center cursor-pointer"
            aria-label="Settings"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setChatOpen((c) => !c)}
            className="w-8 h-8 rounded-full bg-black/45 border border-white/25 backdrop-blur-sm flex items-center justify-center cursor-pointer"
            aria-label="Quick Chat"
          >
            <MessageSquare className="w-3.5 h-3.5 text-cyan-200" />
          </button>
          {chatOpen && (
            <div className="mt-0.5 p-1 rounded-xl bg-black/80 border border-white/20 flex flex-col gap-0.5 w-32 backdrop-blur-sm">
              {QUICK_CHATS.map((msg) => (
                <button
                  key={msg}
                  type="button"
                  onClick={() => {
                    actionRef.current.quickChat(msg);
                    setChatOpen(false);
                  }}
                  className="px-2 py-1 text-[9px] font-bold text-left rounded hover:bg-white/15 text-cyan-100 cursor-pointer"
                >
                  {msg}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* TOP-CENTER: 360° Compass + Authentic Safe Zone Alert + Plane Eject / Parachute Banner */}
      <div className="absolute top-2 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 pointer-events-none">
        <div className="px-3 py-0.5 rounded-full bg-black/45 border border-white/20 backdrop-blur-sm text-[10px] font-mono font-black text-white tracking-widest">
          HDG {hud.compassDeg}° · {isBR ? `ZONE ${hud.zonePhase}/4` : `${hud.zoneRadius}m`}
        </div>
        {hud.phase === 'spawn' && (
          <div className="px-3.5 py-1.5 rounded-full bg-amber-400 text-black text-[11px] font-black flex items-center gap-2 shadow-xl pointer-events-auto">
            <span>Warm-Up · Boarding in {hud.countdown}s</span>
            <button
              type="button"
              onClick={() => actionRef.current.skipSpawn()}
              className="px-2.5 py-0.5 rounded-full bg-black text-amber-300 text-[9px] font-black cursor-pointer"
            >
              BOARD PLANE
            </button>
          </div>
        )}
        {hud.phase === 'plane' && (
          <div className="px-3.5 py-1 rounded-full bg-black/65 border border-amber-300/60 text-amber-200 text-[11px] font-black inline-flex items-center gap-1.5 backdrop-blur-sm">
            <Plane className="w-3.5 h-3.5 text-amber-300" />
            <span>{hud.inPlaneCount} In Plane</span>
          </div>
        )}
        {hud.phase === 'play' && isBR && (
          <div
            className={`px-3 py-0.5 rounded-full text-[10px] font-black border backdrop-blur-sm ${
              hud.zoneShrinking
                ? 'bg-rose-600/85 border-rose-300/70 text-white'
                : 'bg-black/50 border-white/25 text-amber-200'
            }`}
          >
            {hud.zoneShrinking
              ? '⚠ Safe Zone is shrinking!'
              : `⚠ Safe Zone will appear in ${fmtClock(hud.zoneTimer)}`}
          </div>
        )}
        {(isClash || isLoneWolf) && (
          <div className="px-3 py-0.5 rounded-full bg-black/55 border border-amber-400/50 text-xs font-black backdrop-blur-sm">
            <span className="text-emerald-400">{hud.clashScore[0]}</span>
            <span className="mx-2 text-zinc-300">{isLoneWolf ? `LW R${hud.clashRound}` : `CS R${hud.clashRound}`}</span>
            <span className="text-rose-400">{hud.clashScore[1]}</span>
          </div>
        )}
        {hud.outOfZone && (
          <div className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black animate-pulse">
            ⚠ Outside Safe Zone!
          </div>
        )}
        {hud.inLowG && (
          <div className="px-2.5 py-0.5 rounded-full bg-cyan-500 text-black text-[10px] font-black">
            LOW-G JUMP ZONE
          </div>
        )}
        {hud.airdropAlert && (
          <div className="px-2.5 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-black">
            ✈ {hud.airdropAlert}
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Alive + KOs + Tokens + 3 Weapon Silhouette Slots (Shows EMPTY until looted in BR!) */}
      <div className="absolute top-2 right-2 z-30 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-black/45 border border-white/25 backdrop-blur-sm text-[10px] font-black">
          {isOnlineMode && (
            <span className="inline-flex items-center gap-0.5 text-emerald-300">
              <Wifi className="w-3 h-3" /> {hud.pingMs}ms
            </span>
          )}
          <span className="text-white">ALIVE <b className="text-amber-300">{hud.alive}</b></span>
          <span className="text-white">KOs <b className="text-rose-400">{hud.kills}</b></span>
          <span className="text-amber-300">🪙 {hud.tokens}</span>
        </div>
        <div className="flex gap-1">
          {([0, 1, 2] as const).map((slot) => {
            const rawId = hud.slotIds[slot];
            const empty = slot !== 2 && !rawId;
            const w = safeWeapon(rawId);
            const active = hud.activeSlot === slot;
            return (
              <button
                key={slot}
                type="button"
                onClick={() => actionRef.current.switchSlot(slot)}
                className={`min-w-[64px] sm:min-w-[76px] px-2 py-1 rounded-lg border text-left cursor-pointer backdrop-blur-sm transition ${
                  active
                    ? 'bg-amber-400/35 border-amber-300 text-white shadow-md'
                    : 'bg-black/45 border-white/20 text-zinc-200'
                }`}
              >
                <div className="text-[9px] font-black truncate max-w-[70px]">
                  {empty ? `SLOT ${slot + 1}` : slot === 2 ? 'FIST / BLADE' : w.name.replace('Prime-', '')}
                </div>
                <div className="text-[8px] font-mono text-cyan-200">
                  {empty ? 'EMPTY' : w.class === 'MELEE' ? 'MELEE ∞' : active ? `${hud.ammo}/${hud.reserveAmmo}` : w.class}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* PLANE EJECT BUTTON (Phase = plane) */}
      {hud.phase === 'plane' && !hudEditOpen && (
        <div className="absolute right-6 bottom-24 z-40 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => actionRef.current.ejectPlane()}
            className="w-20 h-20 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 border-4 border-white text-black font-black text-xs shadow-[0_0_28px_rgba(251,191,36,0.8)] hover:scale-105 active:scale-95 transition flex flex-col items-center justify-center gap-0.5 cursor-pointer"
          >
            <Plane className="w-6 h-6 rotate-45" />
            <span>EJECT</span>
          </button>
          <span className="px-2.5 py-0.5 rounded-full bg-black/60 text-[9px] font-black text-amber-200 border border-white/20">
            SPACE / TAP
          </span>
        </div>
      )}

      {/* SKYDIVING ALTITUDE BAR & OPEN CHUTE BUTTON (Phase = drop) */}
      {hud.phase === 'drop' && !hudEditOpen && (
        <>
          <div className="absolute right-4 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1 pointer-events-none">
            <span className="text-[9px] font-black text-white bg-black/55 px-1.5 py-0.5 rounded">
              {hud.altitude}m
            </span>
            <div className="w-2.5 h-32 rounded-full bg-black/45 border border-white/35 overflow-hidden relative flex items-end">
              <div
                className="w-full bg-gradient-to-t from-emerald-400 via-amber-300 to-sky-400 transition-all"
                style={{ height: `${Math.min(100, (hud.altitude / 78) * 100)}%` }}
              />
            </div>
            <span className="text-[8px] font-black text-amber-200">
              {hud.chuteOpen ? 'GLIDE' : 'FALL'}
            </span>
          </div>
          {!hud.chuteOpen && (
            <button
              type="button"
              onClick={() => actionRef.current.openChute()}
              className="absolute right-14 bottom-24 z-40 w-18 h-18 rounded-full bg-gradient-to-br from-sky-400 to-emerald-500 border-3 border-white text-black font-black text-[10px] shadow-2xl active:scale-95 transition flex flex-col items-center justify-center gap-0.5 cursor-pointer"
            >
              <ArrowDown className="w-5 h-5" />
              <span>CHUTE</span>
            </button>
          )}
        </>
      )}

      {/* Clash Squad Pre-Round Cash Buy Menu */}
      {hud.clashBuyOpen && hud.phase === 'play' && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 w-[min(480px,92vw)] bg-[#080e1d] border border-amber-400/60 rounded-xl p-3 space-y-2 shadow-2xl">
          <div className="flex items-center justify-between text-xs font-black">
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <ShoppingBag className="w-4 h-4" /> Clash Buy • ${hud.clashCash}
            </span>
            <button
              type="button"
              onClick={() => actionRef.current.closeClashBuy()}
              className="px-2.5 py-0.5 rounded bg-emerald-500 text-black text-[10px] font-black cursor-pointer"
            >
              READY
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {PRIMEX_WEAPONS.filter((w) => w.class !== 'MELEE').map((w) => (
              <button
                key={w.id}
                type="button"
                disabled={hud.clashCash < w.priceClash}
                onClick={() => actionRef.current.buyClashWeapon(w.id)}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-left cursor-pointer"
              >
                <div className="text-[10px] font-black text-white truncate">{w.name}</div>
                <div className="text-[9px] font-bold text-amber-300">{w.priceClash === 0 ? 'FREE' : `$${w.priceClash}`}</div>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-white/10">
            <button
              type="button"
              disabled={hud.clashCash < 800}
              onClick={() => actionRef.current.buyClashItem('vest3')}
              className="py-1 rounded bg-cyan-500/20 border border-cyan-400/40 text-[9px] font-black text-cyan-200 disabled:opacity-40 cursor-pointer"
            >
              Lv.3 Vest $800
            </button>
            <button
              type="button"
              disabled={hud.clashCash < 300}
              onClick={() => actionRef.current.buyClashItem('gloo')}
              className="py-1 rounded bg-sky-500/20 border border-sky-400/40 text-[9px] font-black text-sky-200 disabled:opacity-40 cursor-pointer"
            >
              Gloo x2 $300
            </button>
            <button
              type="button"
              disabled={hud.clashCash < 250}
              onClick={() => actionRef.current.buyClashItem('inhaler')}
              className="py-1 rounded bg-amber-500/20 border border-amber-400/40 text-[9px] font-black text-amber-200 disabled:opacity-40 cursor-pointer"
            >
              Inhaler x2 $250
            </button>
          </div>
        </div>
      )}

      {/* 1v1 Lone Wolf Alternating Weapon Picker */}
      {hud.loneWolfPickOpen && hud.phase === 'play' && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 w-[min(420px,90vw)] bg-[#080e1d] border border-cyan-400/60 rounded-xl p-3 space-y-2 shadow-2xl">
          <div className="text-xs font-black text-cyan-300 text-center">
            1v1 LONE WOLF • PICK ROUND {hud.clashRound} WEAPONS
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {PRIMEX_LONE_WOLF_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => actionRef.current.pickLoneWolfPreset(p.id)}
                className="p-2 rounded-lg bg-white/10 hover:bg-cyan-500/25 border border-white/10 text-left cursor-pointer"
              >
                <div className="text-[10px] font-black text-white">{p.name}</div>
                <div className="text-[9px] text-zinc-300">{p.desc}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Prime Vending Machine Shop Modal */}
      {hud.vendingOpen && (
        <div className="fixed inset-0 z-[1140] bg-black/75 flex items-center justify-center p-3">
          <div className="w-full max-w-md bg-[#081224] border border-cyan-400/60 rounded-2xl p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-sm font-black text-cyan-300">🛒 Prime Vending Shop · 🪙 {hud.tokens}</span>
              <button
                type="button"
                onClick={() => actionRef.current.closeVending()}
                className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PRIMEX_VENDING_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={hud.tokens < item.cost}
                  onClick={() => actionRef.current.buyVending(item)}
                  className="p-2 rounded-xl bg-white/5 hover:bg-cyan-500/20 disabled:opacity-40 border border-white/10 text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-white">{item.name}</span>
                    <span className="text-[10px] font-black text-amber-300">🪙{item.cost}</span>
                  </div>
                  <div className="text-[9px] text-zinc-400 mt-0.5">{item.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full Named-POI Tactical Map Modal */}
      {fullMapOpen && (
        <div className="fixed inset-0 z-[1150] bg-black/85 flex items-center justify-center p-3">
          <div className="w-full max-w-lg bg-[#081222] border border-cyan-400/50 rounded-2xl p-3 space-y-2 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black text-white">{mapDef.name} — Tactical POI Map</h4>
                <p className="text-[10px] text-cyan-300">{mapDef.tagline}</p>
              </div>
              <button
                type="button"
                onClick={() => setFullMapOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              className="relative w-full aspect-square rounded-xl border border-white/15 overflow-hidden"
              style={{ backgroundColor: mapDef.groundHex }}
            >
              {/* Safe Zone Circle */}
              <div
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/85"
                style={{ width: `${(hud.zoneRadius / mapHalf) * 100}%`, height: `${(hud.zoneRadius / mapHalf) * 100}%` }}
              />
              {/* Dashed Aeroplane Flight Line on Full Tactical Map */}
              {hud.planeLine && (
                <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100">
                  <line
                    x1={toMapPct(hud.planeLine.ax)}
                    y1={toMapPct(hud.planeLine.az)}
                    x2={toMapPct(hud.planeLine.bx)}
                    y2={toMapPct(hud.planeLine.bz)}
                    stroke="#ffffff"
                    strokeWidth="0.9"
                    strokeDasharray="2.5 2.5"
                    opacity="0.95"
                  />
                  <circle cx={toMapPct(hud.planeLine.px)} cy={toMapPct(hud.planeLine.pz)} r="1.8" fill="#facc15" />
                </svg>
              )}
              {/* Named Landmarks */}
              {mapDef.pois.map((poi) => (
                <div
                  key={poi.id}
                  className="absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-black/75 border border-white/20 text-[9px] font-black whitespace-nowrap"
                  style={{
                    left: `${toMapPct(poi.x)}%`,
                    top: `${toMapPct(poi.z)}%`,
                    color: poi.tier === 'hot' ? '#fb7185' : poi.tier === 'safe' ? '#4ade80' : '#fcd34d',
                  }}
                >
                  {poi.name}
                </div>
              ))}
              {/* Airdrops & Vending Machines */}
              {hud.minimapDots
                .filter((d) => d.kind === 'vm' || d.kind === 'airdrop')
                .map((d, idx) => (
                  <span
                    key={idx}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                      d.kind === 'airdrop' ? 'w-3 h-3 bg-rose-500 ring-2 ring-amber-300' : 'w-2 h-2 bg-cyan-300'
                    }`}
                    style={{ left: `${toMapPct(d.x)}%`, top: `${toMapPct(d.z)}%` }}
                  />
                ))}
              {/* Player Marker */}
              <span
                className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-cyan-500 shadow-lg"
                style={{ left: `${toMapPct(hud.playerPos.x)}%`, top: `${toMapPct(hud.playerPos.z)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[9px] font-bold text-zinc-300">
              <span>🔴 Hot Drop • 🟢 Safe Drop • 🟡 Landmark</span>
              <span>🔵 Vending • 🟠 Airdrop</span>
            </div>
          </div>
        </div>
      )}

      {/* Backpack Modal */}
      {backpackOpen && (
        <div className="fixed inset-0 z-[1140] bg-black/75 flex items-center justify-center p-3">
          <div className="w-full max-w-xs bg-[#0b1224] border border-amber-400/50 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-black text-amber-300">Backpack & Armor</span>
              <button
                type="button"
                onClick={() => setBackpackOpen(false)}
                className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
              <div className="p-2 rounded-lg bg-white/5">Vest: Lv.{hud.vestLv}</div>
              <div className="p-2 rounded-lg bg-white/5">Helmet: Lv.{hud.helmLv}</div>
              <div className="p-2 rounded-lg bg-white/5">Medkits: {hud.medkits}</div>
              <div className="p-2 rounded-lg bg-white/5">Inhalers: {hud.inhalers}</div>
              <div className="p-2 rounded-lg bg-white/5">Gloo Walls: {hud.shieldsLeft}</div>
              <div className="p-2 rounded-lg bg-white/5">Grenades: {hud.grenades}</div>
              <div className="p-2 rounded-lg bg-white/5">Reserve Ammo: {hud.reserveAmmo}</div>
              <div className="p-2 rounded-lg bg-white/5">Prime Tokens: {hud.tokens}</div>
            </div>
          </div>
        </div>
      )}

      {/* === CRYSTAL-CLEAR LABELED FREE FIRE CIRCULAR HUD (DRAG / SIZE / OPACITY CUSTOMIZABLE!) === */}
      {/* Joystick */}
      <div {...hudWrapProps('joystick')}>
        <div
          className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-black/32 border-2 border-white/30 backdrop-blur-[2px] relative flex items-center justify-center touch-none shadow-lg"
          onPointerMove={(e) => {
            if (hudEditOpen) return;
            if (e.buttons === 0 && e.pointerType === 'mouse') return;
            const rect = e.currentTarget.getBoundingClientRect();
            const dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
            const dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
            const mag = Math.min(1, Math.hypot(dx, dy));
            const ang = Math.atan2(dy, dx);
            inputRef.current.joyX = Math.cos(ang) * mag;
            inputRef.current.joyY = Math.sin(ang) * mag;
          }}
          onPointerUp={() => { inputRef.current.joyX = 0; inputRef.current.joyY = 0; }}
          onPointerLeave={() => { inputRef.current.joyX = 0; inputRef.current.joyY = 0; }}
          onPointerCancel={() => { inputRef.current.joyX = 0; inputRef.current.joyY = 0; }}
        >
          <div className="w-10 h-10 rounded-full bg-white/45 border-2 border-white/80 pointer-events-none shadow-md" />
        </div>
      </div>

      {/* Sprint (RUN) */}
      <div {...hudWrapProps('sprint')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.toggleAutoSprint()}
          className={`w-[44px] h-[44px] ${circleGlassBtn} ${hud.autoSprint ? '!bg-amber-400/90 !text-black !border-white' : ''}`}
          aria-label="Auto Sprint"
        >
          <Footprints className="w-4 h-4" />
          <span className={`${hudMicroLbl} ${hud.autoSprint ? '!text-black' : ''}`}>RUN</span>
        </button>
      </div>

      {/* Camera View Switch (TPP / FPP) */}
      <div {...hudWrapProps('camSwitch')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.toggleViewMode()}
          className={`w-[44px] h-[44px] ${circleGlassBtn} ${hud.viewMode === 'fpp' ? '!bg-cyan-500/85 !text-black !border-white' : '!border-cyan-300/45'}`}
          aria-label="Toggle TPP or FPP Camera"
        >
          <Camera className="w-3.5 h-3.5" />
          <span className={`${hudMicroLbl} ${hud.viewMode === 'fpp' ? '!text-black' : 'text-cyan-200'}`}>
            {hud.viewMode.toUpperCase()}
          </span>
        </button>
      </div>

      {/* Backpack (BAG) */}
      <div {...hudWrapProps('backpack')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && setBackpackOpen(true)}
          className={`w-[46px] h-[46px] ${circleGlassBtn}`}
          aria-label="Backpack"
        >
          <Backpack className="w-4 h-4 text-amber-200" />
          <span className={hudMicroLbl}>BAG</span>
        </button>
      </div>

      {/* Medkit — Medical [+] Cross SVG + HEAL */}
      <div {...hudWrapProps('medkit')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.useMedkit()}
          className={`w-[48px] h-[48px] relative ${circleGlassBtn} !border-emerald-300/50`}
          aria-label="Medkit Heal"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="4" fill="rgba(16,185,129,0.2)" stroke="#34d399" strokeWidth="1.8" />
            <path d="M12 7v10M7 12h10" stroke="#6ee7b7" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
          <span className={`${hudMicroLbl} text-emerald-200`}>HEAL</span>
          <span className="absolute -top-1 -right-1 min-w-[17px] h-4 px-1 rounded-full bg-emerald-400 text-black text-[8px] font-black flex items-center justify-center shadow">
            {hud.healingPct > 0 ? `${hud.healingPct}%` : hud.medkits}
          </span>
        </button>
      </div>

      {/* Inhaler (EP) */}
      <div {...hudWrapProps('inhaler')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.useInhaler()}
          className={`w-[44px] h-[44px] relative ${circleGlassBtn} !border-amber-300/45`}
          aria-label="EP Inhaler"
        >
          <Wind className="w-3.5 h-3.5 text-amber-300" />
          <span className={`${hudMicroLbl} text-amber-200`}>EP</span>
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-black text-[8px] font-black flex items-center justify-center shadow">
            {hud.inhalers}
          </span>
        </button>
      </div>

      {/* Gloo Wall — Curved Blue Shield Barrier SVG + GLOO */}
      <div {...hudWrapProps('gloo')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.deployShieldWall()}
          className={`w-[50px] h-[50px] relative ${circleGlassBtn} !border-cyan-300/55`}
          aria-label="Gloo Wall Shield"
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
            <path d="M3 16c2.5-6 6-9 9-9s6.5 3 9 9v2.5c-2.8-1.6-6-2.5-9-2.5s-6.2.9-9 2.5V16z" fill="rgba(56,189,248,0.32)" stroke="#38bdf8" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M8 10.5c1.3-.9 2.6-1.3 4-1.3s2.7.4 4 1.3" stroke="#bae6fd" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          </svg>
          <span className={`${hudMicroLbl} text-cyan-200`}>GLOO</span>
          <span className="absolute -top-1 -right-1 min-w-[18px] h-4 px-1 rounded-full bg-cyan-400 text-black text-[9px] font-black flex items-center justify-center shadow">
            {hud.shieldsLeft}
          </span>
        </button>
      </div>

      {/* Active Skill Circle with Cooldown Badge */}
      <div {...hudWrapProps('skill')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.useActiveSkill()}
          className={`w-[50px] h-[50px] relative ${circleGlassBtn} ${
            hud.skillReady ? '!border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.5)]' : 'opacity-65'
          }`}
          aria-label="Active Skill"
        >
          <Zap className={`w-4.5 h-4.5 ${hud.skillReady ? 'text-amber-300 fill-amber-300/20' : 'text-zinc-400'}`} />
          <span className={`${hudMicroLbl} ${hud.skillReady ? 'text-amber-200' : 'text-zinc-400'}`}>SKILL</span>
          {!hud.skillReady && (
            <span className="absolute inset-0 rounded-full bg-black/70 flex items-center justify-center text-[11px] font-black text-white">
              {hud.skillCd}
            </span>
          )}
        </button>
      </div>

      {/* Left Fire Button */}
      {(profile.primeX.settings.leftFireButton !== 'Off' || hudEditOpen) && (
        <div {...hudWrapProps('leftFire')}>
          <button
            type="button"
            onPointerDown={() => { if (!hudEditOpen) inputRef.current.firing = true; }}
            onPointerUp={() => { inputRef.current.firing = false; }}
            onPointerLeave={() => { inputRef.current.firing = false; }}
            className={`w-[48px] h-[48px] ${circleGlassBtn} !border-rose-400/70`}
            aria-label="Left Fire"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
              <circle cx="12" cy="12" r="7" fill="none" stroke="#fb7185" strokeWidth="1.8" />
              <path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="#fda4af" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="12" cy="12" r="2" fill="#facc15" />
            </svg>
            <span className={`${hudMicroLbl} text-rose-200`}>FIRE</span>
          </button>
        </div>
      )}

      {/* Primary Fire Circle (72px crimson-amber ring + crisp Bullet/Rifle Crosshair SVG + FIRE) */}
      <div {...hudWrapProps('fire')}>
        <button
          type="button"
          onPointerDown={() => { if (!hudEditOpen) inputRef.current.firing = true; }}
          onPointerUp={() => { inputRef.current.firing = false; }}
          onPointerLeave={() => { inputRef.current.firing = false; }}
          onPointerCancel={() => { inputRef.current.firing = false; }}
          className="w-[72px] h-[72px] rounded-full bg-gradient-to-br from-rose-950/70 via-black/60 to-amber-950/70 active:scale-95 active:from-rose-600/80 active:to-amber-500/80 border-[3px] border-amber-400/90 ring-2 ring-rose-500/45 backdrop-blur-sm text-white shadow-[0_0_24px_rgba(245,158,11,0.35),0_6px_18px_rgba(0,0,0,0.65)] cursor-pointer flex flex-col items-center justify-center gap-0.5"
          aria-label="Fire"
        >
          <svg viewBox="0 0 36 36" className="w-8 h-8" aria-hidden="true">
            <circle cx="18" cy="18" r="11" fill="none" stroke="#fbbf24" strokeWidth="2" opacity="0.85" />
            <path d="M18 3v6M18 27v6M3 18h6M27 18h6" stroke="#fde68a" strokeWidth="2.2" strokeLinecap="round" />
            {/* Stylized brass tactical bullet pointing up */}
            <path d="M18 9c2.2 2.4 3 5.2 3 8.2v6.3h-6v-6.3c0-3 .8-5.8 3-8.2z" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.2" />
            <rect x="14.5" y="23.5" width="7" height="3" rx="0.8" fill="#fb7185" />
          </svg>
          <span className="text-[9px] font-black uppercase tracking-[0.14em] text-amber-200 leading-none">FIRE</span>
        </button>
      </div>

      {/* Scope Crosshair (SCOPE / 2X / 4X) */}
      <div {...hudWrapProps('scope')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.toggleScope()}
          className={`w-[50px] h-[50px] ${circleGlassBtn} ${hud.scopeLevel > 0 ? '!bg-cyan-500/90 !text-black !border-white' : '!border-white/40'}`}
          aria-label="Scope"
        >
          <Crosshair className="w-4.5 h-4.5" />
          <span className={`${hudMicroLbl} ${hud.scopeLevel > 0 ? '!text-black' : ''}`}>
            {hud.scopeLevel > 0 ? `${hud.scopeLevel}X` : 'SCOPE'}
          </span>
        </button>
      </div>

      {/* Reload */}
      <div {...hudWrapProps('reload')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.reload()}
          className={`w-[46px] h-[46px] ${circleGlassBtn}`}
          aria-label="Reload"
        >
          <RotateCw className={`w-4 h-4 ${hud.reloading ? 'animate-spin text-amber-300' : 'text-white'}`} />
          <span className={hudMicroLbl}>RELOAD</span>
        </button>
      </div>

      {/* Jump */}
      <div {...hudWrapProps('jump')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.jump()}
          className={`w-[46px] h-[46px] ${circleGlassBtn}`}
          aria-label="Jump"
        >
          <ArrowUp className="w-4.5 h-4.5" />
          <span className={hudMicroLbl}>JUMP</span>
        </button>
      </div>

      {/* Crouch */}
      <div {...hudWrapProps('crouch')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.toggleCrouch()}
          className={`w-[46px] h-[46px] ${circleGlassBtn} ${hud.stance === 'crouch' ? '!bg-amber-400/90 !text-black !border-white' : ''}`}
          aria-label="Crouch"
        >
          <ArrowDown className="w-4 h-4" />
          <span className={`${hudMicroLbl} ${hud.stance === 'crouch' ? '!text-black' : ''}`}>CROUCH</span>
        </button>
      </div>

      {/* Prone */}
      <div {...hudWrapProps('prone')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.toggleProne()}
          className={`w-[46px] h-[46px] ${circleGlassBtn} ${hud.stance === 'prone' ? '!bg-amber-400/90 !text-black !border-white' : ''}`}
          aria-label="Prone"
        >
          <PersonStanding className="w-4 h-4 rotate-90" />
          <span className={`${hudMicroLbl} ${hud.stance === 'prone' ? '!text-black' : ''}`}>PRONE</span>
        </button>
      </div>

      {/* Grenade */}
      <div {...hudWrapProps('grenade')}>
        <button
          type="button"
          onClick={() => !hudEditOpen && actionRef.current.throwGrenade()}
          className={`w-[44px] h-[44px] relative ${circleGlassBtn} !border-orange-300/45`}
          aria-label="Throw Grenade"
        >
          <Bomb className="w-4 h-4 text-orange-300" />
          <span className={`${hudMicroLbl} text-orange-200`}>NADE</span>
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-orange-400 text-black text-[8px] font-black flex items-center justify-center shadow">
            {hud.grenades}
          </span>
        </button>
      </div>

      {/* Free Look */}
      {(profile.primeX.settings.freeLook || hudEditOpen) && (
        <div {...hudWrapProps('freeLook')}>
          <button
            type="button"
            onClick={() => !hudEditOpen && actionRef.current.toggleFreeLook()}
            className={`w-[42px] h-[42px] ${circleGlassBtn} ${inputRef.current.freeLook ? '!bg-cyan-500/85 !text-black !border-white' : ''}`}
            aria-label="Free Look"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className={`${hudMicroLbl} ${inputRef.current.freeLook ? '!text-black' : ''}`}>LOOK</span>
          </button>
        </div>
      )}

      {/* Contextual Action Prompts (Loot / Drive / Zipline / Launch / Shop / Warp) */}
      {!hudEditOpen && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 flex flex-wrap justify-center gap-1.5 max-w-[320px]">
          {hud.nearLootLabel && (
            <button
              type="button"
              onClick={() => actionRef.current.manualLoot()}
              className="px-3 py-1.5 rounded-full bg-emerald-500/90 border border-white text-black text-[10px] font-black inline-flex items-center gap-1 shadow-xl cursor-pointer"
            >
              <Hand className="w-3.5 h-3.5" /> LOOT {hud.nearLootLabel}
            </button>
          )}
          {hud.nearVending && (
            <button
              type="button"
              onClick={() => actionRef.current.openVending()}
              className="px-3 py-1.5 rounded-full bg-cyan-400/90 border border-white text-black text-[10px] font-black cursor-pointer shadow-xl"
            >
              🛒 SHOP
            </button>
          )}
          {hud.nearZipline && !hud.onTransit && (
            <button
              type="button"
              onClick={() => actionRef.current.useZipline()}
              className="px-3 py-1.5 rounded-full bg-amber-400/90 border border-white text-black text-[10px] font-black cursor-pointer shadow-xl"
            >
              ⚡ ZIPLINE
            </button>
          )}
          {hud.nearLaunchPad && !hud.onTransit && (
            <button
              type="button"
              onClick={() => actionRef.current.useLaunchPad()}
              className="px-3 py-1.5 rounded-full bg-sky-400/90 border border-white text-black text-[10px] font-black cursor-pointer shadow-xl"
            >
              🚀 LAUNCH
            </button>
          )}
          {hud.nearSlideTrack && !hud.onTransit && (
            <button
              type="button"
              onClick={() => actionRef.current.useSlideTrack()}
              className="px-3 py-1.5 rounded-full bg-cyan-300/90 border border-white text-black text-[10px] font-black cursor-pointer shadow-xl"
            >
              ⚡ SLIDE
            </button>
          )}
          {hud.nearPortal && (
            <button
              type="button"
              onClick={() => actionRef.current.usePortal()}
              className="px-3 py-1.5 rounded-full bg-purple-400/90 border border-white text-black text-[10px] font-black cursor-pointer shadow-xl"
            >
              🌀 WARP
            </button>
          )}
          {(hud.nearVehicleKind || hud.inVehicle) && (
            <>
              {hud.inVehicle && (
                <button
                  type="button"
                  onClick={() => actionRef.current.boostVehicle()}
                  className="px-3 py-1.5 rounded-full bg-amber-400/90 border border-white text-black text-[10px] font-black inline-flex items-center gap-0.5 cursor-pointer shadow-xl"
                >
                  <Flame className="w-3.5 h-3.5" /> BOOST
                </button>
              )}
              <button
                type="button"
                onClick={() => actionRef.current.toggleVehicle()}
                className="px-3 py-1.5 rounded-full bg-cyan-500/90 border border-white text-black text-[10px] font-black inline-flex items-center gap-0.5 cursor-pointer shadow-xl"
              >
                <Car className="w-3.5 h-3.5" /> {hud.inVehicle ? 'EXIT' : `DRIVE ${hud.nearVehicleKind?.toUpperCase()}`}
              </button>
            </>
          )}
        </div>
      )}

      {/* BOTTOM-CENTER: Slim HP (200/200) + EP Bar + Vest/Helmet Badges + Live Kill Feed */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 w-[min(250px,44vw)] pointer-events-none">
        {hud.feed.slice(0, 2).map((line, i) => (
          <div key={i} className="px-2.5 py-0.5 rounded-full bg-black/65 border border-white/15 text-[9px] font-bold text-amber-200 truncate max-w-full backdrop-blur-sm">
            {line}
          </div>
        ))}
        <div className="w-full px-2 py-1.5 rounded-xl bg-black/50 border border-white/25 backdrop-blur-sm space-y-1">
          <div className="flex items-center justify-between text-[8px] font-black text-white/90 px-0.5">
            <span>🛡️ V{hud.vestLv} · H{hud.helmLv}</span>
            <span className="text-amber-300">EP {hud.ep}/100</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all" style={{ width: `${Math.min(100, hud.ep)}%` }} />
          </div>
          <div className="h-3 rounded-full bg-white/15 overflow-hidden relative">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all"
              style={{ width: `${Math.min(100, (hud.hp / hud.maxHp) * 100)}%` }}
            />
            <span className="absolute inset-0 flex items-center justify-center text-[9px] font-black text-black drop-shadow">
              {hud.hp}/{hud.maxHp}
            </span>
          </div>
        </div>
      </div>

      {/* LIVE DRAG / SIZE / OPACITY CUSTOM HUD EDITOR BAR */}
      {hudEditOpen && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[1190] w-[min(480px,94vw)] bg-[#091124]/95 border-2 border-amber-400 rounded-2xl p-3 shadow-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-300 uppercase tracking-wider">
              <Move className="w-4 h-4" /> Custom HUD · {HUD_BTN_LABELS[selectedHudBtn]}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setHudLayout({ ...DEFAULT_HUD_LAYOUT });
                  try {
                    localStorage.removeItem(HUD_LAYOUT_KEY);
                  } catch {}
                }}
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-black text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.setItem(HUD_LAYOUT_KEY, JSON.stringify(hudLayout));
                  } catch {}
                  setHudEditOpen(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-400 text-black text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3 h-3" /> Save Layout
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-[10px] font-bold">
            <label className="space-y-1">
              <div className="flex justify-between text-zinc-200">
                <span>Size</span>
                <span className="text-amber-300">{Math.round(hudLayout[selectedHudBtn].scale * 100)}%</span>
              </div>
              <input
                type="range"
                min={60}
                max={140}
                value={Math.round(hudLayout[selectedHudBtn].scale * 100)}
                onChange={(e) => {
                  const val = Number(e.target.value) / 100;
                  setHudLayout((prev) => ({
                    ...prev,
                    [selectedHudBtn]: { ...prev[selectedHudBtn], scale: val },
                  }));
                }}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-zinc-200">
                <span>Opacity</span>
                <span className="text-cyan-300">{Math.round(hudLayout[selectedHudBtn].opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={30}
                max={100}
                value={Math.round(hudLayout[selectedHudBtn].opacity * 100)}
                onChange={(e) => {
                  const val = Number(e.target.value) / 100;
                  setHudLayout((prev) => ({
                    ...prev,
                    [selectedHudBtn]: { ...prev[selectedHudBtn], opacity: val },
                  }));
                }}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </label>
          </div>
          <p className="text-[9px] text-zinc-300 text-center">
            Drag any circular button to reposition • Tap Save Layout to keep across matches
          </p>
        </div>
      )}

      {/* MATCH SUMMARY OVERLAY */}
      {hud.phase === 'summary' && (
        <div className="fixed inset-0 z-[1150] bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0b1224] border border-amber-400/50 rounded-2xl p-5 text-center space-y-4 shadow-2xl">
            <Trophy className={`w-12 h-12 mx-auto ${hud.won ? 'text-amber-400' : 'text-cyan-400'}`} />
            <div>
              <h3 className="text-2xl font-black tracking-wider text-white">
                {hud.won ? 'PRIME BOOYAH! (#1)' : `RANK #${hud.rank}`}
              </h3>
              <p className="text-xs font-bold text-zinc-300 mt-0.5">
                {mapDef.name} · {mode === 'lone_wolf' ? '1v1 LONE WOLF' : mode === 'clash' ? '4v4 CLASH' : `BR (${teamSize.toUpperCase()})`}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                <div className="text-lg font-black text-rose-400">{hud.kills}</div>
                <div className="text-[10px] text-zinc-400">KOs</div>
              </div>
              <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                <div className="text-lg font-black text-amber-300">{hud.damage}</div>
                <div className="text-[10px] text-zinc-400">Damage</div>
              </div>
              <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                <div className="text-lg font-black text-cyan-300">{Math.round(hud.survivalSec)}s</div>
                <div className="text-[10px] text-zinc-400">Survived</div>
              </div>
            </div>
            {hud.rewards && (
              <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs font-black text-emerald-200">
                +{hud.rewards.xp} XP · +{hud.rewards.coins} Coins · +{hud.rewards.gems} Prime Gems
                {hud.rewards.leveledUp && <div className="text-amber-300 mt-0.5">LEVEL UP!</div>}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onBackToLobby}
                className="py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-black cursor-pointer"
              >
                Back to Lobby
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('primex-rematch'))}
                className="py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 text-black text-xs font-black cursor-pointer"
              >
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}

      <PrimeXSettingsModal
        open={settingsOpen}
        settings={profile.primeX.settings}
        onChange={(next) => onProfileChange(savePrimeXSettings(next))}
        onClose={() => setSettingsOpen(false)}
        onOpenHudEditor={() => setHudEditOpen(true)}
      />
    </div>
  );
};
