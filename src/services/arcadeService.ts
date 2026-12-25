import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { getTodayIstDateString } from './festivalThemeService';
import {
  PRIMEX_HEROES,
  PRIMEX_PETS,
  PRIMEX_ROYALE_PRIZES,
  PRIMEX_VAULT_ITEMS,
  PRIMEX_WEAPONS,
  LUDO_BOARD_THEMES,
  NITRO_CAR_SKINS,
  PrimeXMapId,
  PrimeXModeId,
  PrimeXRoyalePrize,
  PrimeXVaultSlot,
} from '../games/primex/primeXCatalog';

export type ArcadeRankTier =
  | 'Rookie'
  | 'Bronze'
  | 'Silver'
  | 'Gold'
  | 'Platinum'
  | 'Diamond'
  | 'Master'
  | 'Prime Legend';

export type PrimeXGraphicsPreset = 'Low' | 'Medium' | 'High' | 'Ultra';
export type PrimeXRoleTag = 'Rusher' | 'Sniper' | 'Support' | 'IGL';

export interface ArcadeSkin {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  cost: number;
}

export interface ArcadeDailyMission {
  id: string;
  label: string;
  target: number;
  progress: number;
  rewardXp: number;
  rewardCoins: number;
  rewardGems?: number;
  claimed: boolean;
}

export interface ArcadeLeaderboardEntry {
  id: string;
  name: string;
  game: string;
  score: number;
  rank: ArcadeRankTier;
  level: number;
  ts: number;
}

export interface PrimeXMatchRecord {
  id: string;
  mode: PrimeXModeId;
  mapId: PrimeXMapId;
  rank: number;
  total: number;
  kills: number;
  damage: number;
  survivalSec: number;
  won: boolean;
  ts: number;
}

export interface PrimeXFriendEntry {
  uid: string;
  name: string;
  level: number;
  rank: ArcadeRankTier;
  status: 'Online' | 'In Match' | 'Offline';
  heroId: string;
}

export interface PrimeXControlSettings {
  aimPrecision: 'Default' | 'Precise' | 'Full Control';
  leftFireButton: 'Always' | 'Scope Only' | 'Off';
  holdFireToScope: boolean;
  quickWeaponSwitch: boolean;
  quickReload: boolean;
  reloadOnCrosshair: boolean;
  freeLook: boolean;
  autoPickup: boolean;
  generalSensitivity: number;
  redDotSensitivity: number;
  scope2xSensitivity: number;
  scope4xSensitivity: number;
  graphicsPreset: PrimeXGraphicsPreset;
  sfxEnabled: boolean;
}

export interface PrimeXProfileState {
  ownedHeroes: string[];
  equippedHeroId: string;
  heroLevels: Record<string, number>;
  skillSlots: [string, string, string];
  ownedVaultIds: string[];
  equippedVault: Record<Exclude<PrimeXVaultSlot, 'bundle'>, string>;
  ownedPets: string[];
  equippedPetId: string;
  ownedWeaponSkins: string[];
  equippedWeaponSkins: Record<string, string>;
  weaponEvoLevels: Record<string, number>;
  equippedPrimaryWeaponId: string;
  equippedSecondaryWeaponId: string;
  ownedLudoThemes: string[];
  equippedLudoTheme: string;
  ownedNitroSkins: string[];
  equippedNitroSkin: string;
  settings: PrimeXControlSettings;
}

export interface ArcadeProfile {
  playerId: string;
  uid: string;
  playerName: string;
  xp: number;
  level: number;
  coins: number;
  gems: number;
  likes: number;
  honorScore: number;
  roleTag: PrimeXRoleTag;
  winStreak: number;
  bestStreak: number;
  totalWins: number;
  totalMatches: number;
  totalKills: number;
  dailyRewardClaimedDate: string;
  lastFreeSpinDate: string;
  eventTokens: number;
  unlockedSkins: string[];
  activeSkin: string;
  missionDate: string;
  dailyMissions: ArcadeDailyMission[];
  localLeaderboard: ArcadeLeaderboardEntry[];
  matchHistory: PrimeXMatchRecord[];
  friends: PrimeXFriendEntry[];
  squad: string[];
  primeX: PrimeXProfileState;
}

export interface ArcadePresencePlayer {
  id: string;
  name: string;
  level: number;
  skin: string;
  rank: ArcadeRankTier;
  heroId?: string;
  joinedAt: number;
}

export const ARCADE_SKINS: ArcadeSkin[] = [
  { id: 'crimson', name: 'Crimson Core', primary: '#ff1e56', secondary: '#ff6b35', cost: 0 },
  { id: 'cyan', name: 'Cyan Pulse', primary: '#06b6d4', secondary: '#3b82f6', cost: 120 },
  { id: 'violet', name: 'Violet Nova', primary: '#a855f7', secondary: '#ec4899', cost: 220 },
  { id: 'solar', name: 'Solar Gold', primary: '#f59e0b', secondary: '#facc15', cost: 350 },
  { id: 'emerald', name: 'Emerald Phantom', primary: '#10b981', secondary: '#22d3ee', cost: 480 },
];

const STORAGE_KEY = 'afp_arcade_profile_v1';

