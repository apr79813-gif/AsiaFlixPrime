export type PrimeXHeroRole = 'Rusher' | 'Sniper' | 'Support' | 'IGL' | 'Assault';
export type PrimeXSkillType = 'ACTIVE' | 'PASSIVE';

export interface PrimeXHeroDef {
  id: string;
  name: string;
  title: string;
  role: PrimeXHeroRole;
  skillName: string;
  skillType: PrimeXSkillType;
  skillDesc: string;
  cooldownSec: number;
  maxHpBonus: number;
  speedMul: number;
  damageMul: number;
  accentHex: string;
  secondaryHex: string;
  skinTone: string;
  hairColor: string;
  outfitStyle: 'trench' | 'jacket' | 'vest' | 'samurai' | 'arctic' | 'hoodie';
  helmetStyle: 'hair' | 'mask' | 'hood' | 'tactical' | 'visor' | 'samurai';
  priceCoins: number;
  priceGems: number;
}

export type PrimeXVaultSlot =
  | 'headgear'
  | 'visor'
  | 'jacket'
  | 'pants'
  | 'boots'
  | 'backpack'
  | 'parachute'
  | 'bundle';

export interface PrimeXVaultItem {
  id: string;
  name: string;
  slot: PrimeXVaultSlot;
  rarity: 'Rare' | 'Epic' | 'Legendary' | 'Mythic';
  primaryHex: string;
  accentHex: string;
  priceCoins: number;
  priceGems: number;
  desc: string;
  bundleParts?: Partial<Record<Exclude<PrimeXVaultSlot, 'bundle'>, string>>;
}

export interface PrimeXPetDef {
  id: string;
  name: string;
  kind: 'dragon' | 'wolf' | 'falcon' | 'kitsune' | 'panda';
  perkName: string;
  perkDesc: string;
  primaryHex: string;
  accentHex: string;
  eyeHex: string;
  priceCoins: number;
  priceGems: number;
}

export type PrimeXWeaponClass = 'AR' | 'SMG' | 'SR' | 'SG' | 'MELEE';

export interface PrimeXWeaponDef {
  id: string;
  name: string;
  class: PrimeXWeaponClass;
  damage: number;
  fireRateMs: number;
  magSize: number;
  reloadMs: number;
  range: number;
  spread: number;
  priceClash: number;
  baseHex: string;
  accentHex: string;
  skins: Array<{
    id: string;
    name: string;
    rarity: 'Rare' | 'Epic' | 'Legendary' | 'Evo';
    primaryHex: string;
    trimHex: string;
    glowHex: string;
    priceCoins: number;
    priceGems: number;
    evoPerks: [string, string, string];
  }>;
}

export type PrimeXMapId =
  | 'prime_bermuda'
  | 'prime_purgatory'
  | 'prime_kalahari'
  | 'prime_alpine'
  | 'prime_nextera'
  | 'prime_solara'
  // Legacy aliases kept for external caller compatibility
  | 'prime_island'
  | 'neo_city'
  | 'canyon_outpost';

export type PrimeXBiome = 'tropical' | 'valley' | 'desert' | 'snow' | 'scifi' | 'coastal';
export type PrimeXModeId = 'br' | 'clash' | 'lone_wolf' | 'training';
export type PrimeXTeamSize = 'solo' | 'duo' | 'squad';

export interface PrimeXMapPoi {
  id: string;
  name: string;
  x: number;
  z: number;
  tier: 'hot' | 'safe' | 'landmark';
}

export interface PrimeXMapDef {
  id: PrimeXMapId;
  name: string;
  tagline: string;
  subtitle: string;
  biome: PrimeXBiome;
  skyTopHex: string;
  skyBottomHex: string;
  fogHex: string;
  groundHex: string;
  accentHex: string;
  sunHex: string;
  size: number;
  buildingCount: number;
  pois: PrimeXMapPoi[];
  hasRiver?: boolean;
  hasZiplines?: boolean;
  hasRail?: boolean;
  hasPortals?: boolean;
  hasLowG?: boolean;
  hasSlideTrack?: boolean;
  hasHarbor?: boolean;
  hasTents?: boolean;
}

export interface PrimeXVendingItem {
  id: string;
  name: string;
  cost: number;
  desc: string;
  kind: 'weapon' | 'gloo' | 'vest3' | 'helmet3' | 'medkit' | 'inhaler' | 'revive' | 'ammo';
  weaponId?: string;
  amount: number;
  accent: string;
}

export interface PrimeXLoneWolfPreset {
  id: string;
  name: string;
  primaryId: string;
  secondaryId: string;
  desc: string;
}

export interface PrimeXRoyalePrize {
  id: string;
  label: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Mythic';
  kind: 'coins' | 'gems' | 'tokens' | 'vault' | 'weapon_skin';
  amount?: number;
  refId?: string;
  color: string;
}

export interface LudoBoardThemeDef {
  id: string;
  name: string;
  bgHex: string;
  gridHex: string;
  accentHex: string;
  priceCoins: number;
}

export interface NitroCarSkinDef {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  glow: string;
  priceCoins: number;
}

