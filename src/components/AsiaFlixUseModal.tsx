import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clapperboard,
  Download,
  ExternalLink,
  Film,
  Globe,
  Headphones,
  Layers,
  Minimize2,
  Play,
  Search,
  Smartphone,
  Sparkles,
  Subtitles,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { AsiaFlixUseVideoItem } from '../types/drama';
import {
  resolveArchiveOrgDirectStream,
  resolveOkRuOrVkNativeStream,
  resolveUniversalVideoSource,
} from '../services/vipPlayerHelper';
import { OFFICIAL_WATERMARK_LOGO_URL, useTransparentLogo } from './AnimatedChannelLogo';
import { useAppInstallEnabled } from '../services/videoEditsService';

interface AsiaFlixUseModalProps {
  isOpen: boolean;
  onClose: () => void;
  videos: AsiaFlixUseVideoItem[];
  onOpenInstallModal?: () => void;
  customLogoUrl?: string;
}

export const AsiaFlixUseModal: React.FC<AsiaFlixUseModalProps> = ({
  isOpen,
  onClose,
  videos,
  onOpenInstallModal,
  customLogoUrl,
}) => {
  const [selectedVideoIdx, setSelectedVideoIdx] = useState(0);
  const [playerState, setPlayerState] = useState<{
    type: 'video' | 'iframe' | 'loading';
    src: string;
  }>({ type: 'loading', src: '' });

  const transparentLogoUrl = useTransparentLogo(customLogoUrl || OFFICIAL_WATERMARK_LOGO_URL);
  const appInstallEnabled = useAppInstallEnabled();

  useEffect(() => {
    if (!isOpen) return;
    setSelectedVideoIdx(0);
  }, [isOpen, videos.length]);

  const activeVideo = videos[selectedVideoIdx] || videos[0] || null;

  useEffect(() => {
    if (!isOpen || !activeVideo?.url) {
      setPlayerState({ type: 'loading', src: '' });
      return;
    }

    let cancelled = false;
    const meta = resolveUniversalVideoSource(activeVideo.url);

    if (meta.type === 'video' && !meta.asyncProvider) {
      setPlayerState({ type: 'video', src: meta.src });
      return;
    }

    if (meta.asyncProvider?.provider === 'archive' && meta.asyncProvider.id) {
      const archiveId = meta.asyncProvider.id;
      setPlayerState({ type: 'loading', src: '' });
      void resolveArchiveOrgDirectStream(archiveId).then((directUrl) => {
        if (cancelled) return;
        if (directUrl) {
          setPlayerState({ type: 'video', src: directUrl });
        } else {
          setPlayerState({
            type: 'iframe',
            src: `https://archive.org/embed/${encodeURIComponent(archiveId)}?autoplay=1`,
          });
        }
      });
      return () => {
        cancelled = true;
      };
    }

    if (
      meta.asyncProvider &&
      (meta.asyncProvider.provider === 'okru' || meta.asyncProvider.provider === 'vk')
    ) {
      const embedFallback = meta.src;
      setPlayerState({ type: 'loading', src: '' });
      void resolveOkRuOrVkNativeStream(meta.asyncProvider.rawUrl).then((res) => {
        if (cancelled) return;
        const picked =
          res.streams?.find((s) => Boolean(s.proxiedUrl || s.url)) || res.streams?.[0];
        const bestStream = picked?.proxiedUrl || picked?.url || res.proxiedHlsUrl || res.hlsUrl || '';
        if (res.ok && bestStream) {
          setPlayerState({ type: 'video', src: bestStream });
        } else {
          // Silent watermark-masked cinema embed fallback (never exposes error alerts)
          setPlayerState({ type: 'iframe', src: embedFallback });
        }
      });
      return () => {
        cancelled = true;
      };
    }

    setPlayerState({ type: 'iframe', src: meta.src });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeVideo?.url]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="AsiaFlix Use — Official App and Website Guide"
      className="afp-app-modal-frame fixed inset-0 z-[99990] bg-black/85 backdrop-blur-lg flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-full sm:max-h-[92vh] overflow-y-auto rounded-3xl bg-[#0b0c14] border border-white/15 shadow-[0_30px_90px_rgba(0,0,0,0.95)] flex flex-col"
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-30 px-4 sm:px-6 py-4 bg-[#0b0c14]/95 backdrop-blur-xl border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#e50914] to-[#ff1e56] flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(229,9,20,0.45)]">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-xl font-black text-white tracking-tight truncate">
                  📘 AsiaFlix Use — Official Guide
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-black text-emerald-300 uppercase">
                  100% Free VIP
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                Video tutorials, App vs. Website walkthroughs, Dual Audio &amp; AI Dubbing guide
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AsiaFlix Use Guide"
            className="w-9 h-9 rounded-xl bg-white/[0.07] hover:bg-[#e50914] text-zinc-200 hover:text-white border border-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-7 pb-10">
          {/* SECTION 1: Official Video Guides */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  <Clapperboard className="w-4 h-4 text-[#ff1e56]" />
                  <span>🎬 Official Video Guides</span>
                </h3>
                <p className="text-[11px] sm:text-xs text-zinc-400 mt-0.5">
                  Watch official step-by-step HD walkthrough tutorials curated by the AsiaFlix Prime team.
                </p>
              </div>
              {videos.length > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-bold text-zinc-300">
                  {videos.length} {videos.length === 1 ? 'Video' : 'Videos'} Available
                </span>
              )}
            </div>

            {activeVideo ? (
              <div className="rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl">
                {/* Cinema 16:9 Viewport */}
                <div className="relative aspect-video w-full bg-black overflow-hidden">
                  {playerState.type === 'loading' ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950">
                      <div className="w-9 h-9 rounded-full border-2 border-white/20 border-t-[#e50914] animate-spin" />
                      <span className="text-xs font-semibold text-zinc-400">
                        Loading HD Tutorial Stream...
                      </span>
                    </div>
                  ) : playerState.type === 'video' ? (
                    <video
                      key={playerState.src}
                      src={playerState.src}
                      controls
                      controlsList="nodownload noplaybackrate noremoteplayback"
                      disablePictureInPicture
                      disableRemotePlayback
                      onContextMenu={(e) => e.preventDefault()}
                      onDragStart={(e) => e.preventDefault()}
                      playsInline
                      autoPlay
                      className="w-full h-full object-contain bg-black"
                      onError={() => {
                        if (activeVideo.url) {
                          const fallback = resolveUniversalVideoSource(activeVideo.url);
                          setPlayerState({ type: 'iframe', src: fallback.src });
                        }
                      }}
                    />
                  ) : (
                    <div className="w-full h-full overflow-hidden bg-black flex items-center justify-center">
                      <iframe
                        key={playerState.src}
                        src={playerState.src}
                        title={activeVideo.title}
                        allow="autoplay; fullscreen; encrypted-media"
                        allowFullScreen
                        referrerPolicy="no-referrer"
                        className="w-full h-full border-0"
                      />
                    </div>
                  )}

                  {/* Official Transparent Corner Watermark */}
                  <img
                    src={transparentLogoUrl}
                    alt="AsiaFlix Prime"
                    style={{
                      filter: 'url(#asiaflix-remove-black)',
                      mixBlendMode: 'screen',
                    }}
                    className="pointer-events-none absolute top-2.5 right-3 w-12 h-7 object-contain opacity-65"
                  />
                </div>

                {/* Video Title Bar + Playlist Selector */}
                <div className="p-3.5 sm:p-4 bg-[#10121c] border-t border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-wider text-red-400">
                        Now Playing Guide #{selectedVideoIdx + 1}
                      </p>
                      <h4 className="text-sm sm:text-base font-extrabold text-white truncate">
                        {activeVideo.title}
                      </h4>
                    </div>
                    <a
                      href={activeVideo.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-xs font-bold text-zinc-200 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Source</span>
                    </a>
                  </div>

                  {videos.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                      {videos.map((v, idx) => {
                        const isSel = idx === selectedVideoIdx;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setSelectedVideoIdx(idx)}
                            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 border transition-all cursor-pointer ${
                              isSel
                                ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-[#ff1e56] shadow-[0_0_16px_rgba(229,9,20,0.45)]'
                                : 'bg-white/[0.04] hover:bg-white/[0.09] text-zinc-300 border-white/10'
                            }`}
                          >
                            <Play className={`w-3 h-3 ${isSel ? 'fill-white' : ''}`} />
                            <span className="max-w-[180px] truncate">{v.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-gradient-to-br from-white/[0.04] to-white/[0.01] border border-white/10 p-5 flex items-center justify-between gap-4 flex-wrap">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">
                    📺 Official HD Video Guides Update Automatically
                  </p>
                  <p className="text-xs text-zinc-400">
                    Read the interactive visual guides below to master every AsiaFlix Prime App &amp; Website feature in under 60 seconds.
                  </p>
                </div>
                {appInstallEnabled && onOpenInstallModal && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenInstallModal();
                    }}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black flex items-center gap-1.5 shadow-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Install App</span>
                  </button>
                )}
              </div>
            )}
          </section>

          {/* SECTION 2 & 3 GRID: Official App Guide + Website Guide */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Section 2: How to Use the Official App */}
            <section className="rounded-2xl bg-gradient-to-b from-[#131524] to-[#0d0e17] border border-white/12 p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-400/35 flex items-center justify-center text-rose-300 shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    📱 How to Use the Official App
                  </h3>
                  <p className="text-[11px] text-zinc-400">Exclusive Clips, VIP Profile &amp; Offline Vault</p>
                </div>
              </div>

              <div className="space-y-2.5 text-xs text-zinc-300">
                {[
                  {
                    step: '1',
                    title: 'Install with 1 Tap',
                    desc: 'Open AsiaFlix Prime in Chrome/Safari and tap "📲 Install App / Download APK" to unlock full-screen App Mode.',
                  },
                  {
                    step: '2',
                    title: 'Browse Categories & Top-Right ☰ Menu',
                    desc: 'Use the category pills (K-Dramas, C-Dramas, Movies, Hindi Dubbed) or tap the top-right ☰ menu for full genre filters.',
                  },
                  {
                    step: '3',
                    title: 'Swipe Vertical Reels (App-Only Clips)',
                    desc: 'Tap "Clips" on the bottom bar for instant scene highlights, double-tap to heart, and tap "Watch Ep" to jump right in.',
                  },
                  {
                    step: '4',
                    title: 'VIP Profile, Stats & Offline Vault',
                    desc: 'Tap "Profile" to track your Watch Streak, Binge Minutes, Saved Episodes, Liked Clips, and Offline Downloads.',
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06]"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#e50914] text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                      {item.step}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-white">{item.title}</p>
                      <p className="text-[11px] text-zinc-400 leading-relaxed mt-0.5">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Section 3: How to Use the Website */}
            <section className="rounded-2xl bg-gradient-to-b from-[#111625] to-[#0d0e17] border border-white/12 p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    🌐 How to Use the Website
                  </h3>
                  <p className="text-[11px] text-zinc-400">Fast Browser Streaming on Phone &amp; Laptop</p>
                </div>
              </div>

              <div className="space-y-2.5 text-xs text-zinc-300">
                {[
                  {
                    icon: Search,
                    title: 'Smart Instant Search & Voice Mic',
                    desc: 'Tap Search in the top header or bottom dock to filter instantly by Drama Title, Actor Name, Genre, or Audio Language.',
                  },
                  {
                    icon: Tv,
                    title: 'Auto-Adaptive 16:9 Phone & 21:9 Cinema Banners',
                    desc: 'Swipe hero banners on mobile or desktop and hit the red ▶ Play button to jump straight to Episode 1 in HD.',
                  },
                  {
                    icon: Layers,
                    title: 'Telegram Batch Links + Built-in Cloud Stream',
                    desc: 'Inside any series page, stream directly online with our custom player or grab official Telegram links with one tap.',
                  },
                  {
                    icon: CheckCircle2,
                    title: 'Live Release Drops & Request Desk',
                    desc: 'Check Weekend Lineup for Sat/Sun 7 PM episodes, or tap "Request" to submit a new K-Drama/C-Drama wish.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06]"
                    >
                      <Icon className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-bold text-white">{item.title}</p>
                        <p className="text-[11px] text-zinc-400 leading-relaxed mt-0.5">{item.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* SECTION 4 & 5 GRID: Audio/Subtitles & Cast/Mini-Player */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Section 4: Multi-Audio, 15-Language Subtitles & AI Voice Dubbing */}
            <section className="rounded-2xl bg-gradient-to-b from-[#161321] to-[#0c0d14] border border-white/12 p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
                  <Headphones className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    🎧 Multi-Audio, Subtitles &amp; AI Dubbing
                  </h3>
                  <p className="text-[11px] text-zinc-400">Switch Tracks Without Losing Your Timestamp</p>
                </div>
              </div>

              <ul className="space-y-2 text-xs text-zinc-300">
                <li className="flex items-start gap-2 p-2 rounded-xl bg-white/[0.03]">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">3 Instant Audio Tracks:</strong> Switch seamlessly between{' '}
                    <span className="text-rose-300 font-semibold">🇮🇳 Hindi Dubbed</span>,{' '}
                    <span className="text-orange-300 font-semibold">🎙️ Hindi Fan Dubbed</span>, and{' '}
                    <span className="text-sky-300 font-semibold">🌏 Original / Eng Sub</span> mid-episode.
                  </span>
                </li>
                <li className="flex items-start gap-2 p-2 rounded-xl bg-white/[0.03]">
                  <Subtitles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">15-Language CC &amp; Neural AI Dub Voice:</strong> Tap{' '}
                    <span className="text-white font-semibold">CC</span> inside the player to load subtitles, upload custom `.srt/.vtt`, or toggle live AI Voice narration.
                  </span>
                </li>
                <li className="flex items-start gap-2 p-2 rounded-xl bg-white/[0.03]">
                  <Film className="w-4 h-4 text-pink-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">1-Tap Play/Pause &amp; 4K Ultra Clear:</strong> Tap the center screen once to Play/Pause, double-tap left/right edges to seek ±10s, and use the HDR / Ultra Clear boost for razor-sharp faces.
                  </span>
                </li>
              </ul>
            </section>

            {/* Section 5: Cast, Directors & Floating Mini-Player */}
            <section className="rounded-2xl bg-gradient-to-b from-[#13191d] to-[#0c0d14] border border-white/12 p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    🌟 Cast Profiles, Directors &amp; Mini-Player
                  </h3>
                  <p className="text-[11px] text-zinc-400">Deep Series Insights &amp; Multitasking</p>
                </div>
              </div>

              <ul className="space-y-2 text-xs text-zinc-300">
                <li className="flex items-start gap-2 p-2 rounded-xl bg-white/[0.03]">
                  <Users className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Interactive Cast &amp; Director Drill-Downs:</strong> Tap any actor card or <span className="text-white font-semibold">See All &gt;</span> to inspect full biographies, birth dates, debut years, and director filmographies.
                  </span>
                </li>
                <li className="flex items-start gap-2 p-2 rounded-xl bg-white/[0.03]">
                  <Minimize2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Draggable Floating Mini-Player:</strong> Minimize the active episode into a floating picture-in-picture window while you keep browsing the catalog.
                  </span>
                </li>
                <li className="flex items-start gap-2 p-2 rounded-xl bg-white/[0.03]">
                  <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Anti-Spoiler Shield:</strong> Toggle the Anti-Spoiler lock above the episode list to blur future episode titles &amp; thumbnails until you reach them.
                  </span>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