export function autoDetectGraphicsPreset(): PrimeXGraphicsPreset {
  if (typeof navigator === 'undefined') return 'Medium';
  try {
    const cores = navigator.hardwareConcurrency || 4;
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 4;
    if (cores >= 8 && mem >= 8) return 'High';
    if (cores >= 6 && mem >= 4) return 'Medium';
    return 'Low';
  } catch {
    return 'Medium';
  }
}

export function xpRequiredForLevel(level: number): number {
  return 100 + Math.max(0, level - 1) * 45;
}

export function getLevelFromXp(xp: number): { level: number; currentXp: number; nextLevelXp: number } {
  let lvl = 1;
  let rem = Math.max(0, Math.floor(xp));
  while (lvl < 99 && rem >= xpRequiredForLevel(lvl)) {
    rem -= xpRequiredForLevel(lvl);
    lvl++;
  }
  return { level: lvl, currentXp: rem, nextLevelXp: xpRequiredForLevel(lvl) };
}

export function getRankTier(level: number, totalWins: number): ArcadeRankTier {
  const pts = level * 10 + totalWins * 6;
  if (pts >= 420) return 'Prime Legend';
  if (pts >= 300) return 'Master';
  if (pts >= 210) return 'Diamond';
  if (pts >= 140) return 'Platinum';
  if (pts >= 90) return 'Gold';
  if (pts >= 55) return 'Silver';
  if (pts >= 25) return 'Bronze';
  return 'Rookie';
}

export function getSkinById(id: string): ArcadeSkin {
  return ARCADE_SKINS.find((s) => s.id === id) || ARCADE_SKINS[0];
}

function createFreshDailyMissions(): ArcadeDailyMission[] {
  return [
    { id: 'play_2', label: 'Play 2 Arena Matches', target: 2, progress: 0, rewardXp: 90, rewardCoins: 60, rewardGems: 5, claimed: false },
    { id: 'win_1', label: 'Win 1 Match / Booyah', target: 1, progress: 0, rewardXp: 120, rewardCoins: 85, rewardGems: 10, claimed: false },
    { id: 'ko_3', label: 'Score 3 KOs in PrimeX', target: 3, progress: 0, rewardXp: 110, rewardCoins: 75, rewardGems: 8, claimed: false },
    { id: 'quiz_3', label: 'Score 320+ in Prime Trivia', target: 1, progress: 0, rewardXp: 90, rewardCoins: 55, rewardGems: 5, claimed: false },
  ];
}

function randomPlayerId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().slice(0, 12);
    }
  } catch {}
  return `afp-${Math.random().toString(36).slice(2, 10)}`;
}

function randomUid9(): string {
  const first = 1 + Math.floor(Math.random() * 8);
  let rest = '';
  for (let i = 0; i < 8; i++) rest += Math.floor(Math.random() * 10);
  return `${first}${rest}`;
}

function defaultPrimeXState(): PrimeXProfileState {
  return {
    ownedHeroes: ['kael', 'vex'],
    equippedHeroId: 'kael',
    heroLevels: { kael: 1, vex: 1 },
    skillSlots: ['kael', 'vex', 'nyx'],
    ownedVaultIds: ['hg_default', 'vs_none', 'jk_default', 'pt_default', 'bt_default', 'bp_default', 'pc_default'],
    equippedVault: {
      headgear: 'hg_default',
      visor: 'vs_none',
      jacket: 'jk_default',
      pants: 'pt_default',
      boots: 'bt_default',
      backpack: 'bp_default',
      parachute: 'pc_default',
    },
    ownedPets: ['frost_wing'],
    equippedPetId: 'frost_wing',
    ownedWeaponSkins: ['m4_std', 'ak_std', 'mp5_std', 'awm_std', 'sg_std', 'kt_std'],
    equippedWeaponSkins: {
      prime_m4a1: 'm4_std',
      viper_ak: 'ak_std',
      nova_mp5: 'mp5_std',
      phantom_awm: 'awm_std',
      titan_m1887: 'sg_std',
      prime_katana: 'kt_std',
    },
    weaponEvoLevels: {
      prime_m4a1: 1,
      viper_ak: 1,
      nova_mp5: 1,
      phantom_awm: 1,
      titan_m1887: 1,
      prime_katana: 1,
    },
    equippedPrimaryWeaponId: 'prime_m4a1',
    equippedSecondaryWeaponId: 'nova_mp5',
    ownedLudoThemes: ['classic_neon'],
    equippedLudoTheme: 'classic_neon',
    ownedNitroSkins: ['prime_gt'],
    equippedNitroSkin: 'prime_gt',
    settings: {
      aimPrecision: 'Default',
      leftFireButton: 'Always',
      holdFireToScope: false,
      quickWeaponSwitch: true,
      quickReload: true,
      reloadOnCrosshair: true,
      freeLook: true,
      autoPickup: true,
      generalSensitivity: 72,
      redDotSensitivity: 64,
      scope2xSensitivity: 52,
      scope4xSensitivity: 40,
      graphicsPreset: autoDetectGraphicsPreset(),
      sfxEnabled: true,
    },
  };
}

function defaultFriends(): PrimeXFriendEntry[] {
  return [
    { uid: '741298301', name: 'Rohan_IND', level: 18, rank: 'Platinum', status: 'Online', heroId: 'rohan' },
    { uid: '882014659', name: 'NyxSniper', level: 24, rank: 'Diamond', status: 'In Match', heroId: 'nyx' },
    { uid: '630945112', name: 'AryanRush', level: 15, rank: 'Gold', status: 'Online', heroId: 'aryan' },
  ];
}

