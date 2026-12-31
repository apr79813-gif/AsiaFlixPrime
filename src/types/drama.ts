export type AudioType = 'Hindi Dubbed' | 'Hindi Fan Dubbed' | 'Fan Dubbed' | 'Original / Eng Sub';

export type VideoStreamProvider =
  | 'voe'
  | 'okru'
  | 'vk'
  | 'archive'
  | 'telegram'
  | 'direct'
  | 'iframe';

export type MoodFilterType = 'all' | 'romance' | 'thriller' | 'fantasy' | 'short';

export interface SubtitleTrack {
  label: string;
  url: string;
}

export interface SubtitleTrackItem {
  code: string;
  label: string;
  langTag: string;
  url: string;
}

export type DramaCategory = 
  | 'K-Drama' 
  | 'C-Drama' 
  | 'Anime'
  | 'Asian Movies' 
  | 'Hollywood / Bollywood' 
  | 'Other Series'
  | 'J-Drama'
  | 'Sci-Fi Series';

export type DramaStatus = 'Now Streaming (Ongoing)' | 'Completed (Full Series)' | 'Coming Soon';

export interface DownloadQualityLinks {
  q480?: string;
  q720?: string;
  q1080?: string;
}

export interface EpisodeItem {
  id: string;
  episodeNumber: number | string;
  title: string;
  audio: AudioType;
  telegramUrl: string;
  streamLink?: string;
  pixelDrainUrl?: string;
  teraBoxUrl?: string;
  fileNextUrl?: string;
  hindiFanDubStreamLink?: string;
  engSubStreamLink?: string;
  hindiCustomAudioLink?: string;
  fanDubCustomAudioLink?: string;
  fanDubAudioMode?: 'full' | 'voice_only';
  origCustomAudioLink?: string;
  downloadLinks?: DownloadQualityLinks;
  subtitles?: Record<string, SubtitleTrackItem>;
  subtitleLink?: string;
  subtitleTracks?: SubtitleTrack[];
  duration?: string;
  quality?: string;
  thumbnailUrl?: string;
  seasonNumber?: number;
  isMerged?: boolean;
  format?: 'single' | 'batch' | 'merged' | 'movie';
  addedAt?: number;
}

export interface MusicVideoItem {
  id: string;
  index: number;
  dramaId: string;
  dramaTitle: string;
  songTitle: string;
  streamUrl: string;
  audioUrl?: string;
  thumbnailUrl?: string;
  subtitleUrl?: string;
  subtitleText?: string;
  cast?: string[];
  director?: string;
  category?: DramaCategory | string;
  subCategory?: string;
  releaseYear?: number;
}

export interface ClipItem {
  id: string;
  dramaId: string;
  title: string;
  label?: string;
  episodeNumber?: number;
  streamUrl: string;
  externalAudioUrl?: string;
  poster: string;
  backdrop: string;
  thumbnailUrl?: string;
  startTime?: number;
  endTime?: number;
  scenes?: Array<{ start: number; duration: number; hook?: string }>;
  audio?: AudioType;
  sourceType: 'sheet' | 'auto';
  category: DramaCategory;
  tags: string[];
  synopsis: string;
  telegramUrl?: string;
}

export interface VipProfile {
  id: string;
  name: string;
  username?: string;
  contact: string;
  pinOrPassword?: string;
  avatar: string;
  dob?: string;
  coverBannerUrl?: string;
  defaultAudio: AudioType;
  preferredSubLang?: string;
  autoPlayNext?: boolean;
  autoSkipIntro?: boolean;
  dataSaverDefault?: boolean;
  isDemo?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface DramaSeasonItem {
  seasonNumber: number;
  label: string;
  title?: string;
  releaseYear?: number;
  poster?: string;
  backdrop?: string;
  heroBanner?: string;
  heroBanner2?: string;
  groupPostUrl?: string;
  groupPostImage?: string;
  thumbnailUrl?: string;
  synopsis?: string;
  totalEpisodes?: number;
  statusText?: string;
  details?: string;
  schedule?: string;
  telegramUrl?: string;
  episodes: EpisodeItem[];
}

export interface DramaItem {
  id: string;
  title: string;
  originalTitle?: string;
  category: DramaCategory;
  releaseYear: number;
  streamAddedAt?: number;
  status: DramaStatus;
  rating: number; // e.g. 9.3
  poster: string;
  backdrop: string;
  heroBanner?: string;
  heroBanner2?: string;
  groupPostUrl?: string;
  groupPostImage?: string;
  seasonNumber?: number;
  seasons?: DramaSeasonItem[];
  director?: string;
  thumbnailUrl?: string;
  episodeThumbnails?: Record<number, string>;
  subtitles?: Record<string, SubtitleTrackItem>;
  subtitleLink?: string;
  subtitleTracks?: SubtitleTrack[];
  synopsis: string;
  cast: string[];
  tags: string[];
  scheduleInfo: string; // fallback string
  availableAudios: AudioType[];
  defaultAudio: AudioType;
  isFeatured?: boolean;
  isTrending?: boolean;
  isSpotlight?: boolean;
  isWeekendLineup?: boolean;
  weekendSlot?: string;
  spotlightRank?: number;
  trendingRank?: number;
  spotlightTag?: string;
  totalEpisodes?: number;
  episodes: EpisodeItem[];
  clips?: ClipItem[];
  musicVideos?: MusicVideoItem[];
  telegramUrl: string; // Direct Telegram post URL (primary)
  trailerUrl?: string; // Optional official trailer URL from Google Sheet
  movieStreamLink?: string;
  moviePixelDrainUrl?: string;
  movieTeraBoxUrl?: string;
  movieFileNextUrl?: string;
  movieFanDubStreamLink?: string;
  movieEngSubStreamLink?: string;
  movieDownloadLinks?: DownloadQualityLinks;
  completeZipDownloads?: DownloadQualityLinks;
  qualityBadge: string; // "1080p FHD"
  