export const PRIMEX_HEROES: PrimeXHeroDef[] = [
  {
    id: 'kael',
    name: 'Kael',
    title: 'Phantom Tactician',
    role: 'Rusher',
    skillName: 'Aegis Surge',
    skillType: 'ACTIVE',
    skillDesc: 'Restores +45 Shield & boosts sprint speed by 25% for 6s.',
    cooldownSec: 22,
    maxHpBonus: 10,
    speedMul: 1.06,
    damageMul: 1.02,
    accentHex: '#ef4444',
    secondaryHex: '#1f2937',
    skinTone: '#e5b89b',
    hairColor: '#111827',
    outfitStyle: 'trench',
    helmetStyle: 'mask',
    priceCoins: 0,
    priceGems: 0,
  },
  {
    id: 'vex',
    name: 'Vex',
    title: 'Chrono Operative',
    role: 'Support',
    skillName: 'Time Dome',
    skillType: 'ACTIVE',
    skillDesc: 'Deploys tactical shield energy & heals +35 HP over 4s.',
    cooldownSec: 26,
    maxHpBonus: 15,
    speedMul: 1.02,
    damageMul: 1.0,
    accentHex: '#06b6d4',
    secondaryHex: '#0f172a',
    skinTone: '#d8a484',
    hairColor: '#0ea5e9',
    outfitStyle: 'jacket',
    helmetStyle: 'visor',
    priceCoins: 0,
    priceGems: 0,
  },
  {
    id: 'nyx',
    name: 'Nyx',
    title: 'Zero Trace Sniper',
    role: 'Sniper',
    skillName: 'Ghost Optics',
    skillType: 'PASSIVE',
    skillDesc: '+16% scoped damage & silent footstep dampening.',
    cooldownSec: 0,
    maxHpBonus: 0,
    speedMul: 1.04,
    damageMul: 1.12,
    accentHex: '#a855f7',
    secondaryHex: '#18181b',
    skinTone: '#ecd0bc',
    hairColor: '#3b0764',
    outfitStyle: 'hoodie',
    helmetStyle: 'hood',
    priceCoins: 180,
    priceGems: 0,
  },
  {
    id: 'rohan',
    name: 'Rohan',
    title: 'Mumbai Vanguard',
    role: 'Assault',
    skillName: 'Iron Resolve',
    skillType: 'ACTIVE',
    skillDesc: 'Creates a hardened kinetic shell reducing incoming damage by 35% for 5s.',
    cooldownSec: 24,
    maxHpBonus: 20,
    speedMul: 1.0,
    damageMul: 1.05,
    accentHex: '#f59e0b',
    secondaryHex: '#27272a',
    skinTone: '#c68d66',
    hairColor: '#09090b',
    outfitStyle: 'vest',
    helmetStyle: 'tactical',
    priceCoins: 240,
    priceGems: 0,
  },
  {
    id: 'aryan',
    name: 'Aryan',
    title: 'Storm Striker',
    role: 'Rusher',
    skillName: 'Nitro Dash',
    skillType: 'ACTIVE',
    skillDesc: 'Burst sprint overdrive + instant weapon reload reset.',
    cooldownSec: 18,
    maxHpBonus: 5,
    speedMul: 1.1,
    damageMul: 1.03,
    accentHex: '#22d3ee',
    secondaryHex: '#1e1b4b',
    skinTone: '#d39f79',
    hairColor: '#1e293b',
    outfitStyle: 'jacket',
    helmetStyle: 'hair',
    priceCoins: 300,
    priceGems: 0,
  },
  {
    id: 'zara',
    name: 'Zara',
    title: 'Crimson Blade',
    role: 'Rusher',
    skillName: 'Focus Pulse',
    skillType: 'PASSIVE',
    skillDesc: 'Eliminations instantly restore +30 HP & +20 Shield.',
    cooldownSec: 0,
    maxHpBonus: 10,
    speedMul: 1.07,
    damageMul: 1.06,
    accentHex: '#f43f5e',
    secondaryHex: '#1f1116',
    skinTone: '#d9a888',
    hairColor: '#881337',
    outfitStyle: 'samurai',
    helmetStyle: 'samurai',
    priceCoins: 360,
    priceGems: 25,
  },
  {
    id: 'sora',
    name: 'Sora',
    title: 'Arctic Medic',
    role: 'Support',
    skillName: 'Nano Field',
    skillType: 'ACTIVE',
    skillDesc: 'Instantly restores +55 HP to self and boosts medkit speed by 30%.',
    cooldownSec: 25,
    maxHpBonus: 15,
    speedMul: 1.03,
    damageMul: 0.98,
    accentHex: '#10b981',
    secondaryHex: '#ecfeff',
    skinTone: '#f2d8c6',
    hairColor: '#e2e8f0',
    outfitStyle: 'arctic',
    helmetStyle: 'visor',
    priceCoins: 420,
    priceGems: 35,
  },
  {
    id: 'kabir',
    name: 'Kabir',
    title: 'Prime Commander',
    role: 'IGL',
    skillName: 'Recon Ping',
    skillType: 'ACTIVE',
    skillDesc: 'Reveals nearby opponent markers on minimap for 8s.',
    cooldownSec: 20,
    maxHpBonus: 12,
    speedMul: 1.02,
    damageMul: 1.04,
    accentHex: '#eab308',
    secondaryHex: '#1c1917',
    skinTone: '#be8560',
    hairColor: '#18181b',
    outfitStyle: 'trench',
    helmetStyle: 'tactical',
    priceCoins: 450,
    priceGems: 40,
  },
  {
    id: 'elena',
    name: 'Elena',
    title: 'Valkyrie Recon',
    role: 'Sniper',
    skillName: 'Eagle Lock',
    skillType: 'PASSIVE',
    skillDesc: 'Reduces recoil spread by 24% while scoped or crouching.',
    cooldownSec: 0,
    maxHpBonus: 5,
    speedMul: 1.04,
    damageMul: 1.08,
    accentHex: '#38bdf8',
    secondaryHex: '#0f172a',
    skinTone: '#f0d0b8',
    hairColor: '#f59e0b',
    outfitStyle: 'vest',
    helmetStyle: 'hair',
    priceCoins: 500,
    priceGems: 45,
  },
  {
    id: 'dante',
    name: 'Dante',
    title: 'Cyber Overlord',
    role: 'Assault',
    skillName: 'Overclock Core',
    skillType: 'ACTIVE',
    skillDesc: '+20% fire rate & glowing plasma rounds for 5 seconds.',
    cooldownSec: 24,
    maxHpBonus: 20,
    speedMul: 1.05,
    damageMul: 1.1,
    accentHex: '#fb923c',
    secondaryHex: '#09090b',
    skinTone: '#dfad8c',
    hairColor: '#f8fafc',
    outfitStyle: 'samurai',
    helmetStyle: 'mask',
    priceCoins: 0,
    priceGems: 70,
  },
];