export function loadArcadeProfile(): ArcadeProfile {
  const today = getTodayIstDateString();
  const basePx = defaultPrimeXState();
  const fallback: ArcadeProfile = {
    playerId: randomPlayerId(),
    uid: randomUid9(),
    playerName: 'Prime Player',
    xp: 0,
    level: 1,
    coins: 350,
    gems: 45,
    likes: 12,
    honorScore: 100,
    roleTag: 'Rusher',
    winStreak: 0,
    bestStreak: 0,
    totalWins: 0,
    totalMatches: 0,
    totalKills: 0,
    dailyRewardClaimedDate: '',
    lastFreeSpinDate: '',
    eventTokens: 8,
    unlockedSkins: ['crimson'],
    activeSkin: 'crimson',
    missionDate: today,
    dailyMissions: createFreshDailyMissions(),
    localLeaderboard: [],
    matchHistory: [],
    friends: defaultFriends(),
    squad: [],
    primeX: basePx,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<ArcadeProfile>;
    const parsedPx = (parsed.primeX || {}) as Partial<PrimeXProfileState>;
    const mergedPx: PrimeXProfileState = {
      ...basePx,
      ...parsedPx,
      ownedHeroes: Array.isArray(parsedPx.ownedHeroes) && parsedPx.ownedHeroes.length ? parsedPx.ownedHeroes : basePx.ownedHeroes,
      heroLevels: { ...basePx.heroLevels, ...(parsedPx.heroLevels || {}) },
      ownedVaultIds: Array.isArray(parsedPx.ownedVaultIds) && parsedPx.ownedVaultIds.length ? parsedPx.ownedVaultIds : basePx.ownedVaultIds,
      equippedVault: { ...basePx.equippedVault, ...(parsedPx.equippedVault || {}) },
      ownedPets: Array.isArray(parsedPx.ownedPets) && parsedPx.ownedPets.length ? parsedPx.ownedPets : basePx.ownedPets,
      ownedWeaponSkins: Array.isArray(parsedPx.ownedWeaponSkins) && parsedPx.ownedWeaponSkins.length ? parsedPx.ownedWeaponSkins : basePx.ownedWeaponSkins,
      equippedWeaponSkins: { ...basePx.equippedWeaponSkins, ...(parsedPx.equippedWeaponSkins || {}) },
      weaponEvoLevels: { ...basePx.weaponEvoLevels, ...(parsedPx.weaponEvoLevels || {}) },
      ownedLudoThemes: Array.isArray(parsedPx.ownedLudoThemes) && parsedPx.ownedLudoThemes.length ? parsedPx.ownedLudoThemes : basePx.ownedLudoThemes,
      ownedNitroSkins: Array.isArray(parsedPx.ownedNitroSkins) && parsedPx.ownedNitroSkins.length ? parsedPx.ownedNitroSkins : basePx.ownedNitroSkins,
      settings: { ...basePx.settings, ...(parsedPx.settings || {}) },
    };
    const merged: ArcadeProfile = {
      ...fallback,
      ...parsed,
      uid: typeof parsed.uid === 'string' && parsed.uid.length >= 6 ? parsed.uid : fallback.uid,
      gems: typeof parsed.gems === 'number' && Number.isFinite(parsed.gems) ? parsed.gems : fallback.gems,
      likes: typeof parsed.likes === 'number' ? parsed.likes : fallback.likes,
      honorScore: typeof parsed.honorScore === 'number' ? Math.max(0, Math.min(100, parsed.honorScore)) : 100,
      roleTag: parsed.roleTag || 'Rusher',
      eventTokens: typeof parsed.eventTokens === 'number' ? parsed.eventTokens : fallback.eventTokens,
      unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0 ? parsed.unlockedSkins : ['crimson'],
      localLeaderboard: Array.isArray(parsed.localLeaderboard) ? parsed.localLeaderboard.slice(0, 30) : [],
      matchHistory: Array.isArray(parsed.matchHistory) ? parsed.matchHistory.slice(0, 20) : [],
      friends: Array.isArray(parsed.friends) && parsed.friends.length ? parsed.friends : defaultFriends(),
      squad: Array.isArray(parsed.squad) ? parsed.squad.slice(0, 3) : [],
      dailyMissions:
        parsed.missionDate === today && Array.isArray(parsed.dailyMissions) && parsed.dailyMissions.length >= 3
          ? parsed.dailyMissions
          : createFreshDailyMissions(),
      missionDate: today,
      primeX: mergedPx,
    };
    merged.level = getLevelFromXp(merged.xp).level;
    return merged;
  } catch {
    return fallback;
  }
}

export function saveArcadeProfile(profile: ArcadeProfile): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {}
}

export function triggerArcadeHaptic(ms = 20): void {
  try {
    const nativeHaptic = (window as unknown as { AsiaFlixNative?: { triggerHaptic?: (n: number) => void } }).AsiaFlixNative?.triggerHaptic;
    if (typeof nativeHaptic === 'function') {
      nativeHaptic(ms);
      return;
    }
  } catch {}
  try {
    navigator.vibrate?.(ms);
  } catch {}
}

