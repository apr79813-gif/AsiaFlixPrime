import React, { useState } from 'react';
import { Search, X, Calendar, Filter, Mic } from 'lucide-react';
import { MoodFilterType } from '../types/drama';

interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedAudio: string; // 'all' | AudioType
  onSelectAudio: (audio: string) => void;
  selectedCategory: string; // 'all' | DramaCategory
  onSelectCategory: (cat: string) => void;
  selectedYear: string; // 'all' | '2026' | '2025' etc.
  onSelectYear: (year: string) => void;
  selectedStatus: string; // 'all' | DramaStatus
  onSelectStatus: (status: string) => void;
  selectedMood?: MoodFilterType;
  onSelectMood?: (mood: MoodFilterType) => void;
  onSurpriseMe?: () => void;
  totalFilteredCount: number;
  isPhoneDevice?: boolean;
  isWebPortal?: boolean;
}

const MOOD_PILLS: Array<{ id: MoodFilterType; label: string }> = [
  { id: 'all', label: '✨ All Moods' },
  { id: 'romance', label: '💖 CEO & Romance' },
  { id: 'thriller', label: '🔥 Dark Revenge & Thriller' },
  { id: 'fantasy', label: '⚔️ Fantasy & Historical' },
  { id: 'short', label: '⚡ Short Binge (≤12 Eps)' },
];