export const PRIMEX_VAULT_ITEMS: PrimeXVaultItem[] = [
  { id: 'hg_default', name: 'Operator Hair', slot: 'headgear', rarity: 'Rare', primaryHex: '#18181b', accentHex: '#ef4444', priceCoins: 0, priceGems: 0, desc: 'Standard tactical cut.' },
  { id: 'hg_phantom', name: 'Phantom Mask', slot: 'headgear', rarity: 'Epic', primaryHex: '#111827', accentHex: '#06b6d4', priceCoins: 120, priceGems: 0, desc: 'Carbon respirator with neon vents.' },
  { id: 'hg_samurai', name: 'Crimson Kabuto', slot: 'headgear', rarity: 'Legendary', primaryHex: '#7f1d1d', accentHex: '#facc15', priceCoins: 280, priceGems: 0, desc: 'Reinforced samurai tactical helm.' },
  { id: 'hg_arctic', name: 'Arctic Ghost Hood', slot: 'headgear', rarity: 'Epic', primaryHex: '#e2e8f0', accentHex: '#38bdf8', priceCoins: 200, priceGems: 0, desc: 'Zero-visibility snow camo cowl.' },

  { id: 'vs_none', name: 'Clear Optics', slot: 'visor', rarity: 'Rare', primaryHex: '#0f172a', accentHex: '#38bdf8', priceCoins: 0, priceGems: 0, desc: 'Clean unobstructed field of view.' },
  { id: 'vs_neon', name: 'CyberHUD Visor', slot: 'visor', rarity: 'Epic', primaryHex: '#06b6d4', accentHex: '#a855f7', priceCoins: 110, priceGems: 0, desc: 'Holographic targeting lens.' },
  { id: 'vs_crimson', name: 'Overlord Shades', slot: 'visor', rarity: 'Legendary', primaryHex: '#ef4444', accentHex: '#fbbf24', priceCoins: 220, priceGems: 0, desc: 'Crimson thermal polarized shades.' },

  { id: 'jk_default', name: 'Prime Field Coat', slot: 'jacket', rarity: 'Rare', primaryHex: '#1e293b', accentHex: '#ef4444', priceCoins: 0, priceGems: 0, desc: 'Ballistic nylon armored jacket.' },
  { id: 'jk_cyber', name: 'Cyber Overlord Trench', slot: 'jacket', rarity: 'Mythic', primaryHex: '#09090b', accentHex: '#06b6d4', priceCoins: 0, priceGems: 55, desc: 'Long emissive techwear trench coat.' },
  { id: 'jk_samurai', name: 'Crimson Armor Plate', slot: 'jacket', rarity: 'Legendary', primaryHex: '#991b1b', accentHex: '#f59e0b', priceCoins: 320, priceGems: 0, desc: 'Layered composite samurai vest.' },
  { id: 'jk_arctic', name: 'Arctic Stealth Parka', slot: 'jacket', rarity: 'Epic', primaryHex: '#cbd5e1', accentHex: '#0ea5e9', priceCoins: 210, priceGems: 0, desc: 'Insulated high-contrast field coat.' },

  { id: 'pt_default', name: 'Tactical Cargos', slot: 'pants', rarity: 'Rare', primaryHex: '#1f2937', accentHex: '#475569', priceCoins: 0, priceGems: 0, desc: 'Reinforced knee-pad trousers.' },
  { id: 'pt_shadow', name: 'Shadow Greaves', slot: 'pants', rarity: 'Epic', primaryHex: '#09090b', accentHex: '#a855f7', priceCoins: 130, priceGems: 0, desc: 'Stealth polymer leg plates.' },
  { id: 'pt_gold', name: 'Royal Gold Pants', slot: 'pants', rarity: 'Legendary', primaryHex: '#292524', accentHex: '#f59e0b', priceCoins: 240, priceGems: 0, desc: 'Trimmed championship combat pants.' },

  { id: 'bt_default', name: 'Combat Boots', slot: 'boots', rarity: 'Rare', primaryHex: '#111827', accentHex: '#334155', priceCoins: 0, priceGems: 0, desc: 'All-terrain shock-absorbing boots.' },
  { id: 'bt_neon', name: 'Volt Striders', slot: 'boots', rarity: 'Epic', primaryHex: '#0f172a', accentHex: '#22d3ee', priceCoins: 100, priceGems: 0, desc: 'Lightweight glowing tactical soles.' },

  { id: 'bp_default', name: 'Compact Rig Pack', slot: 'backpack', rarity: 'Rare', primaryHex: '#334155', accentHex: '#ef4444', priceCoins: 0, priceGems: 0, desc: 'Standard ammo & medkit carrier.' },
  { id: 'bp_wings', name: 'Cyber Thruster Pack', slot: 'backpack', rarity: 'Mythic', primaryHex: '#0f172a', accentHex: '#38bdf8', priceCoins: 300, priceGems: 20, desc: 'Dual glowing kinetic thruster fins.' },
  { id: 'bp_katana', name: 'Samurai Twin Rack', slot: 'backpack', rarity: 'Legendary', primaryHex: '#450a0a', accentHex: '#facc15', priceCoins: 250, priceGems: 0, desc: 'Decorative crossed energy blades.' },

  { id: 'pc_default', name: 'Prime Wing Chute', slot: 'parachute', rarity: 'Rare', primaryHex: '#ef4444', accentHex: '#111827', priceCoins: 0, priceGems: 0, desc: 'Classic AsiaFlix sky-drop canopy.' },
  { id: 'pc_galaxy', name: 'Neon Galaxy Wing', slot: 'parachute', rarity: 'Epic', primaryHex: '#7c3aed', accentHex: '#06b6d4', priceCoins: 160, priceGems: 0, desc: 'Luminous plasma drop glider.' },

  {
    id: 'bd_overlord',
    name: 'Cyber Overlord Bundle',
    slot: 'bundle',
    rarity: 'Mythic',
    primaryHex: '#09090b',
    accentHex: '#06b6d4',
    priceCoins: 0,
    priceGems: 85,
    desc: 'Full CyberHUD + Trench + Shadow Greaves + Thruster Pack.',
    bundleParts: { headgear: 'hg_phantom', visor: 'vs_neon', jacket: 'jk_cyber', pants: 'pt_shadow', boots: 'bt_neon', backpack: 'bp_wings' },
  },
  {
    id: 'bd_shadow',
    name: 'Shadow Operative Bundle',
    slot: 'bundle',
    rarity: 'Legendary',
    primaryHex: '#18181b',
    accentHex: '#a855f7',
    priceCoins: 420,
    priceGems: 0,
    desc: 'Complete covert dark-ops tactical set.',
    bundleParts: { headgear: 'hg_phantom', visor: 'vs_none', jacket: 'jk_default', pants: 'pt_shadow', boots: 'bt_default', backpack: 'bp_default' },
  },
  {
    id: 'bd_samurai',
    name: 'Crimson Samurai Bundle',
    slot: 'bundle',
    rarity: 'Mythic',
    primaryHex: '#7f1d1d',
    accentHex: '#facc15',
    priceCoins: 560,
    priceGems: 0,
    desc: 'Full armored kabuto, crimson plate & twin blade pack.',
    bundleParts: { headgear: 'hg_samurai', visor: 'vs_crimson', jacket: 'jk_samurai', pants: 'pt_gold', boots: 'bt_default', backpack: 'bp_katana' },
  },
  {
    id: 'bd_arctic',
    name: 'Arctic Ghost Bundle',
    slot: 'bundle',
    rarity: 'Epic',
    primaryHex: '#e2e8f0',
    accentHex: '#38bdf8',
    priceCoins: 360,
    priceGems: 0,
    desc: 'Snow-spec stealth hood, parka & frost optics.',
    bundleParts: { headgear: 'hg_arctic', visor: 'vs_neon', jacket: 'jk_arctic', pants: 'pt_default', boots: 'bt_neon', backpack: 'bp_default' },
  },
];