export function enterArcadeLandscape(): void {
  try {
    (window as unknown as { AsiaFlixNative?: { enterLandscape?: () => void } }).AsiaFlixNative?.enterLandscape?.();
  } catch {}
  try {
    const el = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
    if (document.fullscreenElement == null && typeof el.requestFullscreen === 'function') {
      el.requestFullscreen().catch(() => {});
    }
  } catch {}
  try {
    const orient = screen.orientation as ScreenOrientation & { lock?: (m: string) => Promise<void> };
    orient?.lock?.('landscape')?.catch(() => {});
  } catch {}
}

export function exitArcadeLandscape(): void {
  try {
    (window as unknown as { AsiaFlixNative?: { exitLandscape?: () => void } }).AsiaFlixNative?.exitLandscape?.();
  } catch {}
  try {
    const orient = screen.orientation as ScreenOrientation & { unlock?: () => void };
    orient?.unlock?.();
  } catch {}
  try {
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      document.exitFullscreen().catch(() => {});
    }
  } catch {}
}

export function updateArcadePlayerName(name: string): ArcadeProfile {
  const clean = name.trim().slice(0, 18) || 'Prime Player';
  const prof = loadArcadeProfile();
  prof.playerName = clean;
  saveArcadeProfile(prof);
  return prof;
}

export function setArcadeRoleTag(role: PrimeXRoleTag): ArcadeProfile {
  const prof = loadArcadeProfile();
  prof.roleTag = role;
  saveArcadeProfile(prof);
  return prof;
}

export function claimDailyHubReward(): { profile: ArcadeProfile; ok: boolean; message: string } {
  const today = getTodayIstDateString();
  const prof = loadArcadeProfile();
  if (prof.dailyRewardClaimedDate === today) {
    return { profile: prof, ok: false, message: 'Already claimed today! Come back tomorrow.' };
  }
  prof.dailyRewardClaimedDate = today;
  prof.coins += 150;
  prof.gems += 15;
  prof.eventTokens += 3;
  prof.xp += 60;
  prof.level = getLevelFromXp(prof.xp).level;
  saveArcadeProfile(prof);
  triggerArcadeHaptic(30);
  return { profile: prof, ok: true, message: 'Daily Bonus: +150 Coins, +15 Prime Gems, +3 Event Tokens!' };
}

export function buyOrEquipArcadeSkin(skinId: string): { profile: ArcadeProfile; ok: boolean; message: string } {
  const prof = loadArcadeProfile();
  const skin = ARCADE_SKINS.find((s) => s.id === skinId);
  if (!skin) return { profile: prof, ok: false, message: 'Skin not found' };
  if (prof.unlockedSkins.includes(skinId)) {
    prof.activeSkin = skinId;
    saveArcadeProfile(prof);
    return { profile: prof, ok: true, message: `Equipped ${skin.name}` };
  }
  if (prof.coins < skin.cost) {
    return { profile: prof, ok: false, message: `Need ${skin.cost - prof.coins} more coins` };
  }
  prof.coins -= skin.cost;
  prof.unlockedSkins = [...prof.unlockedSkins, skinId];
  prof.activeSkin = skinId;
  saveArcadeProfile(prof);
  triggerArcadeHaptic(30);
  return { profile: prof, ok: true, message: `Unlocked & Equipped ${skin.name}!` };
}

export function buyOrEquipHero(heroId: string): { profile: ArcadeProfile; ok: boolean; message: string } {
  const prof = loadArcadeProfile();
  const hero = PRIMEX_HEROES.find((h) => h.id === heroId);
  if (!hero) return { profile: prof, ok: false, message: 'Hero not found' };
  if (prof.primeX.ownedHeroes.includes(heroId)) {
    prof.primeX.equippedHeroId = heroId;
    saveArcadeProfile(prof);
    return { profile: prof, ok: true, message: `Equipped ${hero.name}` };
  }
  if (hero.priceGems > 0 && prof.gems < hero.priceGems && (hero.priceCoins <= 0 || prof.coins < hero.priceCoins)) {
    return { profile: prof, ok: false, message: `Need ${hero.priceGems} Prime Gems` };
  }
  if (hero.priceCoins > 0 && prof.coins < hero.priceCoins) {
    if (hero.priceGems > 0 && prof.gems >= hero.priceGems) {
      prof.gems -= hero.priceGems;
    } else {
      return { profile: prof, ok: false, message: `Need ${hero.priceCoins} Coins` };
    }
  } else if (hero.priceCoins > 0) {
    prof.coins -= hero.priceCoins;
  } else if (hero.priceGems > 0) {
    prof.gems -= hero.priceGems;
  }
  prof.primeX.ownedHeroes = [...prof.primeX.ownedHeroes, heroId];
  prof.primeX.heroLevels[heroId] = 1;
  prof.primeX.equippedHeroId = heroId;
  saveArcadeProfile(prof);
  triggerArcadeHaptic(30);
  return { profile: prof, ok: true, message: `Recruited & Equipped ${hero.name}!` };
}

