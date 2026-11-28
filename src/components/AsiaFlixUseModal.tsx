import React, { useState, useEffect, useRef } from 'react';
import Hls from 'hls.js';
import {
  X,
  Play,
  BookOpen,
  Smartphone,
  Globe,
  Headphones,
  Users,
  Sparkles,
  CheckCircle2,
  Captions,
  PictureInPicture2,
  Download,
  Loader2,
  Film,
} from 'lucide-react';
import { AsiaFlixUseGuideItem } from '../types/drama';
import {
  resolveUniversalVideoSource,
  resolveArchiveOrgMultiQualityStreams,
  resolveOkRuOrVkNativeStream,
  extractOkRuVideoId,
} from '../services/vipPlayerHelper';

interface AsiaFlixUseModalProps {
  isOpen: boolean;
  onClose: () => void;
  guides: AsiaFlixUseGuideItem[];
  onOpenInstallApp?: () => void;
}

export const AsiaFlixUseModal: React.FC<AsiaFlixUseModalProps> = ({
  isOpen,
  onClose,
  guides,
  onOpenInstallApp,
}) => {
  const [activeTab, setActiveTab] = useState<'tutorials' | 'app' | 'website' | 'audio' | 'tips'>(
    guides.length > 0 ? 'tutorials' : 'app'
  );
  const [selectedGuideId, setSelectedGuideId] = useState<string>(() => guides[0]?.id || '');
  const [resolvedStream, setResolvedStream] = useState<{
    mode: 'loading' | 'video' | 'hls' | 'iframe' | 'okru_masked_iframe';
    src: string;
  }>({ mode: 'loading', src: '' });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (guides.length > 0 && !guides.some((g) => g.id === selectedGuideId)) {
      setSelectedGuideId(guides[0].id);
      setActiveTab('tutorials');
    } else if (guides.length === 0 && activeTab === 'tutorials') {
      setActiveTab('app');
    }
  }, [isOpen, guides, selectedGuideId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const activeGuide = guides.find((g) => g.id === selectedGuideId) || guides[0] || null;

  useEffect(() => {
    if (!isOpen || !activeGuide?.videoUrl) {
      setResolvedStream({ mode: 'loading', src: '' });
      return;
    }

    let cancelled = false;
    const rawUrl = activeGuide.videoUrl.trim();
    const resolved = resolveUniversalVideoSource(rawUrl, 0);

    if (resolved.asyncProvider) {
      const meta = resolved.asyncProvider;
      setResolvedStream({ mode: 'loading', src: '' });

      if (meta.provider === 'archive') {
        void resolveArchiveOrgMultiQualityStreams(meta.id).then((list) => {
          if (cancelled) return;
          const best = list[0]?.proxiedUrl || list[0]?.url;
          if (best) {
            setResolvedStream({
              mode: /\.m3u8(\?|$)/i.test(best) ? 'hls' : 'video',
              src: best,
            });
          } else {
            setResolvedStream({
              mode: 'iframe',
              src: `https://archive.org/embed/${meta.id}`,
            });
          }
        });
      } else {
        void resolveOkRuOrVkNativeStream(meta.rawUrl).then((res) => {
          if (cancelled) return;
          if (res.ok && (res.streams.length > 0 || res.proxiedHlsUrl)) {
            const best = res.streams[0]?.proxiedUrl || res.proxiedHlsUrl || '';
            const isHls =
              Boolean(best) &&
              (/\.m3u8(\?|$)/i.test(best) || best.toLowerCase().includes('.m3u8'));
            setResolvedStream({
              mode: isHls ? 'hls' : 'video',
              src: best,
            });
          } else {
            const okId = extractOkRuVideoId(meta.rawUrl);
            if (okId) {
              setResolvedStream({
                mode: 'okru_masked_iframe',
                src: `https://ok.ru/videoembed/${okId}?autoplay=1&hd=1`,
              });
            } else {
              setResolvedStream({ mode: 'iframe', src: meta.rawUrl });
            }
          }
        });
      }
      return () => {
        cancelled = true;
      };
    }

    if (resolved.type === 'video' && resolved.src) {
      const isHls = /\.m3u8(\?|$)/i.test(resolved.src);
      setResolvedStream({ mode: isHls ? 'hls' : 'video', src: resolved.src });
    } else {
      const okId = extractOkRuVideoId(rawUrl);
      if (okId) {
        setResolvedStream({
          mode: 'okru_masked_iframe',
          src: `https://ok.ru/videoembed/${okId}?autoplay=1&hd=1`,
        });
      } else {
        setResolvedStream({ mode: 'iframe', src: resolved.src || rawUrl });
      }
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeGuide?.id, activeGuide?.videoUrl]);

  useEffect(() => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    const vid = videoRef.current;
    if (!vid || resolvedStream.mode !== 'hls' || !resolvedStream.src) return;

    if (Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
      hlsRef.current = hls;
      hls.loadSource(resolvedStream.src);
      hls.attachMedia(vid);
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (data.fatal && activeGuide?.videoUrl) {
          const okId = extractOkRuVideoId(activeGuide.videoUrl);
          if (okId) {
            setResolvedStream({
              mode: 'okru_masked_iframe',
              src: `https://ok.ru/videoembed/${okId}?autoplay=1&hd=1`,
            });
          }
        }
      });
      return () => {
        hls.destroy();
        if (hlsRef.current === hls) hlsRef.current = null;
      };
    } else if (vid.canPlayType('application/vnd.apple.mpegurl')) {
      vid.src = resolvedStream.src;
    }
  }, [resolvedStream.mode, resolvedStream.src, activeGuide?.videoUrl]);

  if (!isOpen) return null;

  const sections = [
    ...(guides.length > 0
      ? [{ id: 'tutorials' as const, label: '🎬 Video Tutorials', short: 'Videos' }]
      : []),
    { id: 'app' as const, label: '📱 Official App', short: 'App Guide' },
    { id: 'website' as const, label: '🌐 Website Guide', short: 'Website' },
    { id: 'audio' as const, label: '🎧 Audio & Subs', short: 'Audio/CC' },
    { id: 'tips' as const, label: '🌟 Cast & Mini-Player', short: 'Pro Tips' },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[85] bg-black/85 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="AsiaFlix Use Interactive Guide"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] bg-gradient-to-b from-[#121420] to-[#08090f] border border-white/15 rounded-3xl shadow-[0_25px_80px_rgba(0,0,0,0.95)] overflow-hidden flex flex-col text-white"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-4 bg-[#161928]/95 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#e50914] to-[#ff1e56] flex items-center justify-center shadow-[0_0_20px_rgba(229,9,20,0.45)] shrink-0">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-black text-white truncate">
                📘 AsiaFlix Use — Complete Guide
              </h2>
              <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                HD tutorial walkthroughs, app install steps, multi-audio &amp; AI voice subtitles
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close AsiaFlix Use Guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#0c0d15] border-b border-white/10 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          {sections.map((sec) => {
            const active = activeTab === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveTab(sec.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap border transition-all cursor-pointer shrink-0 ${
                  active
                    ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-red-400/50 shadow-[0_0_16px_rgba(229,9,20,0.4)]'
                    : 'bg-white/[0.05] hover:bg-white/10 text-zinc-300 border-white/10'
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* SECTION 1: VIDEO TUTORIALS FROM GOOGLE SHEETS */}
          {activeTab === 'tutorials' && guides.length > 0 && activeGuide && (
            <div className="space-y-4">
              {/* Selector Pills if multiple guide videos exist */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {guides.map((g, idx) => {
                  const selected = g.id === activeGuide.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setSelectedGuideId(g.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                        selected
                          ? 'bg-[#e50914] text-white border-red-400/60 shadow-[0_0_14px_rgba(229,9,20,0.45)]'
                          : 'bg-white/[0.05] hover:bg-white/10 text-zinc-300 border-white/10'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {idx + 1}. {g.title}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Clean Watermark-Free Tutorial HD Player */}
              <div className="rounded-2xl overflow-hidden border border-white/15 bg-black shadow-2xl">
                <div className="px-4 py-2.5 bg-[#121422] border-b border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Film className="w-4 h-4 text-[#e50914] shrink-0" />
                    <span className="text-xs sm:text-sm font-black text-white truncate">
                      {activeGuide.title}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 text-[10px] font-black shrink-0">
                    HD WALKTHROUGH
                  </span>
                </div>

                <div className="relative aspect-video w-full bg-black overflow-hidden flex items-center justify-center">
                  {resolvedStream.mode === 'loading' ? (
                    <div className="flex flex-col items-center gap-2 text-zinc-300">
                      <Loader2 className="w-8 h-8 animate-spin text-[#e50914]" />
                      <span className="text-xs font-bold">Loading HD Walkthrough...</span>
                    </div>
                  ) : resolvedStream.mode === 'okru_masked_iframe' ? (
                    <div className="w-full h-full overflow-hidden relative bg-black">
                      <iframe
                        key={resolvedStream.src}
                        src={resolvedStream.src}
                        title={activeGuide.title}
                        style={{ transform: 'scale(1.16)', transformOrigin: 'center center' }}
                        className="w-full h-full border-0 bg-black"
                        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                        allowFullScreen
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  ) : resolvedStream.mode === 'iframe' ? (
                    <iframe
                      key={resolvedStream.src}
                      src={resolvedStream.src}
                      title={activeGuide.title}
                      className="w-full h-full border-0 bg-black"
                      allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  ) : (
                    <video
                      ref={videoRef}
                      key={resolvedStream.src}
                      src={resolvedStream.mode === 'hls' ? undefined : resolvedStream.src}
                      controls
                      autoPlay
                      playsInline
                      className="w-full h-full object-contain bg-black"
                      onError={() => {
                        const okId = extractOkRuVideoId(activeGuide.videoUrl);
                        if (okId) {
                          setResolvedStream({
                            mode: 'okru_masked_iframe',
                            src: `https://ok.ru/videoembed/${okId}?autoplay=1&hd=1`,
                          });
                        }
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: OFFICIAL APP GUIDE */}
          {activeTab === 'app' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-gradient-to-r from-[#e50914]/15 via-[#ff1e56]/10 to-amber-500/10 border border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-[#ff2b54]" />
                    <span>Install &amp; Use the Official AsiaFlix Prime App</span>
                  </h3>
                  <p className="text-xs text-zinc-300">
                    Unlock Vertical Short Clips, Offline Downloads Vault, Resume Bar &amp; VIP Member Profile.
                  </p>
                </div>
                {onOpenInstallApp && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenInstallApp();
                    }}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:from-red-600 hover:to-pink-500 text-white text-xs font-black shadow-lg shrink-0 cursor-pointer"
                  >
                    📲 Install App Now
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    step: 'Step 1',
                    title: 'Install with One Tap',
                    desc: 'Open AsiaFlix Prime in Chrome/Safari and tap "Install App" from the top header (or Share → Add to Home Screen on iOS).',
                    badge: 'Instant WebAPK',
                  },
                  {
                    step: 'Step 2',
                    title: 'Full-Screen App Feed & Bottom Bar',
                    desc: 'Launch from your home screen for distraction-free 16:9 hero banners, Continue Watching bar, and quick Home, Clips, Search, My List & Profile tabs.',
                    badge: 'App Exclusive',
                  },
                  {
                    step: 'Step 3',
                    title: 'Swipe Vertical Short Clips',
                    desc: 'Inside the installed app, tap the Clips tab to swipe highlight reels and jump straight into that exact episode timestamp.',
                    badge: 'DRM Protected',
                  },
                  {
                    step: 'Step 4',
                    title: 'Offline Downloads & Profile',
                    desc: 'Save episodes to your device Offline Vault to watch anywhere without internet, and track binge hours inside your VIP Profile.',
                    badge: 'Zero Buffering',
                  },
                ].map((card) => (
                  <div
                    key={card.step}
                    className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#e50914]/20 text-red-300 border border-red-500/35 text-[11px] font-black">
                        {card.step}
                      </span>
                      <span className="text-[10px] font-bold text-amber-300">{card.badge}</span>
                    </div>
                    <h4 className="text-sm font-black text-white">{card.title}</h4>
                    <p className="text-xs text-zinc-300 leading-relaxed">{card.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SECTION 3: WEBSITE STREAMING GUIDE */}
          {activeTab === 'website' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-1">
                <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-sky-400" />
                  <span>Streaming on Browser Website (Desktop &amp; Mobile)</span>
                </h3>
                <p className="text-xs text-zinc-300">
                  Instant streaming directly in your browser with zero sign-up barriers.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    step: '1. Browse & Filter',
                    desc: 'Use the Search modal or filter bar to sort by Hindi Dubbed, Fan Dubbed, Original Audio, K-Drama, C-Drama, Movies, or Mood.',
                  },
                  {
                    step: '2. Stream HD or Telegram',
                    desc: 'Open any drama page, pick your preferred audio track, and tap "Play Episode" for 1080p HD streaming or use Telegram backup links.',
                  },
                  {
                    step: '3. Smart Controls',
                    desc: 'Tap once on the player to Play/Pause, double-tap left/right edges for -10s / +10s seek, or use Skip Intro (+85s) below the frame.',
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2"
                  >
                    <div className="flex items-center gap-2 text-emerald-300 text-xs font-black">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{item.step}</span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SECTION 4: MULTI-AUDIO, 15 SUBTITLES & AI VOICE DUBBING */}
          {activeTab === 'audio' && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Headphones className="w-4 h-4 text-[#ff2a85]" />
                  <span>Seamless Multi-Audio Track Switching</span>
                </h3>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Switch seamlessly between Official Hindi Dubbed, Hindi Fan Dubbed, and Original Korean/Chinese/Japanese audio tracks mid-episode without losing your timestamp. Use the Lip-Sync (+/- 0.5s) control inside the Audio menu whenever needed.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Captions className="w-4 h-4 text-cyan-400" />
                  <span>15 Auto-Translated Subtitles + AI Caption Voice Dub</span>
                </h3>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Tap the Captions (CC) button inside the video player to choose Hindi, English, Korean, Urdu, Bengali, Tamil, Telugu, Marathi, and 7+ regional languages. Enable "Caption Voice Dub" to automatically duck original dialogue and narrate subtitles in BGM-preserving mode.
                </p>
              </div>
            </div>
          )}

          {/* SECTION 5: CAST, DIRECTORS & MINI-PLAYER PRO TIPS */}
          {activeTab === 'tips' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-400" />
                  <span>Explore Cast, Crew &amp; Directors</span>
                </h4>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Scroll any drama page to view actor portrait cards and the Director spotlight. Tap any actor or director to open their full Biography, Key Facts, and clickable AsiaFlix Filmography.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <PictureInPicture2 className="w-4 h-4 text-emerald-400" />
                  <span>Floating Mini-Player &amp; Scene Vault</span>
                </h4>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Open the VIP Studio Deck below the player to launch the draggable Mini-Player while browsing other dramas, set A–B scene loops, or save favorite timestamps.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-pink-400" />
                  <span>1080p Ultra Clarity &amp; Anti-Spoiler</span>
                </h4>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Toggle Auto HDR in Quality Settings for richer color contrast, and turn on Anti-Spoiler Shield above episode lists to blur titles of episodes you have not watched yet.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <Download className="w-4 h-4 text-sky-400" />
                  <span>Share Episode &amp; Watch Party Links</span>
                </h4>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Copy direct episode deep-links or start a Watch Party room from VIP Studio Deck so friends land on the exact episode, audio track, and timestamp.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