export const PRIMEX_PETS: PrimeXPetDef[] = [
  { id: 'frost_wing', name: 'Frost Wing', kind: 'dragon', perkName: 'Ice Shield', perkDesc: '+12 bonus starting Shield every match.', primaryHex: '#e0f2fe', accentHex: '#06b6d4', eyeHex: '#38bdf8', priceCoins: 0, priceGems: 0 },
  { id: 'shadow_fang', name: 'Shadow Fang', kind: 'wolf', perkName: 'Quick Revive', perkDesc: '+20% medkit heal speed in BR & Clash.', primaryHex: '#18181b', accentHex: '#a855f7', eyeHex: '#c084fc', priceCoins: 220, priceGems: 0 },
  { id: 'volt_falcon', name: 'Volt Falcon', kind: 'falcon', perkName: 'Swift Glide', perkDesc: '+18% faster sky-drop & parachute glide.', primaryHex: '#f59e0b', accentHex: '#38bdf8', eyeHex: '#fde047', priceCoins: 280, priceGems: 0 },
  { id: 'neon_kitsune', name: 'Neon Kitsune', kind: 'kitsune', perkName: 'Fox Reflex', perkDesc: '-12% Active Skill cooldown time.', primaryHex: '#f8fafc', accentHex: '#f43f5e', eyeHex: '#fb7185', priceCoins: 0, priceGems: 40 },
  { id: 'panda_bot', name: 'Panda Bot', kind: 'panda', perkName: 'Auto Patch', perkDesc: 'Slowly regenerates +2 HP every 3s out of combat.', primaryHex: '#f4f4f5', accentHex: '#10b981', eyeHex: '#34d399', priceCoins: 340, priceGems: 0 },
];

