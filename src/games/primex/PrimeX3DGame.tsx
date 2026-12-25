import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import {
  Crosshair,
  Shield,
  Heart,
  Zap,
  Settings,
  ArrowLeft,
  Car,
  RotateCw,
  Trophy,
  Flame,
  Wifi,
  ShoppingBag,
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
  PRIMEX_WEAPONS,
  PrimeXMapId,
  PrimeXModeId,
  getHeroById,
  getMapById,
  getPetById,
  getWeaponById,
} from './primeXCatalog';
import { createPrimeXTexturePack } from './primeXTextures';
import {
  HumanoidRig,
  VehicleRig,
  buildHumanoidRig,
  buildMapScene,
  buildPetRig,
  createPrimeXWebGL,
  disposeObject3D,
  groundHeightAt,
  hasLineOfSight,
  scheduleNextFrame,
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

type MatchPhase = 'spawn' | 'drop' | 'play' | 'summary';

interface BotEntity {
  id: string;
  squadId: string;
  name: string;
  team: 'enemy' | 'ally';
  weaponId: string;
  weaponName: string;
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
  rig: HumanoidRig;
  fireCd: number;
  firingFlash: number;
  moveAngle: number;
  changeDirTimer: number;
  dissolveTimer: number;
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
  z: number;
  yaw: number;
  hp: number;
  life: number;
}

interface TracerBeam {
  line: THREE.Line;
  life: number;
}

interface HudSnapshot {
  phase: MatchPhase;
  countdown: number;
  hp: number;
  maxHp: number;
  shield: number;
  alive: number;
  total: number;
  kills: number;
  damage: number;
  survivalSec: number;
  zoneRadius: number;
  outOfZone: boolean;
  ammo: number;
  magSize: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadPct: number;
  activeSlot: 0 | 1 | 2;
  scopeLevel: 0 | 2 | 4;
  crouching: boolean;
  medkits: number;
  healingPct: number;
  shieldsLeft: number;
  skillCd: number;
  skillReady: boolean;
  inVehicle: boolean;
  nearVehicleKind: string | null;
  hitMarker: boolean;
  pingMs: number;
  compassDeg: number;
  feed: string[];
  clashScore: [number, number];
  clashRound: number;
  clashCash: number;
  clashBuyOpen: boolean;
  rank: number;
  won: boolean;
  rewards: { coins: number; gems: number; xp: number; leveledUp: boolean } | null;
  minimapDots: Array<{ x: number; z: number; kind: 'enemy' | 'ally' | 'veh' }>;
  playerPos: { x: number; z: number };
}

export const PrimeX3DGame: React.FC<PrimeX3DGameProps> = ({
  profile,
  onProfileChange,
  mode,
  mapId,
  isOnlineMode,
  realtimeChannel,
  onBackToLobby,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef(profile.primeX.settings);
  settingsRef.current = profile.primeX.settings;

  const hero = getHeroById(profile.primeX.equippedHeroId);
  const pet = getPetById(profile.primeX.equippedPetId);
  const mapDef = getMapById(mapId);

  const slotsRef = useRef<[string, string, string]>([
    profile.primeX.equippedPrimaryWeaponId || 'prime_m4a1',
    profile.primeX.equippedSecondaryWeaponId || 'nova_mp5',
    'prime_katana',
  ]);

  const inputRef = useRef({
    keys: new Set<string>(),
    joyX: 0,
    joyY: 0,
    firing: false,
    autoSprint: false,
    dragActive: false,
    lastDragX: 0,
    lastDragY: 0,
  });

  const actionRef = useRef<{
    reload: () => void;
    jump: () => void;
    toggleCrouch: () => void;
    toggleScope: () => void;
    useMedkit: () => void;
    deployShieldWall: () => void;
    useActiveSkill: () => void;
    toggleVehicle: () => void;
    switchSlot: (s: 0 | 1 | 2) => void;
    emote: () => void;
    buyClashWeapon: (wId: string) => void;
    closeClashBuy: () => void;
    boostVehicle: () => void;
    skipSpawn: () => void;
  }>({
    reload: () => {},
    jump: () => {},
    toggleCrouch: () => {},
    toggleScope: () => {},
    useMedkit: () => {},
    deployShieldWall: () => {},
    useActiveSkill: () => {},
    toggleVehicle: () => {},
    switchSlot: () => {},
    emote: () => {},
    buyClashWeapon: () => {},
    closeClashBuy: () => {},
    boostVehicle: () => {},
    skipSpawn: () => {},
  });

  const [hud, setHud] = useState<HudSnapshot>({
    phase: mode === 'br' ? 'spawn' : 'play',
    countdown: mode === 'br' ? 12 : 0,
    hp: 200,
    maxHp: 200,
    shield: 60,
    alive: mode === 'clash' ? 8 : mode === 'training' ? 12 : 24,
    total: mode === 'clash' ? 8 : mode === 'training' ? 12 : 24,
    kills: 0,
    damage: 0,
    survivalSec: 0,
    zoneRadius: mode === 'clash' ? 44 : 115,
    outOfZone: false,
    ammo: 30,
    magSize: 30,
    reserveAmmo: 150,
    reloading: false,
    reloadPct: 0,
    activeSlot: 0,
    scopeLevel: 0,
    crouching: false,
    medkits: 3,
    healingPct: 0,
    shieldsLeft: 4,
    skillCd: 0,
    skillReady: true,
    inVehicle: false,
    nearVehicleKind: null,
    hitMarker: false,
    pingMs: isOnlineMode ? 48 : 0,
    compassDeg: 0,
    feed: [],
    clashScore: [0, 0],
    clashRound: 1,
    clashCash: 1600,
    clashBuyOpen: mode === 'clash',
    rank: 1,
    won: false,
    rewards: null,
    minimapDots: [],
    playerPos: { x: 0, z: 0 },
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

  // Sync audio enabled flag
  useEffect(() => {
    primeXAudio.enabled = profile.primeX.settings.sfxEnabled;
  }, [profile.primeX.settings.sfxEnabled]);

  // Main Three.js Game Loop
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isClash = mode === 'clash';
    const isTraining = mode === 'training';
    const webgl = createPrimeXWebGL(container, settingsRef.current.graphicsPreset);
    const textures = createPrimeXTexturePack(webgl.maxAnisotropy);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(mapDef.fogHex);
    scene.fog = new THREE.FogExp2(mapDef.fogHex, isClash ? 0.009 : 0.0065);
    scene.environment = webgl.envMap;

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.15,
      360
    );

    const built = buildMapScene(mapDef, textures, webgl.isSoftwareGl, isClash);
    scene.add(built.group);

    // Player Rig + Pet
    const maxHp = 200 + hero.maxHpBonus;
    let phase: MatchPhase = mode === 'br' ? 'spawn' : 'play';
    let phaseTimer = mode === 'br' ? 12 : 0;
    let px = isClash ? 0 : 0;
    let pz = isClash ? 26 : 0;
    let py = isClash ? 0 : groundHeightAt(mapId, px, pz);
    let vy = 0;
    let yaw = isClash ? Math.PI : 0;
    let pitch = 0.08;
    let hp = maxHp;
    let shield = pet.id === 'frost_wing' ? 72 : 55;
    let crouching = false;
    let grounded = true;
    let activeSlot: 0 | 1 | 2 = 0;
    let scopeLevel: 0 | 2 | 4 = 0;
    const ammoBySlot = [
      getWeaponById(slotsRef.current[0]).magSize,
      getWeaponById(slotsRef.current[1]).magSize,
      1,
    ];
    let reserveAmmo = 180;
    let reloading = false;
    let reloadElapsed = 0;
    let medkits = 3;
    let healingElapsed = 0;
    let shieldsLeft = 4;
    let skillCd = 0;
    let skillActiveTimer = 0;
    let kills = 0;
    let damage = 0;
    let survivalSec = 0;
    let fireCd = 0;
    let hitMarkerTimer = 0;
    let zoneRadius = isClash ? 44 : 118;
    let activeVehicle: VehicleRig | null = null;
    let matchEnded = false;
    let clashScore: [number, number] = [0, 0];
    let clashRound = 1;
    let clashCash = 1600;
    let clashBuyOpen = isClash;
    const feed: string[] = [];
    const pushFeed = (txt: string) => {
      feed.unshift(txt);
      if (feed.length > 4) feed.pop();
    };

    const playerRig = buildHumanoidRig(
      hero,
      profile.primeX.equippedVault,
      getWeaponById(slotsRef.current[0]),
      profile.primeX.equippedWeaponSkins[slotsRef.current[0]],
      profile.primeX.weaponEvoLevels[slotsRef.current[0]] || 1,
      textures
    );
    scene.add(playerRig.root);

    const petRig = buildPetRig(pet);
    scene.add(petRig.root);

    // Football velocity for Spawn Island warm-up
    const ballVel = new THREE.Vector3(0, 0, 0);

    // Spawn AI Bots (24 total combatants in BR, 4v4 in Clash, 11 targets in Training)
    // Fair BR drop: place bots >= 28m away from center landing spot
    const botTotal = isClash ? 7 : isTraining ? 11 : 23;
    const bots: BotEntity[] = [];
    const botNames = [
      'ShadowViper', 'NovaBot', 'KaitoOP', 'RohanX', 'ZaraPro', 'FrostByte',
      'AryanGG', 'NyxZero', 'CyberAce', 'Blaze7', 'EchoOP', 'ViperX',
    ];
    let spawnGraceTimer = 0;

    for (let i = 0; i < botTotal; i++) {
      const isAlly = isClash && i < 3;
      const bHero = PRIMEX_HEROES[i % PRIMEX_HEROES.length];
      const bWep = PRIMEX_WEAPONS[i % 4];
      const bRig = buildHumanoidRig(
        bHero,
        {
          headgear: i % 3 === 0 ? 'hg_phantom' : i % 5 === 0 ? 'hg_samurai' : 'hg_default',
          visor: i % 2 === 0 ? 'vs_neon' : 'vs_none',
          jacket: i % 4 === 0 ? 'jk_arctic' : 'jk_default',
          pants: 'pt_default',
          boots: 'bt_default',
          backpack: i % 3 === 0 ? 'bp_katana' : 'bp_default',
          parachute: 'pc_default',
        },
        bWep,
        bWep.skins[0].id,
        1,
        textures
      );
      const ang = (i / botTotal) * Math.PI * 2 + (i % 3) * 0.08;
      // Fair spacing: BR bots land 30m-92m from player center
      const rad = isClash ? 8 : isTraining ? 18 + (i % 3) * 12 : 30 + (i % 4) * 19;
      const bx = isClash ? (i % 4) * 6 - 9 : Math.cos(ang) * rad;
      const bz = isClash ? (isAlly ? 24 : -24) : Math.sin(ang) * rad;
      const by = isClash ? 0 : groundHeightAt(mapId, bx, bz);
      bRig.root.position.set(bx, by, bz);
      scene.add(bRig.root);
      const botMaxHp = isTraining ? 120 : 100 + (i % 5) * 10; // 100–140 HP
      const botShield = isTraining ? 0 : (i % 3) * 20; // 0–40 Shield
      bots.push({
        id: `bot-${i}`,
        squadId: isClash ? (isAlly ? 'player-squad' : 'enemy-squad') : `solo-${i}`,
        name: botNames[i % botNames.length] + (i > 11 ? `_${i}` : ''),
        team: isAlly ? 'ally' : 'enemy',
        weaponId: bWep.id,
        weaponName: bWep.name,
        x: bx,
        y: by,
        z: bz,
        yaw: ang,
        hp: botMaxHp,
        maxHp: botMaxHp,
        shield: botShield,
        state: 'roam',
        targetId: null,
        alive: true,
        rig: bRig,
        fireCd: 0.7 + Math.random() * 1.4,
        firingFlash: 0,
        moveAngle: Math.random() * Math.PI * 2,
        changeDirTimer: 1.5 + Math.random() * 2.5,
        dissolveTimer: 0,
      });
    }

    const dropLootCrate = (lx: number, lz: number) => {
      const ly = isClash ? 0 : groundHeightAt(mapId, lx, lz);
      const kinds: Array<'medkit' | 'shield' | 'ammo' | 'rifle'> = ['medkit', 'shield', 'ammo', 'rifle'];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const color = kind === 'medkit' ? '#10b981' : kind === 'shield' ? '#38bdf8' : kind === 'ammo' ? '#f59e0b' : '#f43f5e';
      const lGroup = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.5, 0.82),
        new THREE.MeshStandardMaterial({ map: textures.woodCrateMap, roughness: 0.65, metalness: 0.22 })
      );
      box.position.y = 0.28;
      lGroup.add(box);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.65, 0.04, 8, 20),
        new THREE.MeshBasicMaterial({ color })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.08;
      lGroup.add(halo);
      lGroup.position.set(lx, ly, lz);
      scene.add(lGroup);
      built.lootMeshes.push({ id: `drop-${Date.now()}-${Math.random()}`, kind, x: lx, z: lz, mesh: lGroup, picked: false });
    };

    // Visual pools
    const sparks: SparkParticle[] = [];
    const shieldWalls: ShieldWallEntity[] = [];
    const tracers: TracerBeam[] = [];
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);

    const spawnSparks = (pos: THREE.Vector3, color: string, count = 8) => {
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({ color });
        const m = new THREE.Mesh(sparkGeo, mat);
        m.position.copy(pos);
        scene.add(m);
        sparks.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 8,
          vy: 2 + Math.random() * 5,
          vz: (Math.random() - 0.5) * 8,
          life: 0.42,
        });
      }
    };

    const spawnTracer = (from: THREE.Vector3, to: THREE.Vector3, color: string) => {
      const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      tracers.push({ line, life: 0.085 });
    };

    const collideWorld = (nx: number, nz: number, radius = 0.55): [number, number] => {
      const bound = isClash ? 44 : mapDef.size * 0.47;
      let cx = THREE.MathUtils.clamp(nx, -bound, bound);
      let cz = THREE.MathUtils.clamp(nz, -bound, bound);
      for (let i = 0; i < built.colliders.length; i++) {
        const c = built.colliders[i];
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
      return [cx, cz];
    };

    const startSkyDrop = () => {
      phase = 'drop';
      py = 52;
      vy = -5.5;
      pushFeed('🪂 Sky-Drop! Steer with joystick/WASD');
    };

    const triggerReload = () => {
      if (reloading) return;
      const w = getWeaponById(slotsRef.current[activeSlot]);
      if (w.class === 'MELEE' || ammoBySlot[activeSlot] >= w.magSize || reserveAmmo <= 0) return;
      reloading = true;
      reloadElapsed = 0;
      primeXAudio.playReload();
    };

    const doFire = () => {
      if (phase === 'drop' || phase === 'summary' || reloading || fireCd > 0 || activeVehicle) return;
      const w = getWeaponById(slotsRef.current[activeSlot]);
      if (w.class !== 'MELEE' && ammoBySlot[activeSlot] <= 0) {
        triggerReload();
        return;
      }
      const evoLv = profile.primeX.weaponEvoLevels[w.id] || 1;
      const overclockBonus = skillActiveTimer > 0 && hero.id === 'dante' ? 0.8 : 1;
      fireCd = (w.fireRateMs / 1000) * overclockBonus;
      if (w.class !== 'MELEE') ammoBySlot[activeSlot] = Math.max(0, ammoBySlot[activeSlot] - 1);

      primeXAudio.playShot(w.class);
      triggerArcadeHaptic(w.class === 'SR' ? 26 : 12);

      const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).normalize();
      const origin = new THREE.Vector3(px, py + (crouching ? 1.15 : 1.5), pz);
      const end = origin.clone().addScaledVector(dir, w.range);

      const skin = w.skins.find((s) => s.id === profile.primeX.equippedWeaponSkins[w.id]) || w.skins[0];
      if (w.class !== 'MELEE') {
        spawnTracer(origin.clone().addScaledVector(dir, 1.2), end, evoLv >= 2 ? skin.glowHex : '#fde047');
      }

      // Check closest enemy hit along ray
      let hitBot: BotEntity | null = null;
      let hitDist = w.range;
      let isHeadshot = false;
      const toBot = new THREE.Vector3();

      for (const b of bots) {
        if (!b.alive || b.team === 'ally') continue;
        const bCenter = new THREE.Vector3(b.x, b.y + 1.05, b.z);
        toBot.subVectors(bCenter, origin);
        const proj = toBot.dot(dir);
        if (proj < 0 || proj > hitDist) continue;
        const closest = origin.clone().addScaledVector(dir, proj);
        const perpDist = Math.hypot(closest.x - b.x, closest.z - b.z);
        const yOff = closest.y - b.y;
        const hitRadius = (scopeLevel > 0 ? 0.95 : 0.78) + (w.class === 'SG' ? 0.35 : 0);
        if (perpDist <= hitRadius && yOff >= -0.2 && yOff <= 2.2) {
          hitDist = proj;
          hitBot = b;
          isHeadshot = yOff >= 1.52;
        }
      }

      if (hitBot && phase !== 'spawn' && hasLineOfSight(px, pz, hitBot.x, hitBot.z, built.colliders)) {
        const scopeBonus = scopeLevel > 0 && hero.id === 'nyx' ? 1.16 : 1;
        const rawDmg = w.damage * hero.damageMul * scopeBonus * (isHeadshot ? 1.65 : 1) * (1 + (evoLv - 1) * 0.06);
        const dmg = Math.round(rawDmg);
        if (hitBot.shield > 0) {
          const absorbed = Math.min(hitBot.shield, dmg);
          hitBot.shield -= absorbed;
          hitBot.hp -= dmg - absorbed;
        } else {
          hitBot.hp -= dmg;
        }
        damage += dmg;
        hitMarkerTimer = 0.22;
        spawnSparks(new THREE.Vector3(hitBot.x, hitBot.y + 1.25, hitBot.z), isHeadshot ? '#facc15' : '#22d3ee', isHeadshot ? 12 : 7);

        if (hitBot.hp <= 0) {
          hitBot.alive = false;
          hitBot.dissolveTimer = 0.65;
          kills += 1;
          primeXAudio.playHitMarker(true);
          triggerArcadeHaptic(32);
          spawnSparks(new THREE.Vector3(hitBot.x, hitBot.y + 1.1, hitBot.z), '#f43f5e', 16);
          if (!isTraining) dropLootCrate(hitBot.x, hitBot.z);
          pushFeed(`${profile.playerName} eliminated ${hitBot.name} · ${w.name}${isHeadshot ? ' (HEAD)' : ''}`);
          if (hero.id === 'zara') {
            hp = Math.min(maxHp, hp + 30);
            shield = Math.min(100, shield + 20);
          }
          if (isTraining) {
            const targetBot = hitBot;
            window.setTimeout(() => {
              targetBot.hp = targetBot.maxHp;
              targetBot.alive = true;
              targetBot.rig.root.visible = true;
              targetBot.rig.root.scale.setScalar(1);
            }, 2200);
          }
        } else {
          primeXAudio.playHitMarker(false);
        }
      }
      if (w.class !== 'MELEE' && ammoBySlot[activeSlot] === 0 && reserveAmmo > 0) {
        triggerReload();
      }
    };

    // Wire UI actions
    actionRef.current = {
      reload: triggerReload,
      jump: () => {
        if (grounded && phase !== 'drop' && !activeVehicle) {
          vy = 8.4;
          grounded = false;
        }
      },
      toggleCrouch: () => { crouching = !crouching; },
      toggleScope: () => {
        const w = getWeaponById(slotsRef.current[activeSlot]);
        if (w.class === 'SR') scopeLevel = scopeLevel === 0 ? 4 : 0;
        else scopeLevel = scopeLevel === 0 ? 2 : scopeLevel === 2 ? 4 : 0;
      },
      useMedkit: () => {
        if (medkits > 0 && hp < maxHp && healingElapsed === 0) {
          healingElapsed = 0.01;
          pushFeed('Applying Medkit...');
        }
      },
      deployShieldWall: () => {
        if (shieldsLeft <= 0 || activeVehicle) return;
        shieldsLeft -= 1;
        const wx = px - Math.sin(yaw) * 2.8;
        const wz = pz - Math.cos(yaw) * 2.8;
        const wy = isClash ? 0 : groundHeightAt(mapId, wx, wz);
        const wallMesh = new THREE.Mesh(
          new THREE.BoxGeometry(3.8, 2.35, 0.24),
          new THREE.MeshStandardMaterial({
            color: '#06b6d4',
            emissive: '#0284c7',
            emissiveIntensity: 0.7,
            transparent: true,
            opacity: 0.72,
            roughness: 0.15,
          })
        );
        wallMesh.position.set(wx, wy + 1.18, wz);
        wallMesh.rotation.y = yaw;
        scene.add(wallMesh);
        shieldWalls.push({ mesh: wallMesh, x: wx, z: wz, yaw, hp: 160, life: 22 });
        primeXAudio.playShieldWall();
        triggerArcadeHaptic(22);
      },
      useActiveSkill: () => {
        if (skillCd > 0) return;
        const cdMul = pet.id === 'neon_kitsune' ? 0.88 : 1;
        skillCd = Math.max(8, hero.cooldownSec || 18) * cdMul;
        skillActiveTimer = 5.5;
        shield = Math.min(100, shield + 45);
        if (hero.id === 'sora' || hero.id === 'vex') hp = Math.min(maxHp, hp + 45);
        if (hero.id === 'aryan') {
          ammoBySlot[activeSlot] = getWeaponById(slotsRef.current[activeSlot]).magSize;
        }
        pushFeed(`⚡ ${hero.skillName} Activated!`);
        triggerArcadeHaptic(28);
      },
      toggleVehicle: () => {
        if (activeVehicle) {
          px = activeVehicle.x + 2.2;
          pz = activeVehicle.z;
          activeVehicle = null;
          return;
        }
        for (const v of built.vehicles) {
          if (Math.hypot(v.x - px, v.z - pz) < 4.5) {
            activeVehicle = v;
            pushFeed(`Entered ${v.kind.toUpperCase()}`);
            triggerArcadeHaptic(20);
            break;
          }
        }
      },
      switchSlot: (s) => {
        activeSlot = s;
        reloading = false;
        scopeLevel = 0;
      },
      emote: () => {
        playerRig.bodyGroup.rotation.y += Math.PI * 2;
        pushFeed(`${profile.playerName} performed Victory Emote`);
      },
      buyClashWeapon: (wId) => {
        const w = getWeaponById(wId);
        if (clashCash >= w.priceClash) {
          clashCash -= w.priceClash;
          slotsRef.current[0] = w.id;
          ammoBySlot[0] = w.magSize;
          activeSlot = 0;
          pushFeed(`Bought ${w.name}`);
        }
      },
      closeClashBuy: () => { clashBuyOpen = false; },
      boostVehicle: () => {
        if (activeVehicle) {
          activeVehicle.speed = Math.min(34, activeVehicle.speed + 12);
          triggerArcadeHaptic(18);
        }
      },
      skipSpawn: () => {
        if (phase === 'spawn') startSkyDrop();
      },
    };

    // Keyboard & Pointer Listeners
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      inputRef.current.keys.add(k);
      if (k === ' ') actionRef.current.jump();
      else if (k === 'c') actionRef.current.toggleCrouch();
      else if (k === 'r') actionRef.current.reload();
      else if (k === 'q') actionRef.current.deployShieldWall();
      else if (k === 'e') actionRef.current.useActiveSkill();
      else if (k === 'h') actionRef.current.useMedkit();
      else if (k === 'v') actionRef.current.toggleVehicle();
      else if (k === '1') actionRef.current.switchSlot(0);
      else if (k === '2') actionRef.current.switchSlot(1);
      else if (k === '3') actionRef.current.switchSlot(2);
      else if (k === 'f') inputRef.current.firing = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      inputRef.current.keys.delete(k);
      if (k === 'f') inputRef.current.firing = false;
    };
    const onLook = (e: Event) => {
      const detail = (e as CustomEvent<{ dx: number; dy: number }>).detail;
      if (!detail) return;
      yaw -= detail.dx * 0.0085;
      pitch = THREE.MathUtils.clamp(pitch - detail.dy * 0.006, -0.55, 0.55);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('primex-look', onLook);

    const onResize = () => {
      if (!container) return;
      camera.aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      webgl.renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    };
    window.addEventListener('resize', onResize);

    const rafRef = { current: 0 };
    let last = performance.now();
    let elapsed = 0;
    let hudTimer = 0;
    let syncTimer = 0;
    const _v = new THREE.Vector3();

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      hudTimer += dt;
      syncTimer += dt;

      if (hitMarkerTimer > 0) hitMarkerTimer = Math.max(0, hitMarkerTimer - dt);
      if (skillCd > 0) skillCd = Math.max(0, skillCd - dt);
      if (skillActiveTimer > 0) skillActiveTimer = Math.max(0, skillActiveTimer - dt);
      if (fireCd > 0) fireCd = Math.max(0, fireCd - dt);

      // Phase progression
      if (phase === 'spawn') {
        phaseTimer -= dt;
        if (phaseTimer <= 0) startSkyDrop();
      } else if (phase === 'play') {
        survivalSec += dt;
        if (!isTraining) {
          zoneRadius = Math.max(12, zoneRadius - dt * (isClash ? 0.45 : 0.72));
          built.zoneMesh.scale.set(zoneRadius, 1, zoneRadius);
        }
      }

      // Reload & Medkit progress
      if (reloading) {
        const w = getWeaponById(slotsRef.current[activeSlot]);
        reloadElapsed += dt * 1000;
        if (reloadElapsed >= w.reloadMs) {
          const need = w.magSize - ammoBySlot[activeSlot];
          const take = Math.min(need, reserveAmmo);
          ammoBySlot[activeSlot] += take;
          reserveAmmo -= take;
          reloading = false;
          reloadElapsed = 0;
        }
      }
      if (healingElapsed > 0) {
        const healTime = pet.id === 'shadow_fang' ? 2.4 : 3.0;
        healingElapsed += dt;
        if (healingElapsed >= healTime) {
          healingElapsed = 0;
          medkits = Math.max(0, medkits - 1);
          hp = Math.min(maxHp, hp + 75);
          pushFeed('+75 HP Restored');
        }
      }
      if (pet.id === 'panda_bot' && phase === 'play' && elapsed % 3 < dt) {
        hp = Math.min(maxHp, hp + 2);
      }

      // Movement Input
      const keys = inputRef.current.keys;
      let moveX = inputRef.current.joyX;
      let moveZ = inputRef.current.joyY;
      if (keys.has('w') || keys.has('arrowup')) moveZ -= 1;
      if (keys.has('s') || keys.has('arrowdown')) moveZ += 1;
      if (keys.has('a') || keys.has('arrowleft')) moveX -= 1;
      if (keys.has('d') || keys.has('arrowright')) moveX += 1;
      if (inputRef.current.autoSprint && Math.abs(moveZ) < 0.1) moveZ = -0.92;
      const moveLen = Math.hypot(moveX, moveZ);
      if (moveLen > 1) {
        moveX /= moveLen;
        moveZ /= moveLen;
      }

      let curMoveSpeed = 0;
      if (activeVehicle) {
        const accel = -moveZ * 26;
        activeVehicle.speed = THREE.MathUtils.clamp(activeVehicle.speed + accel * dt, -10, 28);
        activeVehicle.speed *= Math.pow(0.25, dt);
        activeVehicle.yaw -= moveX * 2.1 * dt * (activeVehicle.speed >= 0 ? 1 : -1);
        const vx = Math.sin(activeVehicle.yaw) * activeVehicle.speed;
        const vz = Math.cos(activeVehicle.yaw) * activeVehicle.speed;
        const [cx, cz] = collideWorld(activeVehicle.x + vx * dt, activeVehicle.z + vz * dt, 1.8);
        activeVehicle.x = cx;
        activeVehicle.z = cz;
        const vyG = isClash ? 0 : groundHeightAt(mapId, cx, cz);
        activeVehicle.root.position.set(cx, vyG, cz);
        activeVehicle.root.rotation.y = activeVehicle.yaw;
        const vehSpeed = activeVehicle.speed;
        activeVehicle.wheels.forEach((w) => { w.rotation.x += vehSpeed * dt * 1.8; });
        px = cx;
        pz = cz;
        py = vyG;
        yaw = activeVehicle.yaw + Math.PI;
        curMoveSpeed = Math.abs(activeVehicle.speed);
      } else {
        const speedBoost = skillActiveTimer > 0 && hero.id === 'kael' ? 1.25 : 1;
        const baseSpd = (crouching ? 4.4 : 8.2) * hero.speedMul * speedBoost;
        const fwdX = -Math.sin(yaw);
        const fwdZ = -Math.cos(yaw);
        const rightX = Math.cos(yaw);
        const rightZ = -Math.sin(yaw);
        const wx = (fwdX * -moveZ + rightX * moveX) * baseSpd;
        const wz = (fwdZ * -moveZ + rightZ * moveX) * baseSpd;
        const [nx, nz] = collideWorld(px + wx * dt, pz + wz * dt, 0.55);
        px = nx;
        pz = nz;
        curMoveSpeed = Math.hypot(wx, wz);

        const gY = isClash ? 0 : groundHeightAt(mapId, px, pz);
        if (phase === 'drop') {
          const dropSpd = pet.id === 'volt_falcon' ? -8.5 : -6.6;
          py += dropSpd * dt;
          if (py <= gY) {
            py = gY;
            grounded = true;
            phase = 'play';
            spawnGraceTimer = 3.0; // 3s fair spawn shield grace
            pushFeed('Touchdown! 3s Spawn Shield active');
          }
        } else {
          vy -= 21 * dt;
          py += vy * dt;
          if (py <= gY) {
            py = gY;
            vy = 0;
            grounded = true;
          }
        }
      }

      // Kickable Energy Football (Spawn Island fun)
      const fDist = Math.hypot(built.football.position.x - px, built.football.position.z - pz);
      if (fDist < 1.6) {
        ballVel.set((built.football.position.x - px) * 9, 3.2, (built.football.position.z - pz) * 9);
      }
      built.football.position.addScaledVector(ballVel, dt);
      const fbG = (isClash ? 0 : groundHeightAt(mapId, built.football.position.x, built.football.position.z)) + 0.55;
      if (built.football.position.y > fbG) ballVel.y -= 14 * dt;
      else {
        built.football.position.y = fbG;
        ballVel.y = Math.abs(ballVel.y) * 0.45;
        ballVel.x *= Math.pow(0.18, dt);
        ballVel.z *= Math.pow(0.18, dt);
      }

      // Auto-pickup Loot
      if (settingsRef.current.autoPickup && phase === 'play' && !activeVehicle) {
        for (const l of built.lootMeshes) {
          if (l.picked) continue;
          l.mesh.rotation.y += dt * 1.4;
          if (Math.hypot(l.x - px, l.z - pz) < 2.2) {
            l.picked = true;
            l.mesh.visible = false;
            if (l.kind === 'medkit') { medkits += 1; pushFeed('+1 Medkit'); }
            else if (l.kind === 'shield') { shield = Math.min(100, shield + 35); shieldsLeft += 1; pushFeed('+35 Shield & Wall'); }
            else if (l.kind === 'ammo') { reserveAmmo += 60; pushFeed('+60 Ammo'); }
            else { clashCash += 350; pushFeed('Loot Crate Bonus!'); }
          }
        }
      }

      // Zone Damage
      const distFromCenter = Math.hypot(px, pz);
      const outOfZone = phase === 'play' && !isTraining && distFromCenter > zoneRadius;
      if (outOfZone) {
        hp -= dt * 6.5;
      }

      // Firing
      if (inputRef.current.firing) doFire();

      // Update player rig + pet
      playerRig.root.visible = !activeVehicle;
      playerRig.root.position.set(px, py, pz);
      playerRig.root.rotation.y = yaw + Math.PI;
      playerRig.update(dt, {
        moveSpeed: curMoveSpeed,
        firing: inputRef.current.firing && !reloading && fireCd > 0.02,
        crouching,
        gliding: phase === 'drop',
      });
      petRig.root.visible = !activeVehicle;
      petRig.root.position.set(px - Math.cos(yaw) * 1.15, py, pz + Math.sin(yaw) * 1.15);
      petRig.root.rotation.y = yaw + Math.PI;
      petRig.update(elapsed);

      if (spawnGraceTimer > 0) spawnGraceTimer = Math.max(0, spawnGraceTimer - dt);

      // TRUE BATTLE ROYALE BOT-VS-BOT & SQUAD AI (with LOS wall checks + max 2 player aggro)
      let aliveEnemies = 0;
      let playerAggroCount = 0;

      for (const b of bots) {
        if (!b.alive) {
          if (b.dissolveTimer > 0) {
            b.dissolveTimer = Math.max(0, b.dissolveTimer - dt);
            b.rig.root.scale.setScalar(Math.max(0.01, b.dissolveTimer / 0.65));
            if (b.dissolveTimer === 0) b.rig.root.visible = false;
          }
          continue;
        }
        if (b.team === 'enemy') aliveEnemies++;
        if (b.firingFlash > 0) b.firingFlash = Math.max(0, b.firingFlash - dt);

        let bSpeed = isTraining ? 0 : phase === 'spawn' ? 2.4 : 4.3;
        const distFromCenter = Math.hypot(b.x, b.z);
        const needZoneRotate = phase === 'play' && !isTraining && distFromCenter > zoneRadius * 0.86;

        // Scan nearest VISIBLE target within 42m (both other enemy bots AND player)
        let targetBot: BotEntity | null = null;
        let targetIsPlayer = false;
        let bestDist = 42;

        if (phase === 'play' && !isTraining) {
          for (const other of bots) {
            if (!other.alive || other.id === b.id || other.squadId === b.squadId) continue;
            const d = Math.hypot(other.x - b.x, other.z - b.z);
            if (d < bestDist && hasLineOfSight(b.x, b.z, other.x, other.z, built.colliders, shieldWalls)) {
              bestDist = d;
              targetBot = other;
              targetIsPlayer = false;
            }
          }

          // Consider human player only if enemy, visible, within 42m, and <= 2 bots focusing player
          if (b.team === 'enemy' && playerAggroCount < 2 && hp > 0 && !activeVehicle) {
            const dp = Math.hypot(px - b.x, pz - b.z);
            if (
              dp < bestDist &&
              hasLineOfSight(b.x, b.z, px, pz, built.colliders, shieldWalls)
            ) {
              bestDist = dp;
              targetBot = null;
              targetIsPlayer = true;
            }
          }
        }

        if (needZoneRotate && !targetBot && !targetIsPlayer) {
          b.state = 'rotate_zone';
          b.moveAngle = Math.atan2(-b.x, -b.z);
          b.yaw = b.moveAngle;
          bSpeed = 5.4;
        } else if (targetBot || targetIsPlayer) {
          b.state = b.hp < 35 ? 'cover' : 'engage';
          if (targetIsPlayer) playerAggroCount++;
          const tx = targetIsPlayer ? px : targetBot!.x;
          const tz = targetIsPlayer ? pz : targetBot!.z;
          const ty = targetIsPlayer ? py : targetBot!.y;
          b.targetId = targetIsPlayer ? 'player' : targetBot!.id;
          b.yaw = Math.atan2(tx - b.x, tz - b.z);

          if (b.state === 'cover') {
            b.moveAngle = b.yaw + Math.PI * 0.72;
            bSpeed = 4.6;
          } else if (bestDist > 18) {
            b.moveAngle = b.yaw;
          } else {
            // Tactical strafe around target
            b.moveAngle = b.yaw + (parseInt(b.id.slice(4), 10) % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
            bSpeed = 2.6;
          }

          b.fireCd -= dt;
          if (b.fireCd <= 0) {
            b.fireCd = 0.75 + Math.random() * 1.1;
            b.firingFlash = 0.12;
            const spreadErr = targetIsPlayer ? 1.55 : 0.9;
            spawnTracer(
              new THREE.Vector3(b.x, b.y + 1.4, b.z),
              new THREE.Vector3(
                tx + (Math.random() - 0.5) * spreadErr,
                ty + 1.15 + (Math.random() - 0.5) * 0.5,
                tz + (Math.random() - 0.5) * spreadErr
              ),
              targetIsPlayer ? '#fb7185' : '#fbbf24'
            );

            if (targetIsPlayer) {
              // Respect 3s spawn shield grace + realistic accuracy
              if (spawnGraceTimer <= 0 && Math.random() < 0.29) {
                const dmg = hero.id === 'rohan' && skillActiveTimer > 0 ? 5 : 7;
                if (shield > 0) shield = Math.max(0, shield - dmg);
                else hp -= dmg;
              }
            } else if (targetBot) {
              // Real Bot-vs-Bot damage + Loot Crate drop + Kill Feed!
              const bDmg = 14 + Math.floor(Math.random() * 15);
              if (Math.random() < 0.58) {
                if (targetBot.shield > 0) {
                  const abs = Math.min(targetBot.shield, bDmg);
                  targetBot.shield -= abs;
                  targetBot.hp -= bDmg - abs;
                } else {
                  targetBot.hp -= bDmg;
                }
                spawnSparks(new THREE.Vector3(targetBot.x, targetBot.y + 1.2, targetBot.z), '#fbbf24', 5);
                if (targetBot.hp <= 0) {
                  targetBot.alive = false;
                  targetBot.dissolveTimer = 0.65;
                  spawnSparks(new THREE.Vector3(targetBot.x, targetBot.y + 1.1, targetBot.z), '#f43f5e', 12);
                  dropLootCrate(targetBot.x, targetBot.z);
                  pushFeed(`${b.name} eliminated ${targetBot.name} · ${b.weaponName}`);
                }
              }
            }
          }
        } else {
          b.state = 'roam';
          b.targetId = null;
          b.changeDirTimer -= dt;
          if (b.changeDirTimer <= 0) {
            b.changeDirTimer = 1.6 + Math.random() * 2.4;
            b.moveAngle = distFromCenter > zoneRadius * 0.78
              ? Math.atan2(-b.x, -b.z)
              : Math.random() * Math.PI * 2;
          }
        }

        // Zone damage to bots too so matches naturally tighten to final circle!
        if (phase === 'play' && !isTraining && distFromCenter > zoneRadius) {
          b.hp -= dt * 5.2;
          if (b.hp <= 0) {
            b.alive = false;
            b.dissolveTimer = 0.55;
            dropLootCrate(b.x, b.z);
            pushFeed(`${b.name} eliminated by Safe Zone`);
          }
        }

        if (bSpeed > 0) {
          const [bx, bz] = collideWorld(b.x + Math.sin(b.moveAngle) * bSpeed * dt, b.z + Math.cos(b.moveAngle) * bSpeed * dt, 0.55);
          b.x = bx;
          b.z = bz;
          b.y = isClash ? 0 : groundHeightAt(mapId, bx, bz);
        }
        b.rig.root.position.set(b.x, b.y, b.z);
        b.rig.root.rotation.y = b.yaw;
        b.rig.update(dt, {
          moveSpeed: bSpeed,
          firing: b.firingFlash > 0 && !isTraining,
          crouching: b.state === 'cover',
          gliding: false,
        });
      }

      // Shield walls lifetime
      for (let i = shieldWalls.length - 1; i >= 0; i--) {
        shieldWalls[i].life -= dt;
        if (shieldWalls[i].life <= 0) {
          scene.remove(shieldWalls[i].mesh);
          disposeObject3D(shieldWalls[i].mesh);
          shieldWalls.splice(i, 1);
        }
      }

      // Sparks & Tracers
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        s.vy -= 14 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.scale.setScalar(Math.max(0.01, s.life * 2.4));
        if (s.life <= 0) {
          scene.remove(s.mesh);
          (s.mesh.material as THREE.Material).dispose();
          sparks.splice(i, 1);
        }
      }
      for (let i = tracers.length - 1; i >= 0; i--) {
        tracers[i].life -= dt;
        if (tracers[i].life <= 0) {
          scene.remove(tracers[i].line);
          tracers[i].line.geometry.dispose();
          (tracers[i].line.material as THREE.Material).dispose();
          tracers.splice(i, 1);
        }
      }

      // Check Victory / Defeat
      if (!matchEnded && phase === 'play' && !isTraining) {
        if (hp <= 0) {
          hp = 0;
          if (isClash) {
            clashScore = [clashScore[0], clashScore[1] + 1];
            if (clashScore[1] >= 4) {
              matchEnded = true;
              finishMatch(false, 2, 2, kills, damage, survivalSec);
            } else {
              hp = maxHp; shield = 60; clashRound++; clashCash += 1200; clashBuyOpen = true;
              px = 0; pz = 26;
              pushFeed(`Round Lost — Round ${clashRound}`);
            }
          } else {
            matchEnded = true;
            finishMatch(false, aliveEnemies + 1, botTotal + 1, kills, damage, survivalSec);
          }
        } else if (aliveEnemies === 0) {
          if (isClash) {
            clashScore = [clashScore[0] + 1, clashScore[1]];
            if (clashScore[0] >= 4) {
              matchEnded = true;
              finishMatch(true, 1, 2, kills, damage, survivalSec);
            } else {
              clashRound++; clashCash += 1600; clashBuyOpen = true;
              hp = maxHp; shield = 60; px = 0; pz = 26;
              bots.filter((b) => b.team === 'enemy').forEach((b, idx) => {
                b.alive = true; b.hp = b.maxHp; b.x = idx * 6 - 9; b.z = -24; b.rig.root.visible = true; b.rig.root.scale.setScalar(1);
              });
              pushFeed(`Round Won! Round ${clashRound}`);
            }
          } else {
            matchEnded = true;
            finishMatch(true, 1, botTotal + 1, kills, damage, survivalSec);
          }
        }
      }

      // Over-the-shoulder Tactical Camera + FOV Scope Zoom
      const targetFov = scopeLevel === 4 ? 22 : scopeLevel === 2 ? 36 : activeVehicle ? 70 : 62;
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 12));
      camera.updateProjectionMatrix();

      const camDist = activeVehicle ? 8.2 : scopeLevel > 0 ? 1.1 : phase === 'drop' ? 9.5 : 5.4;
      const camHeight = activeVehicle ? 3.5 : crouching ? 1.65 : 2.25;
      const sideOff = scopeLevel > 0 ? 0 : 0.72;
      const camX = px + Math.sin(yaw) * camDist + Math.cos(yaw) * sideOff;
      const camZ = pz + Math.cos(yaw) * camDist - Math.sin(yaw) * sideOff;
      const camY = py + camHeight + Math.sin(pitch) * (scopeLevel > 0 ? 0.1 : -1.5);
      camera.position.set(camX, camY, camZ);

      _v.set(
        px - Math.sin(yaw) * 24 + Math.cos(yaw) * sideOff,
        py + 1.5 + Math.sin(pitch) * 18,
        pz - Math.cos(yaw) * 24 - Math.sin(yaw) * sideOff
      );
      camera.lookAt(_v);

      // Optional Realtime Online Presence Sync
      if (isOnlineMode && realtimeChannel && syncTimer > 0.25) {
        syncTimer = 0;
        try {
          realtimeChannel.send({
            type: 'broadcast',
            event: 'arcade_evt',
            payload: {
              eventId: `${profile.playerId}-${Date.now()}`,
              senderId: profile.playerId,
              senderName: profile.playerName,
              game: 'primex',
              type: 'pos',
              payload: { x: px, z: pz, yaw, kills },
              ts: Date.now(),
            },
          });
        } catch {}
      }

      webgl.renderer.render(scene, camera);

      // Throttled HUD updates (~10Hz for silky FPS)
      if (hudTimer >= 0.095) {
        hudTimer = 0;
        const w = getWeaponById(slotsRef.current[activeSlot]);
        const nearVeh = !activeVehicle
          ? built.vehicles.find((v) => Math.hypot(v.x - px, v.z - pz) < 4.5)?.kind || null
          : null;
        setHud((prev) => ({
          ...prev,
          phase: matchEnded ? 'summary' : phase,
          countdown: Math.max(0, Math.ceil(phaseTimer)),
          hp: Math.round(hp),
          maxHp,
          shield: Math.round(shield),
          alive: aliveEnemies + 1,
          total: botTotal + 1,
          kills,
          damage,
          survivalSec,
          zoneRadius: Math.round(zoneRadius),
          outOfZone,
          ammo: ammoBySlot[activeSlot],
          magSize: w.magSize,
          reserveAmmo,
          reloading,
          reloadPct: reloading ? Math.min(100, Math.round((reloadElapsed / w.reloadMs) * 100)) : 0,
          activeSlot,
          scopeLevel,
          crouching,
          medkits,
          healingPct: healingElapsed > 0 ? Math.min(100, Math.round((healingElapsed / (pet.id === 'shadow_fang' ? 2.4 : 3.0)) * 100)) : 0,
          shieldsLeft,
          skillCd: Math.ceil(skillCd),
          skillReady: skillCd <= 0,
          inVehicle: Boolean(activeVehicle),
          nearVehicleKind: nearVeh,
          hitMarker: hitMarkerTimer > 0,
          compassDeg: Math.round((((-yaw * 180) / Math.PI) % 360 + 360) % 360),
          feed: [...feed],
          clashScore: [...clashScore] as [number, number],
          clashRound,
          clashCash,
          clashBuyOpen,
          playerPos: { x: px, z: pz },
          minimapDots: [
            ...bots
              .filter((b) => b.alive && (b.team === 'ally' || Math.hypot(b.x - px, b.z - pz) < 55 || skillActiveTimer > 0))
              .slice(0, 14)
              .map((b) => ({ x: b.x, z: b.z, kind: b.team })),
            ...built.vehicles.map((v) => ({ x: v.x, z: v.z, kind: 'veh' as const })),
          ],
        }));
      }

      if (!matchEnded) {
        scheduleNextFrame(webgl.isSoftwareGl, rafRef, tick);
      }
    };
    tick();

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

  const activeWeapon = getWeaponById(slotsRef.current[hud.activeSlot]);
  const sensScale =
    hud.scopeLevel === 4
      ? profile.primeX.settings.scope4xSensitivity / 100
      : hud.scopeLevel === 2
      ? profile.primeX.settings.scope2xSensitivity / 100
      : profile.primeX.settings.generalSensitivity / 100;

  return (
    <div className="relative w-full h-full bg-[#090e1c] text-white overflow-hidden select-none touch-none">
      {/* Isolated Full-Bleed WebGL Canvas */}
      <div ref={containerRef} className="absolute inset-0" />

      {/* Look/Aim Touch Drag Surface (Right 60% of screen) */}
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

      {/* Crosshair + Scope Overlay + Reload Ring + Hit Marker */}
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
              {hud.hitMarker && (
                <div className="absolute inset-1 border-2 border-amber-400 rotate-45 opacity-95" />
              )}
              {hud.reloading && profile.primeX.settings.reloadOnCrosshair && (
                <div className="absolute -bottom-4 text-[9px] font-black text-amber-300 bg-black/70 px-1 rounded">
                  {hud.reloadPct}%
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TOP-LEFT: Minimap + Exit/Settings */}
      <div className="absolute top-2 left-2 z-30 flex items-start gap-2">
        <div className="w-[74px] h-[74px] sm:w-[88px] sm:h-[88px] rounded-xl bg-[#07111f]/90 border border-cyan-400/40 relative overflow-hidden">
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              className="rounded-full border border-cyan-400/70"
              style={{
                width: `${Math.min(92, (hud.zoneRadius / 120) * 90)}%`,
                height: `${Math.min(92, (hud.zoneRadius / 120) * 90)}%`,
              }}
            />
          </div>
          {hud.minimapDots.map((d, i) => {
            const dx = ((d.x - hud.playerPos.x) / 110) * 44;
            const dz = ((d.z - hud.playerPos.z) / 110) * 44;
            return (
              <span
                key={i}
                className={`absolute w-1.5 h-1.5 rounded-full ${
                  d.kind === 'enemy' ? 'bg-rose-500' : d.kind === 'ally' ? 'bg-emerald-400' : 'bg-amber-300'
                }`}
                style={{ left: `calc(50% + ${dx}px)`, top: `calc(50% + ${dz}px)` }}
              />
            );
          })}
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white border border-cyan-400" />
        </div>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={onBackToLobby}
            className="w-7 h-7 rounded-lg bg-[#0d1426]/92 border border-white/15 flex items-center justify-center cursor-pointer"
            aria-label="Exit to Lobby"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-7 h-7 rounded-lg bg-[#0d1426]/92 border border-white/15 flex items-center justify-center cursor-pointer"
            aria-label="Controls Settings"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => actionRef.current.emote()}
            className="w-7 h-7 rounded-lg bg-[#0d1426]/92 border border-white/15 flex items-center justify-center text-[10px] cursor-pointer"
            aria-label="Emote"
          >
            😎
          </button>
        </div>
      </div>

      {/* TOP-CENTER: Compass + Spawn/Clash/Zone Warning */}
      <div className="absolute top-2 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 pointer-events-none">
        <div className="px-3 py-0.5 rounded-lg bg-[#080d1b]/90 border border-white/15 text-[10px] font-mono font-black text-cyan-200 tracking-widest">
          HDG {hud.compassDeg}° · {hud.zoneRadius}m
        </div>
        {hud.phase === 'spawn' && (
          <div className="px-3 py-1 rounded-lg bg-amber-500/95 text-black text-[11px] font-black flex items-center gap-2 pointer-events-auto">
            <span>Spawn Island · Drop in {hud.countdown}s</span>
            <button
              type="button"
              onClick={() => actionRef.current.skipSpawn()}
              className="px-2 py-0.5 rounded bg-black text-amber-300 text-[9px] font-black cursor-pointer"
            >
              DROP NOW
            </button>
          </div>
        )}
        {mode === 'clash' && (
          <div className="px-3 py-0.5 rounded-lg bg-[#0b1224]/92 border border-amber-400/40 text-xs font-black">
            <span className="text-emerald-400">{hud.clashScore[0]}</span>
            <span className="mx-2 text-zinc-400">R{hud.clashRound}</span>
            <span className="text-rose-400">{hud.clashScore[1]}</span>
          </div>
        )}
        {hud.outOfZone && (
          <div className="px-2.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black">
            ⚠ Outside Safe Zone!
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Brand + Ping + Alive + KOs + Weapons */}
      <div className="absolute top-2 right-2 z-30 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#080d1b]/92 border border-white/15 text-[10px] font-black">
          <span className="text-amber-300 hidden sm:inline">PRIMEX</span>
          {isOnlineMode && (
            <span className="inline-flex items-center gap-0.5 text-emerald-400">
              <Wifi className="w-3 h-3" /> {hud.pingMs}ms
            </span>
          )}
          <span className="text-white">ALIVE {hud.alive}</span>
          <span className="text-rose-400">KO {hud.kills}</span>
        </div>
        {/* 3 Weapon Slots */}
        <div className="flex gap-1">
          {([0, 1, 2] as const).map((slot) => {
            const w = getWeaponById(slotsRef.current[slot]);
            const active = hud.activeSlot === slot;
            return (
              <button
                key={slot}
                type="button"
                onClick={() => actionRef.current.switchSlot(slot)}
                className={`px-2 py-1 rounded-lg border text-left cursor-pointer ${
                  active
                    ? 'bg-amber-500/25 border-amber-400 text-white'
                    : 'bg-[#080d1b]/88 border-white/10 text-zinc-300'
                }`}
              >
                <div className="text-[9px] font-black truncate max-w-[66px]">{w.name.replace('Prime-', '')}</div>
                {active && (
                  <div className="text-[8px] font-mono text-cyan-300">
                    {w.class === 'MELEE' ? '∞' : `${hud.ammo}/${hud.reserveAmmo}`}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Clash Pre-Round Buy Menu */}
      {hud.clashBuyOpen && hud.phase === 'play' && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 w-[min(460px,92vw)] bg-[#080e1d]/95 border border-amber-400/50 rounded-xl p-3 space-y-2 shadow-2xl">
          <div className="flex items-center justify-between text-xs font-black">
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <ShoppingBag className="w-4 h-4" /> Clash Buy • ${hud.clashCash}
            </span>
            <button
              type="button"
              onClick={() => actionRef.current.closeClashBuy()}
              className="px-2 py-0.5 rounded bg-emerald-500 text-black text-[10px] font-black cursor-pointer"
            >
              Ready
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
        </div>
      )}

      {/* BOTTOM-LEFT: Touch Joystick + Utility Buttons */}
      <div className="absolute bottom-3 left-3 z-30 flex items-end gap-2">
        <div
          className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white/[0.08] border border-white/25 relative flex items-center justify-center touch-none"
          onPointerMove={(e) => {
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
          <div className="w-10 h-10 rounded-full bg-cyan-400/50 border border-white/60 pointer-events-none" />
        </div>
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => actionRef.current.useMedkit()}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-600/90 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
          >
            <Heart className="w-3.5 h-3.5" /> {hud.healingPct > 0 ? `${hud.healingPct}%` : hud.medkits}
          </button>
          <button
            type="button"
            onClick={() => actionRef.current.deployShieldWall()}
            className="px-2.5 py-1.5 rounded-lg bg-cyan-600/90 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5" /> {hud.shieldsLeft}
          </button>
          <button
            type="button"
            onClick={() => actionRef.current.useActiveSkill()}
            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black inline-flex items-center gap-1 cursor-pointer ${
              hud.skillReady ? 'bg-amber-500 text-black' : 'bg-zinc-800/90 text-zinc-400'
            }`}
          >
            <Zap className="w-3.5 h-3.5" /> {hud.skillReady ? 'SKILL' : `${hud.skillCd}s`}
          </button>
        </div>
      </div>

      {/* BOTTOM-CENTER: HP / Shield + Kill Feed */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 w-[min(240px,46vw)] pointer-events-none">
        {hud.feed.slice(0, 2).map((line, i) => (
          <div key={i} className="px-2 py-0.5 rounded bg-black/70 text-[9px] font-bold text-amber-200 truncate max-w-full">
            {line}
          </div>
        ))}
        <div className="w-full p-1.5 rounded-xl bg-[#080d1b]/92 border border-white/15 space-y-1">
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-cyan-400 transition-all" style={{ width: `${Math.min(100, hud.shield)}%` }} />
          </div>
          <div className="h-2.5 rounded-full bg-white/10 overflow-hidden relative">
            <div className="h-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all" style={{ width: `${Math.min(100, (hud.hp / hud.maxHp) * 100)}%` }} />
            <span className="absolute inset-0 flex items-center justify-center text-[8px] font-black text-black">
              {hud.hp}/{hud.maxHp}
            </span>
          </div>
        </div>
      </div>

      {/* BOTTOM-RIGHT: Action Controls (Fire, Scope, Reload, Jump, Crouch, Drive) */}
      <div className="absolute bottom-3 right-3 z-30 flex flex-col items-end gap-2">
        {(hud.nearVehicleKind || hud.inVehicle) && (
          <div className="flex gap-1.5">
            {hud.inVehicle && (
              <button
                type="button"
                onClick={() => actionRef.current.boostVehicle()}
                className="px-3 py-1.5 rounded-lg bg-amber-400 text-black text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5" /> BOOST
              </button>
            )}
            <button
              type="button"
              onClick={() => actionRef.current.toggleVehicle()}
              className="px-3 py-1.5 rounded-lg bg-cyan-500 text-black text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <Car className="w-3.5 h-3.5" /> {hud.inVehicle ? 'EXIT' : `DRIVE ${hud.nearVehicleKind?.toUpperCase()}`}
            </button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => actionRef.current.toggleScope()}
            className={`w-11 h-11 rounded-full border flex items-center justify-center text-[10px] font-black cursor-pointer ${
              hud.scopeLevel > 0 ? 'bg-cyan-500 text-black border-white' : 'bg-[#0b1224]/92 text-white border-white/25'
            }`}
          >
            {hud.scopeLevel > 0 ? `${hud.scopeLevel}x` : <Crosshair className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => actionRef.current.reload()}
            className="w-11 h-11 rounded-full bg-[#0b1224]/92 border border-white/25 flex items-center justify-center cursor-pointer"
          >
            <RotateCw className="w-4 h-4 text-amber-300" />
          </button>
          <button
            type="button"
            onPointerDown={() => { inputRef.current.firing = true; }}
            onPointerUp={() => { inputRef.current.firing = false; }}
            onPointerLeave={() => { inputRef.current.firing = false; }}
            onPointerCancel={() => { inputRef.current.firing = false; }}
            className="w-16 h-16 rounded-full bg-gradient-to-br from-rose-500 to-amber-500 active:scale-95 border-2 border-white/70 text-white text-[11px] font-black shadow-xl cursor-pointer flex items-center justify-center"
          >
            FIRE
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => actionRef.current.toggleCrouch()}
            className={`px-3 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
              hud.crouching ? 'bg-amber-400 text-black border-white' : 'bg-[#0b1224]/90 text-zinc-200 border-white/20'
            }`}
          >
            CROUCH
          </button>
          <button
            type="button"
            onClick={() => actionRef.current.jump()}
            className="px-3 py-1 rounded-lg bg-[#0b1224]/90 text-zinc-200 border border-white/20 text-[10px] font-black cursor-pointer"
          >
            JUMP
          </button>
          <span className="px-2 py-1 rounded-lg bg-black/70 text-[9px] font-mono text-cyan-300 hidden sm:inline">
            {activeWeapon.class}
          </span>
        </div>
      </div>

      {/* MATCH SUMMARY OVERLAY */}
      {hud.phase === 'summary' && (
        <div className="fixed inset-0 z-[1150] bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0b1224] border border-amber-400/50 rounded-2xl p-5 text-center space-y-4 shadow-2xl">
            <Trophy className={`w-12 h-12 mx-auto ${hud.won ? 'text-amber-400' : 'text-cyan-400'}`} />
            <div>
              <h3 className="text-2xl font-black tracking-wider text-white">
                {hud.won ? 'PRIME BOOYAH! (#1)' : `RANK #${hud.rank}`}
              </h3>
              <p className="text-xs font-bold text-zinc-300 mt-0.5">{mapDef.name} · {mode.toUpperCase()}</p>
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
      />
    </div>
  );
};