export function upgradeHero(heroId: string): { profile: ArcadeProfile; ok: boolean; message: string } {
  const prof = loadArcadeProfile();
  const curLv = prof.primeX.heroLevels[heroId] || 1;
  if (curLv >= 6) return { profile: prof, ok: false, message: 'Hero already MAX Lv.6' };
  const cost = curLv * 120;
  if (prof.coins < cost) return { profile: prof, ok: false, message: `Need ${cost} Coins to upgrade` };
  prof.coins -= cost;
  prof.primeX.heroLevels[heroId] = curLv + 1;
  saveArcadeProfile(prof);
  triggerArcadeHaptic(22);
  return { profile: prof, ok: true, message: `Hero upgraded to Lv.${curLv + 1}!` };
}

export function setHeroSkillSlot(slotIdx: 0 | 1 | 2, heroId: string): ArcadeProfile {
  const prof = loadArcadeProfile();
  const next: [string, string, string] = [...prof.primeX.skillSlots] as [string, string, string];
  next[slotIdx] = heroId;
  prof.primeX.skillSlots = next;
  saveArcadeProfile(prof);
  return prof;
}

export function buyOrEquipVaultItem(itemId: string): { profile: ArcadeProfile; ok: boolean; message: string } {
  const prof = loadArcadeProfile();
  const item = PRIMEX_VAULT_ITEMS.find((v) => v.id === itemId);
  if (!item) return { profile: prof, ok: false, message: 'Item not found' };

  const applyEquip = () => {
    if (item.slot === 'bundle' && item.bundleParts) {
      Object.entries(item.bundleParts).forEach(([slot, refId]) => {
        if (refId) {
          prof.primeX.equippedVault[slot as Exclude<PrimeXVaultSlot, 'bundle'>] = refId;
          if (!prof.primeX.ownedVaultIds.includes(refId)) {
            prof.primeX.ownedVaultIds.push(refId);
          }
        }
      });
    } else if (item.slot !== 'bundle') {
      prof.primeX.equippedVault[item.slot] = item.id;
    }
  };

  if (prof.primeX.ownedVaultIds.includes(itemId)) {
    applyEquip();
    saveArcadeProfile(prof);
    return { profile: prof, ok: true, message: `Equipped ${item.name}` };
  }
  if (item.priceGems > 0 && item.priceCoins === 0) {
    if (prof.gems < item.priceGems) return { profile: prof, ok: false, message: `Need ${item.priceGems} Prime Gems` };
    prof.gems -= item.priceGems;
  } else if (item.priceCoins > 0) {
    if (prof.coins < item.priceCoins) return { profile: prof, ok: false, message: `Need ${item.priceCoins} Coins` };
    prof.coins -= item.priceCoins;
  }
  prof.primeX.ownedVaultIds = [...prof.primeX.ownedVaultIds, itemId];
  applyEquip();
  saveArcadeProfile(prof);
  triggerArcadeHaptic(28);
  return { profile: prof, ok: true, message: `Unlocked & Equipped ${item.name}!` };
}

export function buyOrEquipPet(petId: string): { profile: ArcadeProfile; ok: boolean; message: string } {
  const prof = loadArcadeProfile();
  const pet = PRIMEX_PETS.find((p) => p.id === petId);
  if (!pet) return { profile: prof, ok: false, message: 'Pet not found' };
  if (prof.primeX.ownedPets.includes(petId)) {
    prof.primeX.equippedPetId = petId;
    saveArcadeProfile(prof);
    return { profile: prof, ok: true, message: `${pet.name} is now following you!` };
  }
  if (pet.priceGems > 0 && pet.priceCoins === 0) {
    if (prof.gems < pet.priceGems) return { profile: prof, ok: false, message: `Need ${pet.priceGems} Prime Gems` };
    prof.gems -= pet.priceGems;
  } else if (pet.priceCoins > 0) {
    if (prof.coins < pet.priceCoins) return { profile: prof, ok: false, message: `Need ${pet.priceCoins} Coins` };
    prof.coins -= pet.priceCoins;
  }
  prof.primeX.ownedPets = [...prof.primeX.ownedPets, petId];
  prof.primeX.equippedPetId = petId;
  saveArcadeProfile(prof);
  triggerArcadeHaptic(28);
  return { profile: prof, ok: true, message: `Unlocked ${pet.name}!` };
}

export function buyOrEquipWeaponSkin(weaponId: string, skinId: string): { profile: ArcadeProfile; ok: boolean; message: string } {
  const prof = loadArcadeProfile();
  const w = PRIMEX_WEAPONS.find((x) => x.id === weaponId);
  const skin = w?.skins.find((s) => s.id === skinId);
  if (!w || !skin) return { profile: prof, ok: false, message: 'Weapon skin not found' };
  if (prof.primeX.ownedWeaponSkins.includes(skinId)) {
    prof.primeX.equippedWeaponSkins[weaponId] = skinId;
    prof.primeX.equippedPrimaryWeaponId = weaponId;
    saveArcadeProfile(prof);
    return { profile: prof, ok: true, message: `Equipped ${w.name} — ${skin.name}` };
  }
  if (skin.priceGems > 0 && skin.priceCoins === 0) {
    if (prof.gems < skin.priceGems) return { profile: prof, ok: false, message: `Need ${skin.priceGems} Prime Gems` };
    prof.gems -= skin.priceGems;
  } else if (skin.priceCoins > 0) {
    if (prof.coins < skin.priceCoins) return { profile: prof, ok: false, message: `Need ${skin.priceCoins} Coins` };
    prof.coins -= skin.priceCoins;
  }
  prof.primeX.ownedWeaponSkins = [...prof.primeX.ownedWeaponSkins, skinId];
  prof.primeX.equippedWeaponSkins[weaponId] = skinId;
  prof.primeX.equippedPrimaryWeaponId = weaponId;
  saveArcadeProfile(prof);
  triggerArcadeHaptic(30);
  return { profile: prof, ok: true, message: `Unlocked ${w.name} — ${skin.name}!` };
}