export const PRIMEX_WEAPONS: PrimeXWeaponDef[] = [
  {
    id: 'prime_m4a1',
    name: 'Prime-M4A1',
    class: 'AR',
    damage: 28,
    fireRateMs: 110,
    magSize: 30,
    reloadMs: 1550,
    range: 155,
    spread: 0.018,
    priceClash: 0,
    baseHex: '#1e293b',
    accentHex: '#06b6d4',
    skins: [
      { id: 'm4_std', name: 'Standard Issue', rarity: 'Rare', primaryHex: '#1e293b', trimHex: '#64748b', glowHex: '#06b6d4', priceCoins: 0, priceGems: 0, evoPerks: ['Base Optics', 'Crisp Muzzle Flash', 'Clean Recoil'] },
      { id: 'm4_draco', name: 'Evo Draco Pulse', rarity: 'Evo', primaryHex: '#09090b', trimHex: '#06b6d4', glowHex: '#22d3ee', priceCoins: 350, priceGems: 0, evoPerks: ['Lv1: +5% Reload', 'Lv2: Cyan Tracers', 'Lv3: Halo Aura + KO Spark'] },
    ],
  },
  {
    id: 'viper_ak',
    name: 'Viper-AK',
    class: 'AR',
    damage: 36,
    fireRateMs: 145,
    magSize: 28,
    reloadMs: 1750,
    range: 145,
    spread: 0.025,
    priceClash: 1400,
    baseHex: '#27272a',
    accentHex: '#ef4444',
    skins: [
      { id: 'ak_std', name: 'Obsidian Frame', rarity: 'Rare', primaryHex: '#27272a', trimHex: '#78350f', glowHex: '#f59e0b', priceCoins: 0, priceGems: 0, evoPerks: ['Base Iron', 'Heavy Punch', 'Tactical Stock'] },
      { id: 'ak_crimson', name: 'Evo Crimson Flame', rarity: 'Evo', primaryHex: '#450a0a', trimHex: '#f59e0b', glowHex: '#ef4444', priceCoins: 0, priceGems: 45, evoPerks: ['Lv1: +4% Damage', 'Lv2: Ember Tracers', 'Lv3: Crimson Crown Aura'] },
    ],
  },
  {
    id: 'nova_mp5',
    name: 'Nova-MP5',
    class: 'SMG',
    damage: 21,
    fireRateMs: 75,
    magSize: 38,
    reloadMs: 1250,
    range: 95,
    spread: 0.028,
    priceClash: 900,
    baseHex: '#0f172a',
    accentHex: '#a855f7',
    skins: [
      { id: 'mp5_std', name: 'Stealth Matte', rarity: 'Rare', primaryHex: '#0f172a', trimHex: '#475569', glowHex: '#a855f7', priceCoins: 0, priceGems: 0, evoPerks: ['Rapid Mag', 'Tight Hipfire', 'Light Weight'] },
      { id: 'mp5_violet', name: 'Evo Violet Storm', rarity: 'Evo', primaryHex: '#2e1065', trimHex: '#22d3ee', glowHex: '#e879f9', priceCoins: 290, priceGems: 0, evoPerks: ['Lv1: +6% Fire Rate', 'Lv2: Violet Plasma', 'Lv3: Electric Arc Trim'] },
    ],
  },
  {
    id: 'phantom_awm',
    name: 'Phantom-AWM',
    class: 'SR',
    damage: 118,
    fireRateMs: 920,
    magSize: 6,
    reloadMs: 2050,
    range: 260,
    spread: 0.004,
    priceClash: 2400,
    baseHex: '#1c1917',
    accentHex: '#10b981',
    skins: [
      { id: 'awm_std', name: 'Ranger Olive', rarity: 'Rare', primaryHex: '#1f2937', trimHex: '#4d7c0f', glowHex: '#10b981', priceCoins: 0, priceGems: 0, evoPerks: ['4x Precision Lens', 'Armor Piercing', 'Low Drop'] },
      { id: 'awm_arctic', name: 'Evo Zero Kelvin', rarity: 'Evo', primaryHex: '#e2e8f0', trimHex: '#0ea5e9', glowHex: '#38bdf8', priceCoins: 420, priceGems: 0, evoPerks: ['Lv1: +8% Zoom Speed', 'Lv2: Frost Vapor Trail', 'Lv3: Diamond Reticle Glow'] },
    ],
  },
  {
    id: 'titan_m1887',
    name: 'Titan-M1887',
    class: 'SG',
    damage: 94,
    fireRateMs: 650,
    magSize: 4,
    reloadMs: 1600,
    range: 38,
    spread: 0.09,
    priceClash: 1600,
    baseHex: '#292524',
    accentHex: '#f97316',
    skins: [
      { id: 'sg_std', name: 'Brushed Steel', rarity: 'Rare', primaryHex: '#334155', trimHex: '#b45309', glowHex: '#fb923c', priceCoins: 0, priceGems: 0, evoPerks: ['Close Impact', 'Fast Pump', 'Wide Spread'] },
      { id: 'sg_solar', name: 'Evo Solar Burst', rarity: 'Evo', primaryHex: '#7c2d12', trimHex: '#facc15', glowHex: '#fb923c', priceCoins: 330, priceGems: 0, evoPerks: ['Lv1: +5% Range', 'Lv2: Gold Flash Shell', 'Lv3: Solar Pulse Trim'] },
    ],
  },
  {
    id: 'prime_katana',
    name: 'Prime Katana',
    class: 'MELEE',
    damage: 78,
    fireRateMs: 420,
    magSize: 1,
    reloadMs: 100,
    range: 6.2,
    spread: 0.0,
    priceClash: 500,
    baseHex: '#18181b',
    accentHex: '#f43f5e',
    skins: [
      { id: 'kt_std', name: 'Edge Steel', rarity: 'Rare', primaryHex: '#cbd5e1', trimHex: '#ef4444', glowHex: '#f43f5e', priceCoins: 0, priceGems: 0, evoPerks: ['Sprint Boost', 'Clean Slash', 'Zero Ammo'] },
      { id: 'kt_neon', name: 'Evo Cyber Fang', rarity: 'Evo', primaryHex: '#09090b', trimHex: '#22d3ee', glowHex: '#06b6d4', priceCoins: 240, priceGems: 0, evoPerks: ['Lv1: +4% Move Speed', 'Lv2: Cyan Arc Slash', 'Lv3: Holo Edge Aura'] },
    ],
  },
];

