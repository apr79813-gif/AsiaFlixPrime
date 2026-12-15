import React, { useState } from 'react';
import { Send, Headphones, Film, Copy, Check, Globe } from 'lucide-react';
import {
  DEFAULT_PARTNER_TELEGRAM_CHANNELS,
  PartnerTelegramChannel,
  sanitizeHttpUrl,
} from '../services/supabaseService';

interface FooterProps {
  onOpenSupport: () => void;
  onOpenRequest: () => void;
  onOpenAdmin?: () => void;
  partnerChannels?: PartnerTelegramChannel[];
}

export const Footer: React.FC<FooterProps> = ({ onOpenSupport, onOpenRequest, partnerChannels }) => {
  const currentYear = new Date().getFullYear();
  const [copied, setCopied] = useState(false);

  const activePartnerChannels = (
    Array.isArray(partnerChannels) ? partnerChannels : DEFAULT_PARTNER_TELEGRAM_CHANNELS
  ).filter((ch) => ch.active !== false && Boolean(sanitizeHttpUrl(ch.url)));

  const handleCopyInvite = () => {
    navigator.clipboard.writeText('https://asiaflixprime.pages.dev/');
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <footer className="border-t border-white/[0.08] bg-[#06070a] text-zinc-400 py-12 relative z-30 pb-20 sm:pb-12 w-full">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 w-full flex flex-col items-center text-center space-y-6">
        {/* Brand */}
        <a
          href="https://asiaflixprime.pages.dev/"
          className="flex items-center gap-2 text-white font-black text-xl tracking-tight hover:text-red-400 transition-colors"
        >
          <span className="text-[#e50914]">▶</span>
          <span>AsiaFlix Prime</span>
          <span className="text-zinc-500 text-xs font-semibold">VIP NETWORK 🐰</span>
        </a>

        <p className="text-xs sm:text-sm text-zinc-500 max-w-2xl leading-relaxed">
          Non-commercial private community aggregator. All dramas and blockbuster movies are archived on encrypted cloud networks for fair-use streaming in clean Hindi Audio & 1080p FHD.
        </p>

        {/* Horizontal Links Row */}
        <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-8 text-xs sm:text-sm font-bold text-zinc-300">
          <button onClick={onOpenSupport} className="hover:text-[#e50914] transition-colors flex items-center gap-1.5 cursor-pointer">
            <Headphones className="w-4 h-4" />
            <span>Support & Help Desk</span>
          </button>
          <button onClick={onOpenRequest} className="hover:text-[#e50914] transition-colors flex items-center gap-1.5 cursor-pointer">
            <Film className="w-4 h-4" />
            <span>Request Drama</span>
          </button>
          <a
            href="https://t.me/asiaflixprimeofficial"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#e50914] transition-colors flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            <span>Official Telegram Channel</span>
          </a>
          <a
            href="https://t.me/+grgdiwbNL6owZWE1"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-amber-400 transition-colors flex items-center gap-1.5"
          >
            <Send className="w-4 h-4 text-amber-400" />
            <span>Backup / VIP Group</span>
          </a>
          <button
            onClick={handleCopyInvite}
            className="hover:text-emerald-400 transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Copy Official Portal Invite Link"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Invite Copied!' : 'Copy Invite Link'}</span>
          </button>
          <a
            href="https://asiaflixprime.pages.dev/"
            className="hover:text-sky-400 transition-colors flex items-center gap-1.5 text-zinc-400"
          >
            <Globe className="w-4 h-4" />
            <span>asiaflixprime.pages.dev</span>
          </a>
        </div>

        {activePartnerChannels.length > 0 && (
          <div className="w-full max-w-3xl rounded-2xl bg-white/[0.03] border border-amber-400/20 px-4 py-3 space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-amber-300">
              🤝 Official Partner Channels
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {activePartnerChannels.map((ch) => {
                const safeHref = sanitizeHttpUrl(ch.url);
                if (!safeHref) return null;
                return (
                  <a
                    key={ch.id}
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/40 hover:bg-amber-500/15 border border-white/10 hover:border-amber-400/45 text-xs font-bold text-zinc-200 hover:text-amber-200 transition-all"
                  >
                    <Send className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>{ch.name}</span>
                    <span className="text-[10px] font-mono text-amber-300/80">{ch.handle}</span>
                  </a>
                );
              })}
            </div>
          </div>
        )}

        <div className="text-xs text-zinc-500 pt-4 border-t border-white/5 w-full flex flex-row items-center justify-between gap-3">
          <span>© {currentYear} AsiaFlix Prime Network · All Rights Reserved</span>
          <div className="flex items-center gap-3">
            <span>Crafted with Sakura Drift & VIP High-Speed Streams 🌸</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
