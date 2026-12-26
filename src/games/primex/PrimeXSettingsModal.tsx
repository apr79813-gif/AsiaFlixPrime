import React from 'react';
import { X, Sliders, Crosshair, Volume2, VolumeX, Cpu } from 'lucide-react';
import { PrimeXControlSettings, PrimeXGraphicsPreset } from '../../services/arcadeService';

interface PrimeXSettingsModalProps {
  open: boolean;
  settings: PrimeXControlSettings;
  onChange: (next: PrimeXControlSettings) => void;
  onClose: () => void;
  onOpenHudEditor?: () => void;
}

export const PrimeXSettingsModal: React.FC<PrimeXSettingsModalProps> = ({
  open,
  settings,
  onChange,
  onClose,
  onOpenHudEditor,
}) => {
  if (!open) return null;

  const patch = <K extends keyof PrimeXControlSettings>(key: K, val: PrimeXControlSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  return (
    <div className="fixed inset-0 z-[1200] bg-black/80 flex items-center justify-center p-3">
      <div className="w-full max-w-2xl max-h-[90vh] bg-[#0a0f1e] border border-cyan-500/35 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        <header className="px-4 py-3 border-b border-white/10 bg-[#0d1428] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-300" />
            <h3 className="text-sm font-black uppercase tracking-wider text-white">
              PrimeX Pro Controls & Sensitivity
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          {/* Controls Column */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-cyan-300 font-black uppercase text-[10px] tracking-widest">
              <Crosshair className="w-3.5 h-3.5" /> Combat & Aim
            </div>

            <div className="space-y-1">
              <span className="text-zinc-300 font-bold text-[11px]">Aim Precision</span>
              <div className="grid grid-cols-3 gap-1">
                {(['Default', 'Precise', 'Full Control'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => patch('aimPrecision', opt)}
                    className={`py-1.5 px-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                      settings.aimPrecision === opt
                        ? 'bg-cyan-500 text-black border-cyan-300'
                        : 'bg-white/5 text-zinc-300 border-white/10'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-zinc-300 font-bold text-[11px]">Left Fire Button</span>
              <div className="grid grid-cols-3 gap-1">
                {(['Always', 'Scope Only', 'Off'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => patch('leftFireButton', opt)}
                    className={`py-1.5 px-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                      settings.leftFireButton === opt
                        ? 'bg-amber-400 text-black border-amber-200'
                        : 'bg-white/5 text-zinc-300 border-white/10'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {([
              ['holdFireToScope', 'Hold Fire to Scope'],
              ['quickWeaponSwitch', 'Quick Weapon Switch'],
              ['quickReload', 'Quick Reload Button'],
              ['reloadOnCrosshair', 'Reload Progress on Crosshair'],
              ['freeLook', 'Free Look Camera'],
              ['autoPickup', 'Auto-Pickup Loot'],
            ] as const).map(([k, label]) => (
              <div key={k} className="flex items-center justify-between py-1 border-b border-white/5">
                <span className="text-zinc-200 font-bold text-[11px]">{label}</span>
                <button
                  type="button"
                  onClick={() => patch(k, !settings[k])}
                  className={`px-3 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                    settings[k]
                      ? 'bg-emerald-500 text-black'
                      : 'bg-white/10 text-zinc-400'
                  }`}
                >
                  {settings[k] ? 'ON' : 'OFF'}
                </button>
              </div>
            ))}

            {onOpenHudEditor && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenHudEditor();
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 text-black text-[11px] font-black uppercase tracking-wider shadow-lg hover:brightness-110 active:scale-[0.98] transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  Customize HUD (Drag / Size / Opacity)
                </button>
              </div>
            )}
          </div>

          {/* Sensitivity & Graphics Column */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-amber-300 font-black uppercase text-[10px] tracking-widest">
              <Cpu className="w-3.5 h-3.5" /> Sensitivity & Graphics
            </div>

            {([
              ['generalSensitivity', 'General Look'],
              ['redDotSensitivity', 'Red Dot Sight'],
              ['scope2xSensitivity', '2x Scope'],
              ['scope4xSensitivity', '4x Sniper Scope'],
            ] as const).map(([k, label]) => (
              <div key={k} className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-zinc-300">{label}</span>
                  <span className="text-cyan-300 tabular-nums">{settings[k]}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={settings[k]}
                  onChange={(e) => patch(k, Number(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>
            ))}

            <div className="space-y-1 pt-2">
              <span className="text-zinc-300 font-bold text-[11px]">3D Graphics Quality</span>
              <div className="grid grid-cols-4 gap-1">
                {(['Low', 'Medium', 'High', 'Ultra'] as PrimeXGraphicsPreset[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => patch('graphicsPreset', p)}
                    className={`py-1.5 rounded-lg text-[10px] font-black border cursor-pointer ${
                      settings.graphicsPreset === p
                        ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white border-white/30'
                        : 'bg-white/5 text-zinc-300 border-white/10'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <span className="text-zinc-200 font-bold text-[11px] inline-flex items-center gap-1.5">
                {settings.sfxEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-zinc-500" />}
                Tactical Sound SFX
              </span>
              <button
                type="button"
                onClick={() => patch('sfxEnabled', !settings.sfxEnabled)}
                className={`px-3 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                  settings.sfxEnabled ? 'bg-emerald-500 text-black' : 'bg-white/10 text-zinc-400'
                }`}
              >
                {settings.sfxEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