export const PRIMEX_MAPS: PrimeXMapDef[] = [
  {
    id: 'prime_bermuda',
    name: 'Prime Bermuda',
    tagline: 'Tropical Island • Hot Drops & Jungle Cover',
    subtitle: 'Central Prime Peak & Clock Spire, coastal villages, jungle groves & asphalt road loop',
    biome: 'tropical',
    skyTopHex: '#1b3556',
    skyBottomHex: '#ebb17e',
    fogHex: '#b89472',
    groundHex: '#4b6339',
    accentHex: '#f59e0b',
    sunHex: '#ffe0b3',
    size: 420,
    buildingCount: 16,
    hasZiplines: true,
    pois: [
      { id: 'peak', name: 'Prime Peak', x: 0, z: -8, tier: 'hot' },
      { id: 'clock', name: 'Clock Spire', x: 54, z: -38, tier: 'hot' },
      { id: 'factory', name: 'Steel Mill', x: -64, z: 32, tier: 'hot' },
      { id: 'bima', name: 'Palm Strip', x: -48, z: -92, tier: 'landmark' },
      { id: 'cape', name: 'Coral Village', x: 112, z: 64, tier: 'safe' },
      { id: 'rim', name: 'Sunset Bay', x: -116, z: -44, tier: 'safe' },
      { id: 'grove', name: 'Bamboo Grove', x: 26, z: 108, tier: 'landmark' },
    ],
  },
  {
    id: 'prime_purgatory',
    name: 'Prime Purgatory',
    tagline: 'River Valley • Bridges & Ziplines',
    subtitle: 'Wide river splitting 3 zones connected by tactical bridges, ziplines & rolling farmhouses',
    biome: 'valley',
    skyTopHex: '#233c5d',
    skyBottomHex: '#dfae84',
    fogHex: '#a99b86',
    groundHex: '#5a6e42',
    accentHex: '#22c55e',
    sunHex: '#ffe3be',
    size: 420,
    buildingCount: 16,
    hasRiver: true,
    hasZiplines: true,
    pois: [
      { id: 'brasilia', name: 'Valley Plaza', x: 0, z: -78, tier: 'hot' },
      { id: 'bridge_c', name: 'Central Bridge', x: 0, z: 0, tier: 'hot' },
      { id: 'bridge_w', name: 'West Span', x: -96, z: 2, tier: 'landmark' },
      { id: 'bridge_e', name: 'East Span', x: 96, z: -2, tier: 'landmark' },
      { id: 'golf', name: 'Meadow Estate', x: -92, z: -96, tier: 'safe' },
      { id: 'marble', name: 'Stone Works', x: 92, z: 92, tier: 'hot' },
      { id: 'farm', name: 'Orchard Farms', x: -82, z: 104, tier: 'safe' },
    ],
  },
  {
    id: 'prime_kalahari',
    name: 'Prime Kalahari',
    tagline: 'Desert Canyons • High-Ground Sniper Ridges',
    subtitle: 'Open red-rock dunes, canyon choke points, radar outposts & military field tents',
    biome: 'desert',
    skyTopHex: '#2c3d62',
    skyBottomHex: '#f0a667',
    fogHex: '#c98e5c',
    groundHex: '#a6764c',
    accentHex: '#fb923c',
    sunHex: '#ffd396',
    size: 420,
    buildingCount: 14,
    hasZiplines: true,
    hasTents: true,
    pois: [
      { id: 'refinery', name: 'Red Refinery', x: 0, z: -12, tier: 'hot' },
      { id: 'bones', name: 'Canyon Crest', x: 78, z: -64, tier: 'hot' },
      { id: 'radar', name: 'Radar Outpost', x: -82, z: -58, tier: 'landmark' },
      { id: 'command', name: 'Dust Command', x: -74, z: 86, tier: 'safe' },
      { id: 'sub', name: 'Dune Depot', x: 98, z: 74, tier: 'safe' },
      { id: 'shrine', name: 'Sun Ridge', x: 12, z: 118, tier: 'landmark' },
    ],
  },
  {
    id: 'prime_alpine',
    name: 'Prime Alpine',
    tagline: 'Snow Mountains • Pine Forests & Railcars',
    subtitle: 'Snow-capped ridges, dense pine woods, train tracks with railcars & chalet compounds',
    biome: 'snow',
    skyTopHex: '#1b2e4d',
    skyBottomHex: '#a8cbe0',
    fogHex: '#b4c9d9',
    groundHex: '#d5e2eb',
    accentHex: '#38bdf8',
    sunHex: '#eef8ff',
    size: 420,
    buildingCount: 16,
    hasRail: true,
    hasZiplines: true,
    pois: [
      { id: 'snowfall', name: 'Alpine Summit', x: 0, z: -18, tier: 'hot' },
      { id: 'rail', name: 'Railcar Yard', x: 0, z: 76, tier: 'hot' },
      { id: 'dock', name: 'Frost Lodge', x: -102, z: -58, tier: 'safe' },
      { id: 'militia', name: 'Pine Watch', x: 102, z: -68, tier: 'hot' },
      { id: 'sunnyside', name: 'Chalet Row', x: -94, z: 84, tier: 'safe' },
      { id: 'garrison', name: 'North Depot', x: 104, z: 62, tier: 'landmark' },
    ],
  },
  {
    id: 'prime_nextera',
    name: 'Prime Nextera',
    tagline: 'Sci-Fi City • Low-G Zones & Warp Portals',
    subtitle: 'High-tech plazas, glowing Anti-Gravity jump zones & 2-way Teleport Portals across POIs',
    biome: 'scifi',
    skyTopHex: '#0b1228',
    skyBottomHex: '#4f3870',
    fogHex: '#282347',
    groundHex: '#2a3142',
    accentHex: '#22d3ee',
    sunHex: '#a5f3fc',
    size: 420,
    buildingCount: 16,
    hasPortals: true,
    hasLowG: true,
    pois: [
      { id: 'core', name: 'Intellect Plaza', x: 0, z: 0, tier: 'hot' },
      { id: 'grav', name: 'Zero-G Dome', x: -86, z: -54, tier: 'hot' },
      { id: 'portal_n', name: 'Gate Alpha', x: 86, z: -62, tier: 'landmark' },
      { id: 'portal_s', name: 'Gate Beta', x: -84, z: 84, tier: 'landmark' },
      { id: 'turbine', name: 'Quantum Deck', x: 96, z: 74, tier: 'safe' },
      { id: 'labs', name: 'Aero Labs', x: 10, z: -112, tier: 'safe' },
    ],
  },
  {
    id: 'prime_solara',
    name: 'Prime Solara',
    tagline: 'Coastal Port • Container Maze & Fast Slide-Track',
    subtitle: 'Harbor coastline, shipping container maze & glowing elevated Fast Slide-Track rail',
    biome: 'coastal',
    skyTopHex: '#123e5e',
    skyBottomHex: '#f7c58f',
    fogHex: '#9ac2d1',
    groundHex: '#c8b48e',
    accentHex: '#06b6d4',
    sunHex: '#fff0c8',
    size: 420,
    buildingCount: 14,
    hasHarbor: true,
    hasSlideTrack: true,
    hasZiplines: true,
    pois: [
      { id: 'dockyard', name: 'Container Maze', x: 0, z: 18, tier: 'hot' },
      { id: 'pier', name: 'Solara Pier', x: 0, z: -108, tier: 'landmark' },
      { id: 'slide', name: 'Sky Slide Rail', x: 92, z: -8, tier: 'hot' },
      { id: 'lighthouse', name: 'Azure Beacon', x: -106, z: -64, tier: 'safe' },
      { id: 'bazaar', name: 'Port Bazaar', x: -94, z: 78, tier: 'safe' },
      { id: 'crane', name: 'Cargo Overpass', x: 98, z: 88, tier: 'landmark' },
    ],
  },
];

