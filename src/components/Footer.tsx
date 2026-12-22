import React, { useState } from 'react';
import { Send, Headphones, Film, Copy, Check, Globe, Instagram, Facebook, Youtube } from 'lucide-react';
interface SocialLinksConfig {
  instagram?: string;
  facebook?: string;
  youtube?: string;
}

interface FooterProps {
  onOpenSupport: () => void;
  onOpenRequest: () => void;
  onOpenAdmin?: () => void;
  socialLinks?: SocialLinksConfig;
}

export const Footer: React.FC<FooterProps> = ({ onOpenSupport, onOpenRequest, socialLinks }) => {
  const currentYear = new Date().getFullYear();
  const [copied, setCopied] = useState(false);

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
          {socialLinks?.instagram && (
            <a
              href={socialLinks.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="text-pink-300 hover:text-amber-300 transition-colors flex items-center gap-1.5"
            >
              <Instagram className="w-4 h-4 text-fuchsia-400" />
              <span>Instagram</span>
            </a>
          )}
          {socialLinks?.facebook && (
            <a
              href={socialLinks.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-300 hover:text-sky-200 transition-colors flex items-center gap-1.5"
            >
              <Facebook className="w-4 h-4 text-sky-400" />
              <span>Facebook</span>
            </a>
          )}
          {socialLinks?.youtube && (
            <a
              href={socialLinks.youtube}
              target="_blank"
              rel="noopener noreferrer"
              className="text-red-300 hover:text-red-200 transition-colors flex items-center gap-1.5"
            >
              <Youtube className="w-4 h-4 text-[#e50914]" />
              <span>YouTube</span>
            </a>
          )}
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