export function upgradeWeaponEvo(weaponId: string): { profile: ArcadeProfile; ok: boolean; message: string } {
  const prof = loadArcadeProfile();
  const cur = prof.primeX.weaponEvoLevels[weaponId] || 1;
  if (cur >= 3) return { profile: prof, ok: false, message: 'Weapon Evo already MAX Lv.3' };
  const tokenCost = cur === 1 ? 6 : 12;
  if (prof.eventTokens < tokenCost) {
    return { profile: prof, ok: false, message: `Need ${tokenCost} Event Tokens (earn via Royale Spin)` };
  }
  prof.eventTokens -= tokenCost;
  prof.primeX.weaponEvoLevels[weaponId] = cur + 1;
  saveArcadeProfile(prof);
  triggerArcadeHaptic(32);
  return { profile: prof, ok: true, message: `Upgraded to Evo Lv.${cur + 1}!` };
}

export function spinPrimeRoyale(useFree: boolean): {
  profile: ArcadeProfile;
  ok: boolean;
  prize?: PrimeXRoyalePrize;
  prizeIndex?: number;
  message: string;
} {
  const prof = loadArcadeProfile();
  const today = getTodayIstDateString();
  if (useFree) {
    if (prof.lastFreeSpinDate === today) {
      return { profile: prof, ok: false, message: 'Free spin already used today!' };
    }
    prof.lastFreeSpinDate = today;
  } else {
    if (prof.coins < 80) return { profile: prof, ok: false, message: 'Need 80 Coins to spin' };
    prof.coins -= 80;
  }

  const idx = Math.floor(Math.random() * PRIMEX_ROYALE_PRIZES.length);
  const prize = PRIMEX_ROYALE_PRIZES[idx];
  if (prize.kind === 'coins') prof.coins += prize.amount || 60;
  else if (prize.kind === 'gems') prof.gems += prize.amount || 10;
  else if (prize.kind === 'tokens') prof.eventTokens += prize.amount || 5;
  else if (prize.kind === 'vault' && prize.refId) {
    if (!prof.primeX.ownedVaultIds.includes(prize.refId)) {
      prof.primeX.ownedVaultIds.push(prize.refId);
    } else {
      prof.gems += 20;
    }
  }
  saveArcadeProfile(prof);
  triggerArcadeHaptic(35);
  return { profile: prof, ok: true, prize, prizeIndex: idx, message: `Won ${prize.label}!` };
}

export function exchangeEventTokenItem(cost: number, kind: 'gems' | 'coins' | 'hero_kael_boost'): {
  profile: ArcadeProfile;
  ok: boolean;
  message: string;
} {
  const prof = loadArcadeProfile();
  if (prof.eventTokens < cost) return { profile: prof, ok: false, message: `Need ${cost} Event Tokens` };
  prof.eventTokens -= cost;
  if (kind === 'gems') {
    prof.gems += 25;
    saveArcadeProfile(prof);
    return { profile: prof, ok: true, message: 'Exchanged for +25 Prime Gems!' };
  }
  if (kind === 'coins') {
    prof.coins += 220;
    saveArcadeProfile(prof);
    return { profile: prof, ok: true, message: 'Exchanged for +220 Coins!' };
  }
  const cur = prof.primeX.heroLevels[prof.primeX.equippedHeroId] || 1;
  prof.primeX.heroLevels[prof.primeX.equippedHeroId] = Math.min(6, cur + 1);
  saveArcadeProfile(prof);
  return { profile: prof, ok: true, message: `Boosted equipped hero to Lv.${Math.min(6, cur + 1)}!` };
}

export function buyOrEquipLudoTheme(themeId: string): { profile: ArcadeProfile; ok: boolean; message: string } {
  const prof = loadArcadeProfile();
  const theme = LUDO_BOARD_THEMES.find((t) => t.id === themeId);
  if (!theme) return { profile: prof, ok: false, message: 'Theme not found' };
  if (prof.primeX.ownedLudoThemes.includes(themeId)) {
    prof.primeX.equippedLudoTheme = themeId;
    saveArcadeProfile(prof);
    return { profile: prof, ok: true, message: `Equipped ${theme.name} board` };
  }
  if (prof.coins < theme.priceCoins) return { profile: prof, ok: false, message: `Need ${theme.priceCoins} Coins` };
  prof.coins -= theme.priceCoins;
  prof.primeX.ownedLudoThemes.push(themeId);
  prof.primeX.equippedLudoTheme = themeId;
  saveArcadeProfile(prof);
  return { profile: prof, ok: true, message: `Unlocked ${theme.name} board!` };
}