export const PRIMEX_VENDING_ITEMS: PrimeXVendingItem[] = [
  { id: 'v_awm', name: 'Phantom-AWM', cost: 4, desc: 'One-shot sniper rifle', kind: 'weapon', weaponId: 'phantom_awm', amount: 1, accent: '#10b981' },
  { id: 'v_ak', name: 'Viper-AK Evo', cost: 3, desc: 'Heavy damage assault rifle', kind: 'weapon', weaponId: 'viper_ak', amount: 1, accent: '#f43f5e' },
  { id: 'v_gloo', name: 'Gloo Wall x3', cost: 2, desc: '+3 instant holo cover walls', kind: 'gloo', amount: 3, accent: '#06b6d4' },
  { id: 'v_vest3', name: 'Lv.3 Tactical Vest', cost: 3, desc: 'Max armor +100 Shield', kind: 'vest3', amount: 1, accent: '#38bdf8' },
  { id: 'v_helm3', name: 'Lv.3 Combat Helmet', cost: 2, desc: 'Headshot mitigation +35%', kind: 'helmet3', amount: 1, accent: '#a855f7' },
  { id: 'v_medkit', name: 'Medkit x2', cost: 1, desc: 'Channel full HP heal', kind: 'medkit', amount: 2, accent: '#10b981' },
  { id: 'v_inhaler', name: 'Inhaler x3', cost: 2, desc: 'Quick moving HP + EP boost', kind: 'inhaler', amount: 3, accent: '#facc15' },
  { id: 'v_revive', name: 'Squad Revive Card', cost: 4, desc: 'Revive downed ally / +75 HP+Shield', kind: 'revive', amount: 1, accent: '#fb923c' },
];

