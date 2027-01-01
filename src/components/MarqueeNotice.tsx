import React from 'react';
import { Radio } from 'lucide-react';

interface MarqueeNoticeProps {
  noticeText: string;
  isLiveSynced?: boolean;
}

export const MarqueeNotice: React.FC<MarqueeNoticeProps> = ({ noticeText, isLiveSynced = true }) => {
  return (
    <div className="relative z-40 bg-black border-b border-white/10 text-[11px] font-bold py-1 px-2.5 sm:px-4 overflow-hidden flex items-center">
      <div className="flex items-center gap-1 bg-[#e50914] text-white font-black text-[9px] tracking-wider uppercase px-1.5 py-0.5 rounded shrink-0 mr-2">
        <Radio className="w-2.5 h-2.5 animate-pulse" />
        <span>Live</span>
      </div>

      <div className="overflow-hidden flex-1 relative whitespace-nowrap">
        <div className="animate-marquee inline-flex gap-10 text-zinc-200 font-semibold text-[11px]">
          <span className="flex items-center gap-1.5">
            <strong className="text-white">Weekend Mega Lineup Active!</strong> New Hindi Dubbed Episodes Sat & Sun 7:00 PM IST • 100% Free VIP Network
          </span>
          <span className="flex items-center gap-1.5">
            {noticeText || 'Direct 1080p FHD streaming & Crystal Hindi Dubbed tracks.'}
          </span>
          <span className="flex items-center gap-1.5">
            All episodes synced live to AsiaFlix Prime • Zero token links!
          </span>
        </div>
      </div>

      {isLiveSynced && (
        <div className="hidden sm:flex items-center gap-1.5 text-zinc-300 text-[10px] font-bold shrink-0 ml-2 pl-2 border-l border-white/10">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-emerald-400">Live Sync</span>
        </div>
      )}
    </div>
  );
};