export function buyOrEquipNitroSkin(skinId: string): { profile: ArcadeProfile; ok: boolean; message: string } {
  const prof = loadArcadeProfile();
  const skin = NITRO_CAR_SKINS.find((s) => s.id === skinId);
  if (!skin) return { profile: prof, ok: false, message: 'Supercar skin not found' };
  if (prof.primeX.ownedNitroSkins.includes(skinId)) {
    prof.primeX.equippedNitroSkin = skinId;
    saveArcadeProfile(prof);
    return { profile: prof, ok: true, message: `Equipped ${skin.name}` };
  }
  if (prof.coins < skin.priceCoins) return { profile: prof, ok: false, message: `Need ${skin.priceCoins} Coins` };
  prof.coins -= skin.priceCoins;
  prof.primeX.ownedNitroSkins.push(skinId);
  prof.primeX.equippedNitroSkin = skinId;
  saveArcadeProfile(prof);
  return { profile: prof, ok: true, message: `Unlocked ${skin.name}!` };
}

export function savePrimeXSettings(settings: PrimeXControlSettings): ArcadeProfile {
  const prof = loadArcadeProfile();
  prof.primeX.settings = { ...settings };
  saveArcadeProfile(prof);
  return prof;
}

export function addFriendByUid(rawUid: string): { profile: ArcadeProfile; ok: boolean; message: string } {
  const uid = rawUid.replace(/\D/g, '').slice(0, 9);
  const prof = loadArcadeProfile();
  if (uid.length < 6) return { profile: prof, ok: false, message: 'Enter a valid 6-9 digit UID' };
  if (uid === prof.uid) return { profile: prof, ok: false, message: 'That is your own UID' };
  if (prof.friends.some((f) => f.uid === uid)) return { profile: prof, ok: false, message: 'Already in friends list' };
  const sampleNames = ['Viper_Prime', 'KaitoOP', 'ZaraClutch', 'ShadowIND', 'NeoRider'];
  const name = sampleNames[Number(uid.slice(-1)) % sampleNames.length];
  prof.friends = [
    {
      uid,
      name,
      level: 8 + (Number(uid.slice(-2)) % 22),
      rank: Number(uid.slice(-1)) % 2 === 0 ? 'Diamond' : 'Platinum',
      status: 'Online',
      heroId: PRIMEX_HEROES[Number(uid.slice(-1)) % PRIMEX_HEROES.length].id,
    },
    ...prof.friends,
  ];
  saveArcadeProfile(prof);
  return { profile: prof, ok: true, message: `Added ${name} (${uid}) to Squad Friends!` };
}

export function toggleSquadMember(uid: string): ArcadeProfile {
  const prof = loadArcadeProfile();
  if (prof.squad.includes(uid)) {
    prof.squad = prof.squad.filter((u) => u !== uid);
  } else if (prof.squad.length < 3) {
    prof.squad = [...prof.squad, uid];
  }
  saveArcadeProfile(prof);
  return prof;
}

export function claimArcadeMission(missionId: string): ArcadeProfile {
  const prof = loadArcadeProfile();
  prof.dailyMissions = prof.dailyMissions.map((m) => {
    if (m.id === missionId && !m.claimed && m.progress >= m.target) {
      prof.xp += m.rewardXp;
      prof.coins += m.rewardCoins;
      prof.gems += m.rewardGems || 5;
      return { ...m, claimed: true };
    }
    return m;
  });
  prof.level = getLevelFromXp(prof.xp).level;
  saveArcadeProfile(prof);
  triggerArcadeHaptic(25);
  return prof;
}

export async function recordPrimeXMatch(rec: {
  mode: PrimeXModeId;
  mapId: PrimeXMapId;
  rank: number;
  total: number;
  kills: number;
  damage: number;
  survivalSec: number;
  won: boolean;
}): Promise<{ profile: ArcadeProfile; leveledUp: boolean; coinsEarned: number; gemsEarned: number; xpEarned: number }> {
  const xpEarned = Math.round((rec.won ? 140 : 55) + rec.kills * 22 + rec.survivalSec * 0.4);
  const coinsEarned = Math.round((rec.won ? 110 : 35) + rec.kills * 18);
  const gemsEarned = rec.won ? 12 : rec.rank <= 3 ? 6 : 2;

  const res = await recordArcadeMatch({
    game: rec.mode === 'clash' ? 'AsiaFlix PrimeX Clash' : rec.mode === 'training' ? 'AsiaFlix PrimeX Training' : 'AsiaFlix PrimeX BR',
    score: rec.kills * 250 + Math.round(rec.damage) + (rec.won ? 1000 : 0),
    won: rec.won,
    xpEarned,
    coinsEarned,
    gemsEarned,
    killsDelta: rec.kills,
  });
  const prof = loadArcadeProfile();
  prof.matchHistory = [
    {
      id: `${Date.now()}`,
      mode: rec.mode,
      mapId: rec.mapId,
      rank: rec.rank,
      total: rec.total,
      kills: rec.kills,
      damage: Math.round(rec.damage),
      survivalSec: Math.round(rec.survivalSec),
      won: rec.won,
      ts: Date.now(),
    },
    ...prof.matchHistory,
  ].slice(0, 15);
  saveArcadeProfile(prof);
  return { profile: prof, leveledUp: res.leveledUp, coinsEarned, gemsEarned, xpEarned };
}