  // --- GOOGLE SHEET COLUMNS (TELEGRAM 1, 2, 3 & NEW SECTIONS) ---
  country?: string;            // Optional country/origin label from sheet
  statusText?: string;         // Exact text from Sheet's Status column (e.g. "Now Streaming Ep 6")
  ageRating?: string;          // From "Age Rating / Age Group"
  subCategory?: string;        // From "Content Type / Sub-Genre (Sub-Category)"
  telegramHindi?: string;      // Telegram 1 (Hindi Dubbed)
  telegramFanDub?: string;     // Telegram 2 (Fan Dub)
  telegramOrig?: string;       // Telegram 3 (Orig / Eng Sub)
  details?: string;            // Episode count or Movie runtime (e.g. "16 Episodes", "1:44:00")
  schedule?: string;           // Weekly drop schedule (e.g. "Sat & Sun 7:00 PM IST", "Sat-Sat", blank when completed)
  leadCast?: string[];         // Lead actors parsed from sheet
  hashtags?: string[];         // Hashtags parsed from sheet (e.g. ["#Kdrama", "#Romance"])
  isMovie?: boolean;           // true if film/movie without multiple episodic drops
  comingSoonAudios?: AudioType[]; // Audios promised or in dubbing phase but link not yet dropped
  issueText?: string;          // Column T: Reported / Active Issue
  issueFixedText?: string;     // Column U: Issue Fixed / Resolved
  activeTrackSchedules?: Array<{
    key: 't1' | 't2' | 't3';
    audio: AudioType;
    shortLabel: string;
    scheduleText: string;
    currentEp: number;
    totalEp: number;
    isComingSoon: boolean;
  }>;
}

export type Drama = DramaItem;

export interface AsiaFlixUseVideoItem {
  id: string;
  title: string;
  url: string;
}

export interface WeekendSettings {
  isActive: boolean;
  title: string;
  announcement: string;
  timing: string;
  noticeText: string;
}

export type WatchlistStatus = 'want_to_watch' | 'watching' | 'completed' | 'dropped';

export interface WatchlistEntry {
  dramaId: string;
  dramaTitle?: string;
  status: WatchlistStatus;
  watchedEpisodes: (number | string)[];
  addedAt: number;
  lastUpdated: number;
}

export interface ReleaseNotification {
  id: string;
  title: string;
  dramaId?: string;
  message: string;
  audioType?: AudioType;
  badge?: string;
  posterUrl?: string;
  timestamp: string;
  createdAtMs?: number;
  isRead: boolean;
  type: 'new_episode' | 'new_drama' | 'fhd_remaster' | 'announcement' | 'issue' | 'fix';
}

export interface SupportTicket {
  id: string;
  title: string;
  category: string;
  user: string;
  issue: string;
  reply: string;
  status: 'Resolved' | 'Updated' | 'In Progress';
  date: string;
}

export interface HeroBannerSlide {
  id: string;
  title: string;
  backdropUrl: string;
  backdropUrl2?: string;
  posterUrl?: string;
  audio?: string;
  category?: string;
  releaseYear?: number | string;
  rating?: number | string;
  scheduleInfo?: string;
  synopsis: string;
  telegramUrl: string;
  badge?: string;
  dramaId?: string;
  isActive?: boolean;
}

export interface TelegramBotSettings {
  botUsername: string; // e.g. "asiaflix_request_bot"
  botToken: string; // Default/fallback bot token (e.g. "123456:ABC-DEF...")
  streamBotToken?: string; // Dedicated bot token for Stream Releases (ID 9127939787)
  supportBotToken?: string; // Dedicated bot token for AsiaFlix Prime Chat, Requests & Support (ID 7817480736)
  channelId: string; // e.g. "@aisaflixprime" or "-100123456789"
  streamReleaseChatId?: string; // Stream Release channel/chat (default 9127939787) exclusively for Ep/Movie posters
  adminSupportChatId?: string; // Chat/Request/Support group/chat (default 7817480736)
  isEnabled: boolean;
}

export interface GoogleSheetSettings {
  sheetCsvUrl: string;
  autoSync: boolean;
  lastSyncedAt?: number;
  lastRowCount?: number;
}