export const FilterBar: React.FC<FilterBarProps> = ({
  searchQuery,
  onSearchChange,
  selectedAudio,
  onSelectAudio,
  selectedCategory,
  onSelectCategory,
  selectedYear,
  onSelectYear,
  selectedStatus,
  onSelectStatus,
  selectedMood = 'all',
  onSelectMood,
  onSurpriseMe,
  totalFilteredCount,
  isPhoneDevice = false,
  isWebPortal = false,
}) => {
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: currentYear - 1995 + 1 }).map((_, i) => currentYear - i);
  const [isListening, setIsListening] = useState(false);

  const handleVoiceSearch = () => {
    if (typeof window === 'undefined') return;
    type SpeechRecCtor = new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onstart: (() => void) | null;
      onend: (() => void) | null;
      onerror: (() => void) | null;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      start: () => void;
    };
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) return;
    try {
      const rec = new Recognition();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onstart = () => setIsListening(true);
      rec.onend = () => setIsListening(false);
      rec.onerror = () => setIsListening(false);
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          onSearchChange(transcript.trim());
        }
      };
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const audioBtnPad = isWebPortal
    ? 'shrink-0 text-[11px] md:text-xs font-bold px-2.5 py-1 md:px-3 md:py-1.5 rounded-full whitespace-nowrap'
    : isPhoneDevice
    ? 'px-4 py-2 text-sm font-black rounded-xl'
    : 'px-3 py-1.5 text-xs font-bold rounded-xl';
  const catBtnPad = isWebPortal
    ? 'shrink-0 text-[11px] md:text-xs font-bold px-2.5 py-1 md:px-3 md:py-1.5 rounded-full whitespace-nowrap'
    : isPhoneDevice
    ? 'px-4 py-2 text-sm font-black rounded-xl'
    : 'px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-lg';

  const rowContainerClass = isWebPortal
    ? 'flex items-center md:flex-wrap md:justify-center gap-1.5 md:gap-2 overflow-x-auto md:overflow-visible no-scrollbar whitespace-nowrap px-3 md:px-0 py-1 mb-1 md:mb-2.5'
    : 'flex flex-wrap items-center justify-center gap-2 mb-3';

  return (
    <div
      className={`max-w-[1600px] mx-auto w-full ${
        isWebPortal ? 'px-0 md:px-6 lg:px-8 mb-5 md:mb-8' : 'px-4 sm:px-6 lg:px-8 mb-8'
      }`}
    >
      {/* Search Bar */}
      <div
        className={`relative mx-auto ${
          isWebPortal
            ? 'w-full max-w-2xl px-3 md:px-0 mb-2.5 md:mb-4'
            : `${isPhoneDevice ? 'max-w-3xl' : 'max-w-2xl'} mb-4 sm:mb-5`
        }`}
      >
        <div className="relative flex items-center">
          <Search
            className={`absolute ${
              isWebPortal
                ? 'left-3.5 md:left-4 w-4 h-4 md:w-5 md:h-5'
                : isPhoneDevice
                ? 'left-4 w-6 h-6'
                : 'left-4 w-5 h-5'
            } text-zinc-400 pointer-events-none`}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              isListening
                ? 'Listening... Speak drama or actor name (English / Hindi)...'
                : 'Search by drama title, actor, or tag (e.g. Rain or Shine, Lee Jun-ho)...'
            }
            className={`w-full bg-[#0b0d16]/85 backdrop-blur-2xl hover:bg-[#0e111d]/90 focus:bg-[#0f121f]/95 border border-white/[0.11] focus:border-[#ff1e56]/75 rounded-2xl text-white placeholder-zinc-500 outline-none transition-all shadow-[0_14px_40px_rgba(0,0,0,0.55)] focus:ring-2 focus:ring-[#ff1e56]/25 ${
              isWebPortal
                ? 'pl-10 pr-20 py-2.5 md:pl-12 md:py-3.5 text-xs sm:text-sm'
                : isPhoneDevice
                ? 'pl-13 pr-22 py-4 text-base font-medium'
                : 'pl-12 pr-20 py-3 sm:py-3.5 text-xs sm:text-sm'
            }`}
          />
          <div className="absolute right-2.5 md:right-3 flex items-center gap-1">
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Clear search"
              >
                <X className={isPhoneDevice && !isWebPortal ? 'w-5 h-5' : 'w-4 h-4'} />
              </button>
            )}
            <button
              type="button"
              onClick={handleVoiceSearch}
              title="1-Tap Voice Search (Hindi / English)"
              aria-label="Voice Search"
              className={`p-1.5 md:p-2 rounded-xl transition-all cursor-pointer ${
                isListening
                  ? 'bg-[#e50914] text-white animate-pulse shadow-[0_0_16px_rgba(229,9,20,0.8)]'
                  : 'bg-white/[0.07] hover:bg-[#e50914] text-zinc-300 hover:text-white'
              }`}
            >
              <Mic className={isPhoneDevice && !isWebPortal ? 'w-5 h-5' : 'w-4 h-4'} />
            </button>
          </div>
        </div>
      </div>

      {/* Row 1: Audio Category Focus */}
      <div className={rowContainerClass}>
        <span
          className={`text-zinc-500 font-bold uppercase tracking-wider mr-1 ${
            isWebPortal ? 'hidden md:inline text-xs' : isPhoneDevice ? 'text-sm inline' : 'text-xs hidden sm:inline'
          }`}
        >
          Audio Track:
        </span>
        <button
          onClick={() => onSelectAudio('all')}
          className={`${audioBtnPad} transition-all cursor-pointer ${
            selectedAudio === 'all'
              ? 'bg-[#e50914] text-white shadow-[0_0_15px_rgba(229,9,20,0.5)]'
              : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.08]'
          }`}
        >
          All Audios
        </button>
        <button
          onClick={() => onSelectAudio('Hindi Dubbed')}
          className={`${audioBtnPad} flex items-center gap-1.5 transition-all cursor-pointer ${
            selectedAudio === 'Hindi Dubbed'
              ? 'bg-[#e50914] text-white shadow-[0_0_15px_rgba(229,9,20,0.5)]'
              : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.08]'
          }`}
        >
          <span>🔊</span> Hindi Dubbed
        </button>
        <button
          onClick={() => onSelectAudio(selectedAudio === 'Hindi Fan Dubbed' || selectedAudio === 'Fan Dubbed' ? 'all' : 'Hindi Fan Dubbed')}
          className={`${audioBtnPad} flex items-center gap-1.5 transition-all cursor-pointer ${
            selectedAudio === 'Hindi Fan Dubbed' || selectedAudio === 'Fan Dubbed'
              ? 'bg-[#e50914] text-white shadow-[0_0_15px_rgba(229,9,20,0.5)]'
              : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.08]'
          }`}
        >
          <span>🎙️</span> Hindi Fan Dubbed
        </button>
        <button
          onClick={() => onSelectAudio('Original / Eng Sub')}
          className={`${audioBtnPad} flex items-center gap-1.5 transition-all cursor-pointer ${
            selectedAudio === 'Original / Eng Sub'
              ? 'bg-[#e50914] text-white shadow-[0_0_15px_rgba(229,9,20,0.5)]'
              : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.08]'
          }`}
        >
          <span>💬</span> Original / Eng Sub
        </button>
      </div>

      {/* Row 2: Mood & Trope Quick-Filter Pills + Surprise Me */}
      {(onSelectMood || onSurpriseMe) && (
        <div className={rowContainerClass}>
          {onSelectMood &&
            MOOD_PILLS.map((mood) => {
              const active = selectedMood === mood.id;
              return (
                <button
                  key={mood.id}
                  onClick={() => onSelectMood(active && mood.id !== 'all' ? 'all' : mood.id)}
                  className={`${audioBtnPad} transition-all cursor-pointer border ${
                    active
                      ? 'bg-gradient-to-r from-[#e50914]/90 to-amber-500/90 text-white border-amber-300/60 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                      : 'bg-white/[0.03] hover:bg-white/[0.08] text-zinc-300 border-white/[0.08]'
                  }`}
                >
                  {mood.label}
                </button>
              );
            })}

          {onSurpriseMe && (
            <button
              onClick={onSurpriseMe}
              className={`${
                isWebPortal
                  ? 'shrink-0 text-[11px] md:text-xs font-bold px-2.5 py-1 md:px-4 md:py-1.5 rounded-full whitespace-nowrap'
                  : 'px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap'
              } bg-white/[0.06] hover:bg-white/[0.12] text-gray-200 hover:text-white transition-all cursor-pointer border border-white/10 backdrop-blur-md`}
              title="Spin the Drama Roulette & Watch a Top-Rated Pick!"
            >
              🎲 Surprise Me
            </button>
          )}
        </div>
      )}

      {/* Row 3: Origin / Format Chips + Dropdowns */}
      <div
        className={
          isWebPortal
            ? 'flex items-center md:flex-wrap md:justify-center gap-1.5 md:gap-2 overflow-x-auto md:overflow-visible no-scrollbar whitespace-nowrap px-3 md:px-0 py-1'
            : 'flex flex-wrap items-center justify-center gap-2'
        }
      >
        <button
          onClick={() => onSelectCategory('all')}
          className={`${catBtnPad} transition-all cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-white/20 text-white border border-white/30'
              : 'bg-white/[0.02] hover:bg-white/[0.06] text-zinc-400 border border-white/[0.06]'
          }`}
        >
          All ({totalFilteredCount})
        </button>
        <button
          onClick={() => onSelectCategory('K-Drama')}
          className={`${catBtnPad} transition-all cursor-pointer ${
            selectedCategory === 'K-Drama'
              ? 'bg-white/20 text-white border border-white/30'
              : 'bg-white/[0.02] hover:bg-white/[0.06] text-zinc-400 border border-white/[0.06]'
          }`}
        >
          🇰🇷 K-Drama
        </button>
        <button
          onClick={() => onSelectCategory('C-Drama')}
          className={`${catBtnPad} transition-all cursor-pointer ${
            selectedCategory === 'C-Drama'
              ? 'bg-white/20 text-white border border-white/30'
              : 'bg-white/[0.02] hover:bg-white/[0.06] text-zinc-400 border border-white/[0.06]'
          }`}
        >
          🇨🇳 C-Drama
        </button>
        <button
          onClick={() => onSelectCategory('Anime')}
          className={`${catBtnPad} transition-all cursor-pointer ${
            selectedCategory === 'Anime'
              ? 'bg-gradient-to-r from-violet-600/80 to-cyan-500/80 text-white border border-violet-300/60 shadow-[0_0_14px_rgba(139,92,246,0.45)]'
              : 'bg-violet-500/10 hover:bg-violet-500/20 text-violet-200 border border-violet-400/25'
          }`}
        >
          ⚡ Anime
        </button>
        <button
          onClick={() => onSelectCategory('Asian Movies')}
          className={`${catBtnPad} transition-all cursor-pointer ${
            selectedCategory === 'Asian Movies'
              ? 'bg-white/20 text-white border border-white/30'
              : 'bg-white/[0.02] hover:bg-white/[0.06] text-zinc-400 border border-white/[0.06]'
          }`}
        >
          🎬 Movies
        </button>
        <button
          onClick={() => onSelectCategory('Hollywood / Bollywood')}
          className={`${catBtnPad} transition-all cursor-pointer ${
            selectedCategory === 'Hollywood / Bollywood'
              ? 'bg-white/20 text-white border border-white/30'
              : 'bg-white/[0.02] hover:bg-white/[0.06] text-zinc-400 border border-white/[0.06]'
          }`}
        >
          🍿 Holly/Bolly
        </button>
        <button
          onClick={() => onSelectCategory('Other Series')}
          className={`${catBtnPad} transition-all cursor-pointer ${
            selectedCategory === 'Other Series' || selectedCategory === 'J-Drama'
              ? 'bg-white/20 text-white border border-white/30'
              : 'bg-white/[0.02] hover:bg-white/[0.06] text-zinc-400 border border-white/[0.06]'
          }`}
        >
          🌐 Other Series
        </button>
        <button
          onClick={() => onSelectStatus(selectedStatus === 'Coming Soon' ? 'all' : 'Coming Soon')}
          className={`${catBtnPad} transition-all cursor-pointer ${
            selectedStatus === 'Coming Soon'
              ? 'bg-amber-500 text-black font-black border border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.5)]'
              : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/20'
          }`}
        >
          ⏳ Coming Soon
        </button>

        {/* Release Year Dropdown */}
        <div className="flex items-center gap-1 shrink-0">
          <Calendar className={`text-zinc-400 ${isWebPortal ? 'hidden md:block w-3.5 h-3.5' : isPhoneDevice ? 'w-4 h-4 block' : 'w-3.5 h-3.5 hidden sm:block'}`} />
          <select
            value={selectedYear}
            onChange={(e) => onSelectYear(e.target.value)}
            className={`bg-[#0b0d16]/90 backdrop-blur-xl border border-white/[0.11] hover:border-white/25 text-white outline-none cursor-pointer focus:border-[#ff1e56]/75 shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-colors ${
              isWebPortal
                ? 'text-[11px] md:text-xs font-bold rounded-full px-2.5 py-1 md:px-3 md:py-1'
                : isPhoneDevice
                ? 'text-sm font-black rounded-xl px-3 py-2'
                : 'text-xs font-bold rounded-lg px-2 py-1'
            }`}
          >
            <option value="all">Year ▾</option>
            {years.map((y) => (
              <option key={y} value={y.toString()}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {/* Status Dropdown */}
        <div className="flex items-center gap-1 shrink-0">
          <Filter className={`text-zinc-400 ${isWebPortal ? 'hidden md:block w-3.5 h-3.5' : isPhoneDevice ? 'w-4 h-4 block' : 'w-3.5 h-3.5 hidden sm:block'}`} />
          <select
            value={selectedStatus}
            onChange={(e) => onSelectStatus(e.target.value)}
            className={`bg-[#0b0d16]/90 backdrop-blur-xl border border-white/[0.11] hover:border-white/25 text-white outline-none cursor-pointer focus:border-[#ff1e56]/75 shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-colors ${
              isWebPortal
                ? 'text-[11px] md:text-xs font-bold rounded-full px-2.5 py-1 md:px-3 md:py-1'
                : isPhoneDevice
                ? 'text-sm font-black rounded-xl px-3 py-2'
                : 'text-xs font-bold rounded-lg px-2 py-1'
            }`}
          >
            <option value="all">Status ▾</option>
            <option value="Now Streaming (Ongoing)">Ongoing</option>
            <option value="Completed (Full Series)">Completed</option>
            <option value="Coming Soon">Coming Soon</option>
          </select>
        </div>
      </div>
    </div>
  );
};