export async function recordArcadeMatch(opts: {
  game: string;
  score: number;
  won: boolean;
  xpEarned?: number;
  coinsEarned?: number;
  gemsEarned?: number;
  killsDelta?: number;
  quizGoodRun?: boolean;
}): Promise<{ profile: ArcadeProfile; leveledUp: boolean }> {
  const prof = loadArcadeProfile();
  const prevLevel = prof.level;
  const xpGain = Math.max(10, opts.xpEarned ?? (opts.won ? 90 : 35));
  const coinsGain = Math.max(5, opts.coinsEarned ?? (opts.won ? 55 : 20));
  const gemsGain = Math.max(0, opts.gemsEarned ?? (opts.won ? 5 : 1));

  prof.xp += xpGain;
  prof.coins += coinsGain;
  prof.gems += gemsGain;
  prof.totalMatches += 1;
  prof.totalKills += opts.killsDelta || 0;
  if (opts.won) {
    prof.totalWins += 1;
    prof.winStreak += 1;
    prof.bestStreak = Math.max(prof.bestStreak, prof.winStreak);
  } else {
    prof.winStreak = 0;
  }
  prof.level = getLevelFromXp(prof.xp).level;

  prof.dailyMissions = prof.dailyMissions.map((m) => {
    if (m.claimed) return m;
    if (m.id === 'play_2') return { ...m, progress: Math.min(m.target, m.progress + 1) };
    if (m.id === 'win_1' && opts.won) return { ...m, progress: Math.min(m.target, m.progress + 1) };
    if (m.id === 'ko_3' && (opts.killsDelta || 0) > 0) {
      return { ...m, progress: Math.min(m.target, m.progress + (opts.killsDelta || 0)) };
    }
    if (m.id === 'quiz_3' && opts.quizGoodRun) return { ...m, progress: Math.min(m.target, m.progress + 1) };
    return m;
  });

  const entry: ArcadeLeaderboardEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: prof.playerName,
    game: opts.game,
    score: Math.round(opts.score),
    rank: getRankTier(prof.level, prof.totalWins),
    level: prof.level,
    ts: Date.now(),
  };
  prof.localLeaderboard = [entry, ...prof.localLeaderboard]
    .sort((a, b) => b.score - a.score)
    .slice(0, 25);

  saveArcadeProfile(prof);
  if (opts.won) triggerArcadeHaptic(35);

  try {
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      await supabase.from('arcade_scores').insert({
        player_id: prof.playerId,
        player_name: prof.playerName,
        game: opts.game,
        score: Math.round(opts.score),
        level: prof.level,
        rank_tier: entry.rank,
      });
    }
  } catch {}

  return { profile: prof, leveledUp: prof.level > prevLevel };
}

export async function fetchCloudArcadeLeaderboard(): Promise<ArcadeLeaderboardEntry[]> {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];
    const { data, error } = await supabase
      .from('arcade_scores')
      .select('id, player_name, game, score, level, rank_tier, created_at')
      .order('score', { ascending: false })
      .limit(20);
    if (error || !Array.isArray(data)) return [];
    return data.map((row: Record<string, unknown>, idx: number) => ({
      id: String(row.id ?? `cloud-${idx}`),
      name: String(row.player_name ?? 'Player'),
      game: String(row.game ?? 'Arena'),
      score: Number(row.score ?? 0),
      level: Number(row.level ?? 1),
      rank: String(row.rank_tier ?? 'Rookie') as ArcadeRankTier,
      ts: row.created_at ? new Date(String(row.created_at)).getTime() : Date.now(),
    }));
  } catch {
    return [];
  }
}

export function createArcadeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export interface ArcadeBroadcastEvent {
  eventId: string;
  senderId: string;
  senderName: string;
  game: 'ludo' | 'duel' | 'sprint' | 'primex';
  type: string;
  payload: Record<string, unknown>;
  ts: number;
}

export function joinArcadeRealtimeRoom(
  roomCode: string,
  player: ArcadePresencePlayer,
  handlers: {
    onPresence: (players: ArcadePresencePlayer[]) => void;
    onEvent: (evt: ArcadeBroadcastEvent) => void;
    onStatus: (status: 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED' | string) => void;
  }
): RealtimeChannel {
  const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'ARENA1';
  const channel = supabase.channel(`arcade-room-${cleanCode}`, {
    config: {
      presence: { key: player.id },
      broadcast: { self: false },
    },
  });

  channel
    .on('presence', { event: 'sync' }, () => {
      try {
        const state = channel.presenceState<ArcadePresencePlayer>();
        const list: ArcadePresencePlayer[] = [];
        Object.values(state).forEach((entries) => {
          if (Array.isArray(entries) && entries[0]) {
            list.push(entries[0]);
          }
        });
        list.sort((a, b) => a.joinedAt - b.joinedAt);
        handlers.onPresence(list);
      } catch {}
    })
    .on('broadcast', { event: 'arcade_evt' }, (msg) => {
      try {
        const data = msg?.payload as ArcadeBroadcastEvent | undefined;
        if (data && data.eventId && data.senderId !== player.id) {
          handlers.onEvent(data);
        }
      } catch {}
    })
    .subscribe(async (status) => {
      handlers.onStatus(status);
      if (status === 'SUBSCRIBED') {
        try {
          await channel.track(player);
        } catch {}
      }
    });

  return channel;
}
