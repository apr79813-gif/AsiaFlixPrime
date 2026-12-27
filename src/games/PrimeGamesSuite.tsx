import React, { useState } from 'react';
import { Palette, Sparkles } from 'lucide-react';
import {
  ArcadeProfile,
  buyOrEquipLudoTheme,
  buyOrEquipNitroSkin,
  triggerArcadeHaptic,
} from '../services/arcadeService';
import { LUDO_BOARD_THEMES, NITRO_CAR_SKINS } from './primex/primeXCatalog';
import { AdConfig } from '../services/supabaseService';
import { NeonLudoGame, LudoMode } from '../components/arcade/NeonLudoGame';
import { TurboHighwayGame } from '../components/arcade/TurboHighwayGame';
import { CyberBladeDuelGame } from '../components/arcade/CyberBladeDuelGame';

export const AsiaFlixPrimeLudo: React.FC<{
  profile: ArcadeProfile;
  onProfileChange: (next: ArcadeProfile) => void;
  mode: LudoMode;
  onFinish: (r: { won: boolean; score: number }) => void;
  onlineSync?: React.ComponentProps<typeof NeonLudoGame>['onlineSync'];
  onToast?: (msg: string) => void;
  adConfig?: AdConfig;
  isPhoneDevice?: boolean;
}> = ({ profile, onProfileChange, mode, onFinish, onlineSync, onToast }) => {
  const [emote, setEmote] = useState<string | null>(null);
  const activeTheme =
    LUDO_BOARD_THEMES.find((t) => t.id === profile.primeX.equippedLudoTheme) || LUDO_BOARD_THEMES[0];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Palette className="w-3.5 h-3.5 text-cyan-300" />
          <span className="text-[10px] font-black uppercase text-zinc-300">Board Theme:</span>
          {LUDO_BOARD_THEMES.map((t) => {
            const owned = profile.primeX.ownedLudoThemes.includes(t.id);
            const eq = profile.primeX.equippedLudoTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  const r = buyOrEquipLudoTheme(t.id);
                  onProfileChange(r.profile);
                  onToast?.(r.message);
                }}
                className={`px-2 py-0.5 rounded-lg text-[9.5px] font-black border cursor-pointer ${
                  eq
                    ? 'bg-cyan-500 text-black border-cyan-200'
                    : owned
                    ? 'bg-white/10 text-white border-white/15'
                    : 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                }`}
              >
                {t.name} {owned ? '' : `(${t.priceCoins}C)`}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1">
          {['GG!', '🔥', '🎲', '😎'].map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => {
                setEmote(em);
                triggerArcadeHaptic(12);
                window.setTimeout(() => setEmote(null), 1600);
              }}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
      </div>

      <div
        className="relative rounded-2xl p-2 border transition-colors"
        style={{ background: activeTheme.bgHex, borderColor: `${activeTheme.accentHex}55` }}
      >
        {emote && (
          <div className="absolute top-3 right-3 z-20 px-3 py-1 rounded-full bg-amber-400 text-black text-xs font-black shadow-lg">
            {profile.playerName}: {emote}
          </div>
        )}
        <NeonLudoGame
          mode={mode}
          playerName={profile.playerName}
          onFinish={onFinish}
          onlineSync={onlineSync}
        />
      </div>
    </div>
  );
};

export const AsiaFlixPrimeNitro: React.FC<{
  profile: ArcadeProfile;
  onProfileChange: (next: ArcadeProfile) => void;
  onFinish: (r: { won: boolean; score: number }) => void;
  onToast?: (msg: string) => void;
  adConfig?: AdConfig;
  isPhoneDevice?: boolean;
}> = ({ profile, onProfileChange, onFinish, onToast }) => {
  const activeSkin =
    NITRO_CAR_SKINS.find((s) => s.id === profile.primeX.equippedNitroSkin) || NITRO_CAR_SKINS[0];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10">
        <Sparkles className="w-3.5 h-3.5 text-amber-300" />
        <span className="text-[10px] font-black uppercase text-zinc-300">Supercar Garage:</span>
        {NITRO_CAR_SKINS.map((sk) => {
          const owned = profile.primeX.ownedNitroSkins.includes(sk.id);
          const eq = profile.primeX.equippedNitroSkin === sk.id;
          return (
            <button
              key={sk.id}
              type="button"
              onClick={() => {
                const r = buyOrEquipNitroSkin(sk.id);
                onProfileChange(r.profile);
                onToast?.(r.message);
              }}
              className={`px-2 py-0.5 rounded-lg text-[9.5px] font-black border cursor-pointer flex items-center gap-1 ${
                eq
                  ? 'bg-amber-400 text-black border-amber-200'
                  : owned
                  ? 'bg-white/10 text-white border-white/15'
                  : 'bg-white/5 text-amber-300 border-amber-400/30'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ background: sk.primary }} />
              {sk.name.split(' ')[0]} {owned ? '' : `(${sk.priceCoins}C)`}
            </button>
          );
        })}
      </div>

      <TurboHighwayGame
        skinPrimary={activeSkin.primary}
        skinSecondary={activeSkin.secondary}
        onFinish={onFinish}
      />
    </div>
  );
};

export const AsiaFlixPrimeStrike: React.FC<{
  twoPlayerLocal: boolean;
  skinPrimary: string;
  onFinish: (r: { won: boolean; score: number }) => void;
  onlineSync?: React.ComponentProps<typeof CyberBladeDuelGame>['onlineSync'];
  adConfig?: AdConfig;
  isPhoneDevice?: boolean;
}> = ({ twoPlayerLocal, skinPrimary, onFinish, onlineSync }) => (
  <div className="space-y-2">
    <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300 text-center">
      AsiaFlix Prime Strike • Clean Tactical Martial-Arts Arena (Bo3)
    </div>
    <CyberBladeDuelGame
      twoPlayerLocal={twoPlayerLocal}
      skinPrimary={skinPrimary}
      onFinish={onFinish}
      onlineSync={onlineSync}
    />
  </div>
);