export const PRIMEX_LONE_WOLF_PRESETS: PrimeXLoneWolfPreset[] = [
  { id: 'lw_sg', name: 'One-Tap SG', primaryId: 'titan_m1887', secondaryId: 'nova_mp5', desc: 'M1887 + MP5 close duel' },
  { id: 'lw_awm', name: 'Sniper Clash', primaryId: 'phantom_awm', secondaryId: 'prime_m4a1', desc: 'AWM quick-scope duel' },
  { id: 'lw_ak', name: 'AR Precision', primaryId: 'viper_ak', secondaryId: 'titan_m1887', desc: 'Viper-AK head-level duel' },
  { id: 'lw_smg', name: 'SMG Rush', primaryId: 'nova_mp5', secondaryId: 'prime_katana', desc: 'Ultra-fast MP5 spray' },
  { id: 'lw_m4', name: 'Classic M4', primaryId: 'prime_m4a1', secondaryId: 'prime_katana', desc: 'Balanced M4A1 duel' },
];

export const PRIMEX_ROYALE_PRIZES: PrimeXRoyalePrize[] = [
  { id: 'p_coins_60', label: '60 Coins', rarity: 'Common', kind: 'coins', amount: 60, color: '#94a3b8' },
  { id: 'p_tokens_5', label: '5 Event Tokens', rarity: 'Rare', kind: 'tokens', amount: 5, color: '#38bdf8' },
  { id: 'p_gems_15', label: '15 Prime Gems', rarity: 'Epic', kind: 'gems', amount: 15, color: '#a855f7' },
  { id: 'p_coins_140', label: '140 Coins', rarity: 'Rare', kind: 'coins', amount: 140, color: '#fbbf24' },
  { id: 'p_tokens_12', label: '12 Event Tokens', rarity: 'Epic', kind: 'tokens', amount: 12, color: '#06b6d4' },
  { id: 'p_jackpot_gems', label: '40 Prime Gems', rarity: 'Mythic', kind: 'gems', amount: 40, color: '#f43f5e' },
  { id: 'p_coins_90', label: '90 Coins', rarity: 'Common', kind: 'coins', amount: 90, color: '#cbd5e1' },
  { id: 'p_cyber_bundle', label: 'Overlord Mask', rarity: 'Mythic', kind: 'vault', refId: 'hg_phantom', color: '#22d3ee' },
];

export const LUDO_BOARD_THEMES: LudoBoardThemeDef[] = [
  { id: 'classic_neon', name: 'Neon Cyber', bgHex: '#0b0e1a', gridHex: '#1f2937', accentHex: '#06b6d4', priceCoins: 0 },
  { id: 'royal_gold', name: 'Royal Gold', bgHex: '#1c1208', gridHex: '#451a03', accentHex: '#f59e0b', priceCoins: 180 },
  { id: 'sakura_zen', name: 'Sakura Zen', bgHex: '#1c0f1b', gridHex: '#4a1d3f', accentHex: '#f472b6', priceCoins: 240 },
  { id: 'emerald_matrix', name: 'Emerald Grid', bgHex: '#071a14', gridHex: '#064e3b', accentHex: '#10b981', priceCoins: 300 },
];

export const NITRO_CAR_SKINS: NitroCarSkinDef[] = [
  { id: 'prime_gt', name: 'Prime GT Crimson', primary: '#ff1e56', secondary: '#ff6b35', glow: '#ff4d6d', priceCoins: 0 },
  { id: 'cyber_blade', name: 'Cyber Blade Cyan', primary: '#06b6d4', secondary: '#2563eb', glow: '#22d3ee', priceCoins: 160 },
  { id: 'solar_viper', name: 'Solar Viper Gold', primary: '#f59e0b', secondary: '#fde047', glow: '#fbbf24', priceCoins: 260 },
  { id: 'phantom_x', name: 'Phantom X Violet', primary: '#a855f7', secondary: '#ec4899', glow: '#c084fc', priceCoins: 360 },
];

export function getHeroById(id: string): PrimeXHeroDef {
  return PRIMEX_HEROES.find((h) => h.id === id) || PRIMEX_HEROES[0];
}

export function getVaultItemById(id: string): PrimeXVaultItem {
  return PRIMEX_VAULT_ITEMS.find((v) => v.id === id) || PRIMEX_VAULT_ITEMS[0];
}

export function getPetById(id: string): PrimeXPetDef {
  return PRIMEX_PETS.find((p) => p.id === id) || PRIMEX_PETS[0];
}

export function getWeaponById(id: string): PrimeXWeaponDef {
  return PRIMEX_WEAPONS.find((w) => w.id === id) || PRIMEX_WEAPONS[0];
}

export function normalizeMapId(id: PrimeXMapId): PrimeXMapId {
  if (id === 'prime_island') return 'prime_bermuda';
  if (id === 'neo_city') return 'prime_nextera';
  if (id === 'canyon_outpost') return 'prime_kalahari';
  return id;
}

export function getMapById(id: PrimeXMapId): PrimeXMapDef {
  const norm = normalizeMapId(id);
  return PRIMEX_MAPS.find((m) => m.id === norm) || PRIMEX_MAPS[0];
}
