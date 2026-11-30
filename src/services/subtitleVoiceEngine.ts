import { SubtitleCue } from './vipPlayerHelper';

export type ProfileId =
  | 'Male_Lead_1'
  | 'Male_Char_2'
  | 'Male_Char_3'
  | 'Female_Lead_1'
  | 'Female_Char_2'
  | 'Female_Char_3';

export interface CharacterVoiceProfile {
  id: ProfileId;
  voice: string;
  baseRate: number;
  basePitch: number;
  detuneCents: number;
  gender: 'M' | 'F';
}

export const CHARACTER_PROFILES: Record<ProfileId, CharacterVoiceProfile> = {
  Male_Lead_1: {
    id: 'Male_Lead_1',
    voice: 'hi-IN-MadhurNeural',
    baseRate: 1.04,
    basePitch: 0.96,
    detuneCents: 0,
    gender: 'M',
  },
  Male_Char_2: {
    id: 'Male_Char_2',
    voice: 'en-IN-PrabhatNeural',
    baseRate: 1.08,
    basePitch: 1.06,
    detuneCents: 45,
    gender: 'M',
  },
  Male_Char_3: {
    id: 'Male_Char_3',
    voice: 'hi-IN-MadhurNeural',
    baseRate: 1.01,
    basePitch: 0.88,
    detuneCents: -115,
    gender: 'M',
  },
  Female_Lead_1: {
    id: 'Female_Lead_1',
    voice: 'hi-IN-SwaraNeural',
    baseRate: 1.05,
    basePitch: 1.03,
    detuneCents: 0,
    gender: 'F',
  },
  Female_Char_2: {
    id: 'Female_Char_2',
    voice: 'en-IN-NeerjaNeural',
    baseRate: 1.06,
    basePitch: 0.96,
    detuneCents: -40,
    gender: 'F',
  },
  Female_Char_3: {
    id: 'Female_Char_3',
    voice: 'hi-IN-SwaraNeural',
    baseRate: 1.11,
    basePitch: 1.11,
    detuneCents: 95,
    gender: 'F',
  },
};

const PROFILE_ROTATION: ProfileId[] = [
  'Female_Lead_1',
  'Male_Lead_1',
  'Female_Char_2',
  'Male_Char_2',
  'Female_Char_3',
  'Male_Char_3',
];

const MALE_PROFILES: ProfileId[] = ['Male_Lead_1', 'Male_Char_2', 'Male_Char_3'];
const FEMALE_PROFILES: ProfileId[] = ['Female_Lead_1', 'Female_Char_2', 'Female_Char_3'];

const LANGUAGE_VOICE_BANKS: Record<
  string,
  { male: [string, string, string]; female: [string, string, string]; langTag: string }
> = {
  hi: {
    male: ['hi-IN-MadhurNeural', 'en-IN-PrabhatNeural', 'hi-IN-MadhurNeural'],
    female: ['hi-IN-SwaraNeural', 'en-IN-NeerjaNeural', 'hi-IN-SwaraNeural'],
    langTag: 'hi-IN',
  },
  en: {
    male: ['en-US-AndrewNeural', 'en-IN-PrabhatNeural', 'en-US-GuyNeural'],
    female: ['en-US-AriaNeural', 'en-IN-NeerjaNeural', 'en-US-JennyNeural'],
    langTag: 'en-US',
  },
  ko: {
    male: ['ko-KR-InJoonNeural', 'ko-KR-HyunsuNeural', 'ko-KR-InJoonNeural'],
    female: ['ko-KR-SunHiNeural', 'ko-KR-SunHiNeural', 'ko-KR-SunHiNeural'],
    langTag: 'ko-KR',
  },
  ur: {
    male: ['ur-PK-AsadNeural', 'ur-IN-SalmanNeural', 'ur-PK-AsadNeural'],
    female: ['ur-PK-UzmaNeural', 'ur-IN-GulNeural', 'ur-PK-UzmaNeural'],
    langTag: 'ur-PK',
  },
  bn: {
    male: ['bn-IN-BashkarNeural', 'bn-BD-PradeepNeural', 'bn-IN-BashkarNeural'],
    female: ['bn-IN-TanishaaNeural', 'bn-BD-NabanitaNeural', 'bn-IN-TanishaaNeural'],
    langTag: 'bn-IN',
  },
  mai: {
    male: ['hi-IN-MadhurNeural', 'en-IN-PrabhatNeural', 'hi-IN-MadhurNeural'],
    female: ['hi-IN-SwaraNeural', 'en-IN-NeerjaNeural', 'hi-IN-SwaraNeural'],
    langTag: 'hi-IN',
  },
  bho: {
    male: ['hi-IN-MadhurNeural', 'en-IN-PrabhatNeural', 'hi-IN-MadhurNeural'],
    female: ['hi-IN-SwaraNeural', 'en-IN-NeerjaNeural', 'hi-IN-SwaraNeural'],
    langTag: 'hi-IN',
  },
  mr: {
    male: ['mr-IN-ManoharNeural', 'hi-IN-MadhurNeural', 'mr-IN-ManoharNeural'],
    female: ['mr-IN-AarohiNeural', 'hi-IN-SwaraNeural', 'mr-IN-AarohiNeural'],
    langTag: 'mr-IN',
  },
  ta: {
    male: ['ta-IN-ValluvarNeural', 'ta-IN-ValluvarNeural', 'en-IN-PrabhatNeural'],
    female: ['ta-IN-PallaviNeural', 'ta-IN-PallaviNeural', 'en-IN-NeerjaNeural'],
    langTag: 'ta-IN',
  },
  te: {
    male: ['te-IN-MohanNeural', 'te-IN-MohanNeural', 'en-IN-PrabhatNeural'],
    female: ['te-IN-ShrutiNeural', 'te-IN-ShrutiNeural', 'en-IN-NeerjaNeural'],
    langTag: 'te-IN',
  },
  gu: {
    male: ['gu-IN-NiranjanNeural', 'hi-IN-MadhurNeural', 'gu-IN-NiranjanNeural'],
    female: ['gu-IN-DhwaniNeural', 'hi-IN-SwaraNeural', 'gu-IN-DhwaniNeural'],
    langTag: 'gu-IN',
  },
  pa: {
    male: ['hi-IN-MadhurNeural', 'en-IN-PrabhatNeural', 'hi-IN-MadhurNeural'],
    female: ['hi-IN-SwaraNeural', 'en-IN-NeerjaNeural', 'hi-IN-SwaraNeural'],
    langTag: 'pa-IN',
  },
  ne: {
    male: ['ne-NP-SagarNeural', 'hi-IN-MadhurNeural', 'ne-NP-SagarNeural'],
    female: ['ne-NP-HemkalaNeural', 'hi-IN-SwaraNeural', 'ne-NP-HemkalaNeural'],
    langTag: 'ne-NP',
  },
  zh: {
    male: ['zh-CN-YunxiNeural', 'zh-CN-YunjianNeural', 'zh-CN-YunxiNeural'],
    female: ['zh-CN-XiaoxiaoNeural', 'zh-CN-XiaoyiNeural', 'zh-CN-XiaoxiaoNeural'],
    langTag: 'zh-CN',
  },
  ja: {
    male: ['ja-JP-KeitaNeural', 'ja-JP-KeitaNeural', 'ja-JP-KeitaNeural'],
    female: ['ja-JP-NanamiNeural', 'ja-JP-NanamiNeural', 'ja-JP-NanamiNeural'],
    langTag: 'ja-JP',
  },
};

export type VoicePersonaMode = 'auto' | 'male' | 'female';

export interface AiDubAudioTrackOption {
  code: string;
  langTag: string;
  gtxCode: string;
  label: string;
  shortLabel: string;
}

export const AI_DUB_AUDIO_TRACKS: AiDubAudioTrackOption[] = [
  { code: 'hi', langTag: 'hi-IN', gtxCode: 'hi', label: '🇮🇳 Hindi (AI Voice + Original BGM)', shortLabel: '🇮🇳 Hindi AI Dub' },
  { code: 'hinglish', langTag: 'hi-IN', gtxCode: 'hi', label: '🇮🇳 Hinglish (Natural Hindi + English)', shortLabel: '🇮🇳 Hinglish AI Dub' },
  { code: 'en', langTag: 'en-US', gtxCode: 'en', label: '🇬🇧 English (AI Voice + Original BGM)', shortLabel: '🇬🇧 English AI Dub' },
  { code: 'ta', langTag: 'ta-IN', gtxCode: 'ta', label: '🇮🇳 Tamil (AI Voice + Original BGM)', shortLabel: '🇮🇳 Tamil AI Dub' },
  { code: 'te', langTag: 'te-IN', gtxCode: 'te', label: '🇮🇳 Telugu (AI Voice + Original BGM)', shortLabel: '🇮🇳 Telugu AI Dub' },
  { code: 'bn', langTag: 'bn-IN', gtxCode: 'bn', label: '🇧🇩 Bengali (AI Voice + Original BGM)', shortLabel: '🇧🇩 Bengali AI Dub' },
  { code: 'ur', langTag: 'ur-PK', gtxCode: 'ur', label: '🇵🇰 Urdu (AI Voice + Original BGM)', shortLabel: '🇵🇰 Urdu AI Dub' },
  { code: 'mr', langTag: 'mr-IN', gtxCode: 'mr', label: '🇮🇳 Marathi (AI Voice + Original BGM)', shortLabel: '🇮🇳 Marathi AI Dub' },
  { code: 'bho', langTag: 'hi-IN', gtxCode: 'bho', label: '🇮🇳 Bhojpuri / Maithili (AI Voice + Original BGM)', shortLabel: '🇮🇳 Bhojpuri AI Dub' },
  { code: 'ko', langTag: 'ko-KR', gtxCode: 'ko', label: '🇰🇷 Korean / 🇯🇵 Japanese (AI Voice + Original BGM)', shortLabel: '🇰🇷 Korean AI Dub' },
];

interface DialogueTurn {
  text: string;
  profileId: ProfileId;
  explicitGender: 'M' | 'F' | null;
  pitchMult: number;
  volumeMult: number;
  rateMult: number;
}

interface CachedTurnAudio {
  buffer: AudioBuffer | null;
  failed: boolean;
  usedGtxFallback?: boolean;
}

function stripSrtMarkup(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{\\[^}]+\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function guessGenderFromName(name: string): 'M' | 'F' | null {
  const n = name.toLowerCase();
  if (
    /\b(m|male|man|boy|mr|sir|dad|father|bro|brother|uncle|king|prince|oppa|hyung|dadaji|papa|bhai|hero|chief|director|chairman|ceo|boss)\b/i.test(
      n
    )
  ) {
    return 'M';
  }
  if (
    /\b(f|female|woman|lady|girl|ms|mrs|miss|maam|mom|mother|sis|sister|aunt|queen|princess|unnie|noona|didi|madam)\b/i.test(
      n
    )
  ) {
    return 'F';
  }
  if (/[aeiy]$/.test(n) && n.length > 2) return 'F';
  return null;
}

// Layer 2: Multi-language (Hindi, Maithili, Bhojpuri, Bengali, Urdu & English) grammatical / lexical gender detection
function detectGrammarGenderFromText(text: string): 'M' | 'F' | null {
  const t = text.trim();
  const malePatterns = [
    // Hindi / Bhojpuri / Maithili
    /रहा\s*(?:हूँ|हुँ|था|होगा|बानी|बा)/,
    /करूँगा|करूंगा|लाऊँगा|लाऊंगा|जाऊँगा|जाऊंगा|बताऊँगा|बताऊंगा|आऊँगा|आऊंगा|दूंगा|दूँगा|लूंगा|लूँगा|देखूँगा|देखूंगा|बोलूँगा|बोलूंगा/,
    /आया(?:\s*(?:हूँ|हुँ|था))?|गया(?:\s*(?:हूँ|हुँ|था))?|किया(?:\s*(?:हूँ|हुँ|था))?|बैठा\s*(?:हूँ|हुँ|था)|खड़ा\s*(?:हूँ|हुँ|था)/,
    /मेरा(?:\s+(?:भाई|नाम|बाप|पिता))?|भाई|सर|साहब|हमर\s+(?:भाई|भाय|बाबू|पिताजी|बेटा|मरद)/,
    /मैं\s+करता|मैं\s+जानता|मैं\s+समझता|मैं\s+सोचता/,
    /हम\s+(?:करैत\s+छी|जा\s+रहल\s+छी|जा\s+रहल\s+बानी|करतानी|कइनी\s+ह|भाइयो)/,
    /बाबूजी|भैया|हमारी\s+पत्नी|हमर\s+कनियाँ|हमर\s+मेहरारू/,
    // Urdu
    /رہا\s*(?:ہوں|تھا|ہوگا)|کروں\s*گا|جاؤں\s*گا|آیا\s*ہوں|میرا\s+(?:بھائی|والد)|میں\s+کرتا/,
    // Bengali
    /আমার\s+(?:স্ত্রী|ভাই|বাবা|ছেলে)|আমি\s+(?:একজন\s+পুরুষ|ছেলে)|দাদা/,
    // English & explicit markers
    /\[(?:M|Male)\b[^\]]*\]/i,
    /\b(?:he says|my wife|i am a man|i'm a man|as a father|as your brother|husband|i'm your brother)\b/i,
  ];
  const femalePatterns = [
    // Hindi / Bhojpuri / Maithili
    /रही\s*(?:हूँ|हुँ|थी|होगी|बानी|बा)/,
    /करूँगी|करूंगी|लाऊँगी|लाऊंगी|जाऊँगी|जाऊंगी|बताऊँगी|बताऊंगी|आऊँगी|आऊंगी|दूंगी|दूँगी|लूंगी|लूँगी|देखूँगी|देखूंगी|बोलूँगी|बोलूंगी/,
    /आई(?:\s*(?:हूँ|हुँ|थी))?|गई(?:\s*(?:हूँ|हुँ|थी))?|बैठी\s*(?:हूँ|हुँ|थी)|खड़ी\s*(?:हूँ|हुँ|थी)/,
    /मेरी\s+(?:बहन|माँ)|हमर\s+(?:बहीन|बहिन|महतारी|बेटी|माई)/,
    /मैं\s+करती|मैं\s+जानती|मैं\s+समझती|मैं\s+सोचती/,
    /हम\s+(?:जा\s+रहल\s+बानी|करती\s+बानी|कइली\s+ह|बनी)/,
    /मेरे\s+पति|हमर\s+पति|हमर\s+सइयाँ|हमर\s+बलम/,
    // Urdu
    /رہی\s*(?:ہوں|تھی|ہوگی)|کروں\s*گی|جاؤں\s*گی|آئی\s*ہوں|میری\s+(?:بہن|ماں)|میں\s+کرتی/,
    // Bengali
    /আমার\s+(?:স্বামী|বোন|মা|মেয়ে)|আমি\s+(?:একজন\s+নারী|মেয়ে)|দিদি/,
    // English & explicit markers
    /\[(?:F|Female)\b[^\]]*\]/i,
    /\b(?:she says|my husband|i am a woman|i'm a woman|as a mother|as your sister|wife|i'm your sister)\b/i,
  ];

  const isMale = malePatterns.some((re) => re.test(t));
  const isFemale = femalePatterns.some((re) => re.test(t));
  if (isMale && !isFemale) return 'M';
  if (isFemale && !isMale) return 'F';
  return null;
}

function detectEmotionModifiers(text: string): {
  pitchMult: number;
  volumeMult: number;
  rateMult: number;
} {
  let pitchMult = 1;
  let volumeMult = 1;
  let rateMult = 1;

  if (text.includes('!')) {
    volumeMult *= 1.12;
    pitchMult *= 1.06;
    rateMult *= 1.04;
  } else if (text.includes('?') || text.includes('？')) {
    pitchMult *= 1.08;
  } else if (text.includes('...') || text.includes('…')) {
    pitchMult *= 0.94;
    volumeMult *= 0.88;
    rateMult *= 0.95;
  }
  return { pitchMult, volumeMult, rateMult };
}

const SFX_LINE_PATTERN =
  /(?:darwaza\s+band\s+(?:karne|krne)\s+ki\s+(?:aawaz|awaz|awaaz)|chalne\s+ki\s+(?:aawaz|awaz|awaaz)|kadmo[n]?\s+ki\s+(?:aawaz|awaz|awaaz)|darwaza\s+khulne\s+ki\s+(?:aawaz|awaz)|ghanti\s+bajne\s+ki\s+(?:aawaz|awaz)|दरवाजा\s*बंद(?:\s*करने\s*की\s*आवाज)?|कदमों\s*की\s*आवाज|चलने\s*की\s*आवाज|संगीत(?:\s*बज\s*रहा\s*है)?|फ़ोन\s*की\s*घंटी|गहरी\s*सांस|हँसी|footsteps|door\s*(?:closes|slams|creaks|opens|knocks)|music\s*(?:playing|fades|stops)|background\s+music|sighs|laughs|panting|groans|thunder|rain\s+falling|phone\s+rings|indistinct\s+chatter|applause)/gi;

export function cleanSpokenTextForDub(raw: string): string {
  if (!raw) return '';
  let text = raw
    // Strip bracketed stage directions / SFX before translating/speaking
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/[♪♫]+[^♪♫\n]*[♪♫]+/g, ' ')
    .replace(/[♪♫]+/g, ' ')
    // Strip common stage speaker cues like "Man:", "Woman:", "Guard 1:"
    .replace(/\b(?:man|woman|boy|girl|person|voice|guard|narrator|announcer|tv|radio)\s*\d*\s*:\s*/gi, '')
    // Strip Hindi/Hinglish/English SFX descriptions even outside brackets
    .replace(SFX_LINE_PATTERN, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Remove dangling punctuation if everything else was SFX
  text = text.replace(/^[-:–—.,!?~\s]+|[-:–—.,!?~\s]+$/g, '').trim();
  return text;
}

function isNonSpeechCaption(text: string): boolean {
  const cleaned = cleanSpokenTextForDub(text);
  if (!cleaned) return true;
  if (/^[♪♫\s.,!?~-]+$/.test(cleaned)) return true;
  return cleaned.length < 2;
}

// IndexedDB persistent TTS audio buffer cache so repeated/rewound dialogue cues play in 0ms
const TTS_IDB_NAME = 'afp_tts_blob_cache_v1';
const TTS_IDB_STORE = 'clips';

function openTtsIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(TTS_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TTS_IDB_STORE)) {
          db.createObjectStore(TTS_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readTtsBytesFromIdb(key: string): Promise<ArrayBuffer | null> {
  const db = await openTtsIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(TTS_IDB_STORE, 'readonly');
      const req = tx.objectStore(TTS_IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result instanceof ArrayBuffer ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeTtsBytesToIdb(key: string, buf: ArrayBuffer): Promise<void> {
  const db = await openTtsIdb();
  if (!db || buf.byteLength === 0) return;
  try {
    const tx = db.transaction(TTS_IDB_STORE, 'readwrite');
    tx.objectStore(TTS_IDB_STORE).put(buf.slice(0), key);
  } catch {
    // ignore storage quota errors
  }
}

// Lightweight time-domain autocorrelation F0 pitch detector (80Hz - 320Hz)
function estimateF0FromSamples(buf: Float32Array, sampleRate: number): number | null {
  const size = buf.length;
  let rms = 0;
  for (let i = 0; i < size; i++) {
    rms += buf[i] * buf[i];
  }
  rms = Math.sqrt(rms / size);
  if (rms < 0.015) return null; // Too quiet / silence

  const minLag = Math.max(20, Math.floor(sampleRate / 320));
  const maxLag = Math.min(size >> 1, Math.floor(sampleRate / 80));
  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    let energyA = 0;
    let energyB = 0;
    for (let i = 0; i < size - lag; i += 2) {
      const a = buf[i];
      const b = buf[i + lag];
      sum += a * b;
      energyA += a * a;
      energyB += b * b;
    }
    const denom = Math.sqrt(energyA * energyB);
    const corr = denom > 0 ? sum / denom : 0;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  if (bestCorr < 0.45 || bestLag <= 0) return null;
  const f0 = sampleRate / bestLag;
  return f0 >= 80 && f0 <= 320 ? f0 : null;
}

export class SubtitleVoiceEngine {
  private enabled = false;
  private cues: SubtitleCue[] = [];
  private speakerMap = new Map<string, ProfileId>();
  private nextMaleIdx = 0;
  private nextFemaleIdx = 0;
  private lastUnlabeledProfileIdx = 0;
  private lastCueEndSec = -10;

  private audioCtx: AudioContext | null = null;
  private ttsGainNode: GainNode | null = null;
  private cache = new Map<string, Promise<CachedTurnAudio>>();
  private queuedCueKeys = new Set<string>();
  private turnQueue: Array<{
    cueIndex: number;
    cueDuration: number;
    turn: DialogueTurn;
    key: string;
  }> = [];
  private isSpeaking = false;
  private activeSource: AudioBufferSourceNode | null = null;
  private generationId = 0;

  // WebAudio Center-Channel Vocal Canceller (Mid-Side + -40dB vocal notch) & Pitch Analyser
  private attachedVideo: HTMLVideoElement | null = null;
  private videoSourceNode: MediaElementAudioSourceNode | null = null;
  private vocalAnalyser: AnalyserNode | null = null;
  private midSideDryGain: GainNode | null = null;
  private midSideCancellerGain: GainNode | null = null;
  private splitterNode: ChannelSplitterNode | null = null;
  private mergerNode: ChannelMergerNode | null = null;
  private invertLeftGain: GainNode | null = null;
  private invertRightGain: GainNode | null = null;
  private vocalNotchLow: BiquadFilterNode | null = null;
  private vocalNotchMid: BiquadFilterNode | null = null;
  private vocalNotchHigh: BiquadFilterNode | null = null;
  private subBassPreserveFilter: BiquadFilterNode | null = null;
  private ambiencePreserveFilter: BiquadFilterNode | null = null;
  private videoGainNode: GainNode | null = null;

  private originalVideoVolume = 1;
  private corsAudioBlocked = false;
  private isExternalAudioMode = false;
  private videoPlaybackRate = 1;
  private duckHoldTimer: ReturnType<typeof setTimeout> | null = null;
  private activeLangCode = 'hi';
  private activeLangTag = 'hi-IN';
  private voicePersona: VoicePersonaMode = 'auto';
  private lastSpokenCueIndex = -1;
  private lastSpokenNormText = '';
  private lastSpokenWallMs = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getVoicePersona(): VoicePersonaMode {
    return this.voicePersona;
  }

  public setVoicePersona(mode: VoicePersonaMode): void {
    const next: VoicePersonaMode = mode === 'male' || mode === 'female' ? mode : 'auto';
    if (this.voicePersona !== next) {
      this.voicePersona = next;
      this.cache.clear();
      this.queuedCueKeys.clear();
      this.turnQueue = [];
      if (this.enabled) {
        const curTime = this.attachedVideo?.currentTime ?? 0;
        const idx = this.cues.findIndex((c) => curTime >= c.start && curTime <= c.end);
        this.prefetchAround(Math.max(0, idx));
      }
    }
  }

  public setLanguage(langCode: string, langTag?: string): void {
    const rawCode = (langCode || 'hi').toLowerCase().split('-')[0];
    const cleanCode = rawCode === 'hinglish' ? 'hi' : rawCode;
    const bank = LANGUAGE_VOICE_BANKS[cleanCode] || LANGUAGE_VOICE_BANKS.hi;
    const nextTag = langTag || bank.langTag || 'hi-IN';
    if (this.activeLangCode !== cleanCode || this.activeLangTag !== nextTag) {
      this.activeLangCode = cleanCode;
      this.activeLangTag = nextTag;
      this.cache.clear();
      this.queuedCueKeys.clear();
      this.turnQueue = [];
    }
  }

  private getVoiceForProfile(profileId: ProfileId): string {
    const bank = LANGUAGE_VOICE_BANKS[this.activeLangCode] || LANGUAGE_VOICE_BANKS.hi;
    if (this.voicePersona === 'male') {
      if (profileId === 'Female_Lead_1') return bank.male[0];
      if (profileId === 'Female_Char_2') return bank.male[1];
      if (profileId === 'Female_Char_3') return bank.male[2];
    } else if (this.voicePersona === 'female') {
      if (profileId === 'Male_Lead_1') return bank.female[0];
      if (profileId === 'Male_Char_2') return bank.female[1];
      if (profileId === 'Male_Char_3') return bank.female[2];
    }
    if (profileId === 'Male_Lead_1') return bank.male[0];
    if (profileId === 'Male_Char_2') return bank.male[1];
    if (profileId === 'Male_Char_3') return bank.male[2];
    if (profileId === 'Female_Lead_1') return bank.female[0];
    if (profileId === 'Female_Char_2') return bank.female[1];
    return bank.female[2];
  }

  public setExternalAudioMode(active: boolean): void {
    this.isExternalAudioMode = active;
    if (active) {
      this.restoreVideoAudio();
    }
  }

  public setPlaybackRate(rate: number): void {
    this.videoPlaybackRate = Math.max(0.5, Math.min(2, rate || 1));
  }

  public setCues(cues: SubtitleCue[]): void {
    this.cues = cues || [];
    this.cache.clear();
    this.speakerMap.clear();
    this.queuedCueKeys.clear();
    this.turnQueue = [];
    this.nextMaleIdx = 0;
    this.nextFemaleIdx = 0;
    this.lastUnlabeledProfileIdx = 0;
    this.lastCueEndSec = -10;
  }

  public attachVideo(video: HTMLVideoElement | null): void {
    if (this.attachedVideo === video) return;
    this.detachVideoGraph();
    this.attachedVideo = video;
    if (video) {
      this.originalVideoVolume = video.volume || 1;
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
      this.ttsGainNode = this.audioCtx.createGain();
      this.ttsGainNode.gain.value = 1.0;
      this.ttsGainNode.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private isSameOriginOrCorsSafe(video: HTMLVideoElement): boolean {
    try {
      const src = video.currentSrc || video.src || '';
      if (!src) return false;
      if (src.startsWith('/') || src.startsWith('blob:')) return true;
      if (src.startsWith(window.location.origin)) return true;
      return video.crossOrigin === 'anonymous';
    } catch {
      return false;
    }
  }

  private ensureVideoBgmGraph(): boolean {
    if (this.isExternalAudioMode || !this.attachedVideo || this.corsAudioBlocked) {
      return false;
    }
    if (!this.isSameOriginOrCorsSafe(this.attachedVideo)) {
      return false;
    }
    const ctx = this.ensureAudioContext();
    if (!ctx) return false;

    if (!this.videoSourceNode) {
      try {
        const srcNode = ctx.createMediaElementSource(this.attachedVideo);
        this.videoSourceNode = srcNode;

        // Pre-attenuation pitch analyser (Layer 1 Acoustic F0)
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 2048;
        this.vocalAnalyser = analyser;
        srcNode.connect(analyser);

        // Master output gain for BGM bed (dynamically ducked between 0.60 and 0.24)
        const outGain = ctx.createGain();
        outGain.gain.value = 1.0;
        this.videoGainNode = outGain;
        outGain.connect(ctx.destination);

        // Dry path (used when AI Dubbing is OFF)
        const dryGain = ctx.createGain();
        dryGain.gain.value = 1.0;
        this.midSideDryGain = dryGain;
        srcNode.connect(dryGain);
        dryGain.connect(outGain);

        // Wet path: Vocal-Frequency Notch / Band-Reject Filter (350Hz - 3000Hz) + BGM Bass/Treble Preservation
        const wetGain = ctx.createGain();
        wetGain.gain.value = 0.0;
        this.midSideCancellerGain = wetGain;

        // 1) Attenuate human speech mid-band (350 Hz - 3000 Hz, peaking -14 dB, Q = 1.2)
        const nLow = ctx.createBiquadFilter();
        nLow.type = 'peaking';
        nLow.frequency.value = 620;
        nLow.Q.value = 1.2;
        nLow.gain.value = -14;

        const nMid = ctx.createBiquadFilter();
        nMid.type = 'peaking';
        nMid.frequency.value = 1350;
        nMid.Q.value = 1.2;
        nMid.gain.value = -14;

        const nHigh = ctx.createBiquadFilter();
        nHigh.type = 'peaking';
        nHigh.frequency.value = 2450;
        nHigh.Q.value = 1.2;
        nHigh.gain.value = -14;

        this.vocalNotchLow = nLow;
        this.vocalNotchMid = nMid;
        this.vocalNotchHigh = nHigh;

        // 2) Preserve & gently boost Low Bass (< 220 Hz) and High Treble Ambient OST (> 4500 Hz)
        const bassShelf = ctx.createBiquadFilter();
        bassShelf.type = 'lowshelf';
        bassShelf.frequency.value = 215;
        bassShelf.gain.value = 4.5;
        this.subBassPreserveFilter = bassShelf;

        const trebleShelf = ctx.createBiquadFilter();
        trebleShelf.type = 'highshelf';
        trebleShelf.frequency.value = 4550;
        trebleShelf.gain.value = 4.0;
        this.ambiencePreserveFilter = trebleShelf;

        srcNode.connect(nLow);
        nLow.connect(nMid);
        nMid.connect(nHigh);
        nHigh.connect(bassShelf);
        bassShelf.connect(trebleShelf);
        trebleShelf.connect(wetGain);
        wetGain.connect(outGain);
      } catch {
        this.corsAudioBlocked = true;
        return false;
      }
    }
    return true;
  }

  private detachVideoGraph(): void {
    try {
      this.videoSourceNode?.disconnect();
      this.vocalAnalyser?.disconnect();
      this.midSideDryGain?.disconnect();
      this.midSideCancellerGain?.disconnect();
      this.splitterNode?.disconnect();
      this.mergerNode?.disconnect();
      this.invertLeftGain?.disconnect();
      this.invertRightGain?.disconnect();
      this.vocalNotchLow?.disconnect();
      this.vocalNotchMid?.disconnect();
      this.vocalNotchHigh?.disconnect();
      this.subBassPreserveFilter?.disconnect();
      this.ambiencePreserveFilter?.disconnect();
      this.videoGainNode?.disconnect();
    } catch {}
    this.videoSourceNode = null;
    this.vocalAnalyser = null;
    this.midSideDryGain = null;
    this.midSideCancellerGain = null;
    this.splitterNode = null;
    this.mergerNode = null;
    this.invertLeftGain = null;
    this.invertRightGain = null;
    this.vocalNotchLow = null;
    this.vocalNotchMid = null;
    this.vocalNotchHigh = null;
    this.subBassPreserveFilter = null;
    this.ambiencePreserveFilter = null;
    this.videoGainNode = null;
    this.corsAudioBlocked = false;
  }

  // Layer 1 Acoustic Pitch Sample (~45-90ms look-sample from video audio)
  private detectAcousticPitchGender(): 'M' | 'F' | null {
    if (!this.vocalAnalyser || !this.audioCtx) return null;
    try {
      const sampleBuf = new Float32Array(this.vocalAnalyser.fftSize);
      this.vocalAnalyser.getFloatTimeDomainData(sampleBuf);
      const f0 = estimateF0FromSamples(sampleBuf, this.audioCtx.sampleRate);
      if (f0 === null) return null;
      if (f0 >= 82 && f0 < 168) return 'M';
      if (f0 > 175 && f0 <= 315) return 'F';
      return null;
    } catch {
      return null;
    }
  }

  private applyBgmDucking(speakingNow: boolean): void {
    if (!this.enabled || this.isExternalAudioMode || !this.attachedVideo) return;
    if (this.duckHoldTimer) {
      clearTimeout(this.duckHoldTimer);
      this.duckHoldTimer = null;
    }

    // Smart Dynamic BGM Ducking: 60% volume during non-dialogue moments, 24% when dubbed voice line speaks
    const targetGain = speakingNow ? 0.24 : 0.60;
    const hasGraph = this.ensureVideoBgmGraph();

    if (
      hasGraph &&
      this.audioCtx &&
      this.midSideDryGain &&
      this.midSideCancellerGain &&
      this.videoGainNode
    ) {
      const now = this.audioCtx.currentTime;
      this.midSideDryGain.gain.setTargetAtTime(0.0, now, 0.05);
      this.midSideCancellerGain.gain.setTargetAtTime(1.0, now, 0.05);
      this.videoGainNode.gain.setTargetAtTime(targetGain, now, 0.08);
      try {
        // Never mute video to 0% silence when WebAudio BGM preservation is active
        this.attachedVideo.muted = false;
        this.attachedVideo.volume = Math.max(0.5, this.originalVideoVolume || 1);
      } catch {}
    } else {
      // Non-CORS fallback: keep OST & ambience audible at 60% / 24% (never 0% silence)
      try {
        this.attachedVideo.muted = false;
        this.attachedVideo.volume = speakingNow ? 0.24 : 0.60;
      } catch {}
    }
  }

  private restoreVideoAudio(): void {
    if (this.duckHoldTimer) {
      clearTimeout(this.duckHoldTimer);
      this.duckHoldTimer = null;
    }
    if (
      this.audioCtx &&
      this.midSideDryGain &&
      this.midSideCancellerGain &&
      this.videoGainNode
    ) {
      const now = this.audioCtx.currentTime;
      this.midSideCancellerGain.gain.setTargetAtTime(0.0, now, 0.04);
      this.midSideDryGain.gain.setTargetAtTime(1.0, now, 0.04);
      this.videoGainNode.gain.setTargetAtTime(1.0, now, 0.05);
    }
    if (this.attachedVideo && !this.isExternalAudioMode) {
      try {
        this.attachedVideo.volume = Math.max(0.25, this.originalVideoVolume || 1);
      } catch {}
    }
  }

  public enable(currentCueIndex: number, upcomingCueIndex?: number, isPaused = false): void {
    this.enabled = true;
    this.generationId++;
    this.turnQueue = [];
    this.queuedCueKeys.clear();
    this.ensureAudioContext();
    if (this.attachedVideo && !this.isExternalAudioMode) {
      this.originalVideoVolume = this.attachedVideo.volume || 1;
    }
    this.applyBgmDucking(false);
    const lookaheadStart =
      currentCueIndex >= 0 ? currentCueIndex : Math.max(0, upcomingCueIndex ?? 0);
    this.prefetchAround(lookaheadStart);
    if (!isPaused && currentCueIndex >= 0 && currentCueIndex < this.cues.length) {
      this.enqueueCue(currentCueIndex);
    }
  }

  public disable(): void {
    this.enabled = false;
    this.generationId++;
    this.turnQueue = [];
    this.queuedCueKeys.clear();
    this.stopCurrentSpeechOnly();
    this.restoreVideoAudio();
  }

  public onSeekingStop(): void {
    this.generationId++;
    this.turnQueue = [];
    this.queuedCueKeys.clear();
    this.stopCurrentSpeechOnly();
    if (this.enabled) {
      this.applyBgmDucking(false);
    }
  }

  public handleSeek(newCueIndex: number, upcomingCueIndex?: number, isPaused = false): void {
    this.generationId++;
    this.turnQueue = [];
    this.queuedCueKeys.clear();
    this.stopCurrentSpeechOnly();
    if (this.enabled) {
      this.applyBgmDucking(false);
      const lookaheadStart =
        newCueIndex >= 0 ? newCueIndex : Math.max(0, upcomingCueIndex ?? 0);
      this.prefetchAround(lookaheadStart);
      if (!isPaused && newCueIndex >= 0 && newCueIndex < this.cues.length) {
        this.enqueueCue(newCueIndex);
      }
    }
  }

  public syncResume(currentCueIndex: number, upcomingCueIndex?: number): void {
    if (!this.enabled) return;
    const lookaheadStart =
      currentCueIndex >= 0 ? currentCueIndex : Math.max(0, upcomingCueIndex ?? 0);
    this.prefetchAround(lookaheadStart);
    if (
      currentCueIndex >= 0 &&
      currentCueIndex < this.cues.length &&
      !this.isSpeaking &&
      this.turnQueue.length === 0
    ) {
      this.enqueueCue(currentCueIndex);
    }
  }

  public onPausedOrEnded(): void {
    this.generationId++;
    this.stopCurrentSpeechOnly();
    this.turnQueue = [];
    this.queuedCueKeys.clear();
    if (this.enabled) {
      this.applyBgmDucking(false);
    }
  }

  private stopCurrentSpeechOnly(): void {
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {}
      this.activeSource = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    this.isSpeaking = false;
  }

  public onActiveCueChanged(cueIndex: number): void {
    if (!this.enabled) return;
    if (cueIndex >= 0) {
      this.prefetchAround(cueIndex);
    }
    if (cueIndex >= 0 && cueIndex < this.cues.length) {
      // NEVER cut off active speech mid-word; queue smoothly
      this.enqueueCue(cueIndex);
    }
  }

  private assignNamedProfile(speakerKey: string, textGrammarGender: 'M' | 'F' | null): ProfileId {
    const cleanKey = speakerKey.trim().toLowerCase();
    const existing = this.speakerMap.get(cleanKey);
    if (existing) return existing;

    const hint = guessGenderFromName(cleanKey) || textGrammarGender;
    let assigned: ProfileId;
    if (hint === 'M') {
      assigned = MALE_PROFILES[this.nextMaleIdx % MALE_PROFILES.length];
      this.nextMaleIdx++;
    } else if (hint === 'F') {
      assigned = FEMALE_PROFILES[this.nextFemaleIdx % FEMALE_PROFILES.length];
      this.nextFemaleIdx++;
    } else {
      const idx = this.speakerMap.size % PROFILE_ROTATION.length;
      assigned = PROFILE_ROTATION[idx];
    }
    this.speakerMap.set(cleanKey, assigned);
    return assigned;
  }

  private resolveTagToken(token: string): ProfileId | null {
    const t = token.toUpperCase();
    if (t === 'M1' || t === 'MALE1' || t === 'M' || t === 'MALE') return 'Male_Lead_1';
    if (t === 'M2' || t === 'MALE2') return 'Male_Char_2';
    if (t === 'M3' || t === 'MALE3') return 'Male_Char_3';
    if (t === 'F1' || t === 'FEMALE1' || t === 'F' || t === 'FEMALE') return 'Female_Lead_1';
    if (t === 'F2' || t === 'FEMALE2') return 'Female_Char_2';
    if (t === 'F3' || t === 'FEMALE3') return 'Female_Char_3';
    return null;
  }

  private parseCueDialogueTurns(cueIndex: number, liveAcousticGender: 'M' | 'F' | null = null): DialogueTurn[] {
    const cue = this.cues[cueIndex];
    if (!cue) return [];

    const cleanedRaw = stripSrtMarkup(cue.text);
    if (isNonSpeechCaption(cleanedRaw)) return [];

    const segments = cue.text
      .split(/\n+/)
      .flatMap((line) => {
        const plain = stripSrtMarkup(line);
        if (!plain) return [];
        const dualDash = plain.match(/^-\s*(.+?)\s+-\s+(.+)$/);
        if (dualDash) {
          return [`- ${dualDash[1]}`, `- ${dualDash[2]}`];
        }
        return [plain];
      })
      .filter((seg) => !isNonSpeechCaption(seg));

    const turns: DialogueTurn[] = [];
    const gapSincePrev = cue.start - this.lastCueEndSec;
    this.lastCueEndSec = cue.end;

    segments.forEach((seg, idx) => {
      let text = seg.replace(/^-\s*/, '').trim();
      let profileId: ProfileId | null = null;
      let explicitGender: 'M' | 'F' | null = null;

      // Strip [M]/[F]/[Male]/[Female] cues & lock gender
      const tagMatch = text.match(/^\[(M[123]?|F[123]?|Male[123]?|Female[123]?)\]\s*(.+)$/i);
      if (tagMatch) {
        profileId = this.resolveTagToken(tagMatch[1]);
        explicitGender = tagMatch[1].toUpperCase().startsWith('M') ? 'M' : 'F';
        text = tagMatch[2].trim();
      }

      const grammarGender = detectGrammarGenderFromText(text);
      if (!explicitGender && grammarGender) {
        explicitGender = grammarGender;
      }

      // Named speaker "Minho: ..." or "Kang:"
      if (!profileId) {
        const nameMatch = text.match(/^([A-Za-z][A-Za-z0-9 ._-]{1,22}):\s+(.+)$/);
        if (nameMatch) {
          profileId = this.assignNamedProfile(nameMatch[1], explicitGender);
          explicitGender = CHARACTER_PROFILES[profileId].gender;
          text = nameMatch[2].trim();
        }
      }

      // Gender-matched selection across persona override, Layer 1 Acoustic F0 & Layer 2 Grammar cues
      if (this.voicePersona === 'male') {
        explicitGender = 'M';
        profileId = MALE_PROFILES[this.nextMaleIdx % MALE_PROFILES.length];
        if (segments.length > 1 || seg.trim().startsWith('-') || gapSincePrev > 1.25) {
          this.nextMaleIdx++;
        }
      } else if (this.voicePersona === 'female') {
        explicitGender = 'F';
        profileId = FEMALE_PROFILES[this.nextFemaleIdx % FEMALE_PROFILES.length];
        if (segments.length > 1 || seg.trim().startsWith('-') || gapSincePrev > 1.25) {
          this.nextFemaleIdx++;
        }
      } else if (!profileId) {
        const chosenGender = explicitGender || (idx === 0 ? liveAcousticGender : null);
        if (chosenGender === 'M') {
          profileId = MALE_PROFILES[this.nextMaleIdx % MALE_PROFILES.length];
          if (segments.length > 1 || seg.trim().startsWith('-') || gapSincePrev > 1.25) {
            this.nextMaleIdx++;
          }
          explicitGender = 'M';
        } else if (chosenGender === 'F') {
          profileId = FEMALE_PROFILES[this.nextFemaleIdx % FEMALE_PROFILES.length];
          if (segments.length > 1 || seg.trim().startsWith('-') || gapSincePrev > 1.25) {
            this.nextFemaleIdx++;
          }
          explicitGender = 'F';
        } else {
          if (segments.length > 1 || seg.trim().startsWith('-') || gapSincePrev > 1.25) {
            this.lastUnlabeledProfileIdx = (this.lastUnlabeledProfileIdx + 1) % PROFILE_ROTATION.length;
          }
          profileId = PROFILE_ROTATION[this.lastUnlabeledProfileIdx];
        }
      }

      // Clean all bracketed SFX, Hindi/Hinglish/English noise cues, and speaker labels before speaking
      text = cleanSpokenTextForDub(text);
      if (!text || isNonSpeechCaption(text)) return;
      const emo = detectEmotionModifiers(text);
      turns.push({
        text,
        profileId,
        explicitGender,
        pitchMult: emo.pitchMult,
        volumeMult: emo.volumeMult,
        rateMult: emo.rateMult,
      });
    });

    return turns;
  }

  private getCacheKey(cueIndex: number, turnIdx: number, turn: DialogueTurn): string {
    return `${this.activeLangCode}:${this.voicePersona}:${cueIndex}:${turnIdx}:${turn.profileId}:${turn.text}`;
  }

  // Pre-fetch & decode next 15 cues ahead smoothly so every line starts at 0ms delay
  private prefetchAround(cueIndex: number): void {
    const start = Math.max(0, cueIndex);
    const end = Math.min(this.cues.length - 1, start + 14);
    for (let i = start; i <= end; i++) {
      const turns = this.parseCueDialogueTurns(i);
      turns.forEach((turn, tIdx) => {
        const key = this.getCacheKey(i, tIdx, turn);
        if (!this.cache.has(key)) {
          this.cache.set(key, this.fetchAndDecodeTurn(turn));
        }
      });
    }
  }

  private async fetchAndDecodeTurn(turn: DialogueTurn): Promise<CachedTurnAudio> {
    const profile = CHARACTER_PROFILES[turn.profileId];
    const effectivePitch = profile.basePitch * turn.pitchMult;
    const selectedVoice = this.getVoiceForProfile(turn.profileId);
    const forcedGender =
      this.voicePersona === 'male'
        ? 'male'
        : this.voicePersona === 'female'
        ? 'female'
        : profile.gender === 'M'
        ? 'male'
        : 'female';
    const idbKey = `${this.activeLangCode}:${selectedVoice}:${turn.text.toLowerCase()}`;

    try {
      const ctx = this.ensureAudioContext();
      const cachedBytes = await readTtsBytesFromIdb(idbKey);
      if (cachedBytes && cachedBytes.byteLength > 0 && ctx) {
        const decodedCached = await ctx.decodeAudioData(cachedBytes.slice(0));
        return { buffer: decodedCached, failed: false, usedGtxFallback: false };
      }

      let resp = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: turn.text,
          voice: selectedVoice,
          lang: this.activeLangTag,
          rate: profile.baseRate * turn.rateMult,
          pitch: effectivePitch,
        }),
      });
      if (!resp.ok) {
        const qs = new URLSearchParams({
          text: turn.text,
          gender: forcedGender,
          lang: this.activeLangCode || 'hi',
          rate: String(profile.baseRate * turn.rateMult),
          pitch: String(effectivePitch),
        });
        resp = await fetch(`/api/neural-tts?${qs.toString()}`);
      }
      if (!resp.ok) {
        return { buffer: null, failed: true, usedGtxFallback: false };
      }
      const providerHeader = (resp.headers.get('X-TTS-Provider') || '').toLowerCase();
      const usedGtxFallback = providerHeader === 'gtx';
      const arr = await resp.arrayBuffer();
      if (!ctx || arr.byteLength === 0) {
        return { buffer: null, failed: true, usedGtxFallback };
      }
      void writeTtsBytesToIdb(idbKey, arr);
      const decoded = await ctx.decodeAudioData(arr.slice(0));
      return { buffer: decoded, failed: false, usedGtxFallback };
    } catch {
      return { buffer: null, failed: true, usedGtxFallback: false };
    }
  }

  private getCueWindowSeconds(cueIndex: number): number {
    const cue = this.cues[cueIndex];
    if (!cue) return 1.5;
    const nextCue = cueIndex + 1 < this.cues.length ? this.cues[cueIndex + 1] : null;
    const hardEnd = nextCue ? Math.min(cue.end, nextCue.start) : cue.end;
    return Math.max(1.2, hardEnd - cue.start);
  }

  private enqueueCue(cueIndex: number): void {
    const cue = this.cues[cueIndex];
    if (!cue) return;
    const currentVideoTime = this.attachedVideo?.currentTime;
    if (
      typeof currentVideoTime === 'number' &&
      Number.isFinite(currentVideoTime) &&
      cue.end > 0 &&
      cue.end <= currentVideoTime - 0.1
    ) {
      return;
    }

    // Anti-repetition lock: prevent same cue or identical line within 3.2s from repeating
    const nowMs = Date.now();
    const normCueText = cleanSpokenTextForDub(stripSrtMarkup(cue.text)).toLowerCase();
    if (!normCueText) return;
    if (
      cueIndex === this.lastSpokenCueIndex ||
      (normCueText === this.lastSpokenNormText && nowMs - this.lastSpokenWallMs < 3200)
    ) {
      return;
    }
    this.lastSpokenCueIndex = cueIndex;
    this.lastSpokenNormText = normCueText;
    this.lastSpokenWallMs = nowMs;

    const cueDuration = this.getCueWindowSeconds(cueIndex);

    // Sample acoustic pitch before vocal muting if no grammatical/speaker gender locked
    const acousticGender = this.detectAcousticPitchGender();
    const turns = this.parseCueDialogueTurns(cueIndex, acousticGender);
    if (turns.length === 0) return;

    turns.forEach((turn, tIdx) => {
      const key = this.getCacheKey(cueIndex, tIdx, turn);
      if (this.queuedCueKeys.has(key)) return;
      this.queuedCueKeys.add(key);
      if (!this.cache.has(key)) {
        this.cache.set(key, this.fetchAndDecodeTurn(turn));
      }
      this.turnQueue.push({ cueIndex, cueDuration, turn, key });
    });

    if (!this.isSpeaking) {
      void this.drainQueue();
    }
  }

  private async drainQueue(): Promise<void> {
    if (this.isSpeaking || !this.enabled) return;

    // Zero-lag sync: discard any queued dialogue turns whose subtitle cue has already passed
    let nextItem = this.turnQueue.shift();
    const currentVideoTime = this.attachedVideo?.currentTime;
    while (nextItem) {
      const cue = this.cues[nextItem.cueIndex];
      if (
        cue &&
        typeof currentVideoTime === 'number' &&
        Number.isFinite(currentVideoTime) &&
        cue.end > 0 &&
        cue.end <= currentVideoTime - 0.12 &&
        this.turnQueue.length > 0
      ) {
        nextItem = this.turnQueue.shift();
        continue;
      }
      break;
    }

    if (!nextItem) {
      this.applyBgmDucking(false);
      return;
    }

    this.isSpeaking = true;
    const gen = this.generationId;
    this.applyBgmDucking(true);

    const cacheEntry = await (this.cache.get(nextItem.key) ||
      this.fetchAndDecodeTurn(nextItem.turn));

    if (!this.enabled || gen !== this.generationId) {
      this.isSpeaking = false;
      return;
    }

    if (cacheEntry.buffer && this.audioCtx && this.ttsGainNode) {
      await this.playDecodedBuffer(
        cacheEntry.buffer,
        nextItem.cueDuration,
        nextItem.turn,
        gen,
        Boolean(cacheEntry.usedGtxFallback)
      );
    } else {
      await this.playWebSpeechFallback(nextItem.turn, gen);
    }

    if (gen === this.generationId) {
      this.isSpeaking = false;
      if (this.turnQueue.length > 0 && this.enabled) {
        void this.drainQueue();
      } else if (this.enabled) {
        this.duckHoldTimer = setTimeout(() => {
          if (!this.isSpeaking && this.enabled) {
            this.applyBgmDucking(false);
          }
        }, 180);
      }
    }
  }

  private playDecodedBuffer(
    buffer: AudioBuffer,
    cueDuration: number,
    turn: DialogueTurn,
    gen: number,
    usedGtxFallback = false
  ): Promise<void> {
    return new Promise((resolve) => {
      const ctx = this.audioCtx;
      const gain = this.ttsGainNode;
      if (!ctx || !gain || !this.enabled || gen !== this.generationId) {
        resolve();
        return;
      }

      try {
        const source = ctx.createBufferSource();
        source.buffer = buffer;

        const profile = CHARACTER_PROFILES[turn.profileId];
        // Fit speech cleanly inside exact cue window [0.96x .. 1.24x] * video.playbackRate
        const naturalFit = buffer.duration / Math.max(0.85, cueDuration - 0.08);
        const targetRate = Math.min(1.24, Math.max(0.96, naturalFit)) * this.videoPlaybackRate;

        const isGtxMaleShift = usedGtxFallback && profile.gender === 'M';
        if (isGtxMaleShift) {
          source.playbackRate.value = Math.min(1.75, Math.max(0.85, targetRate * 1.18));
        } else {
          source.playbackRate.value = Math.min(1.8, Math.max(0.75, targetRate));
        }

        if (typeof source.detune !== 'undefined') {
          const emotionCents = Math.round((turn.pitchMult - 1) * 180);
          source.detune.value = isGtxMaleShift
            ? -320 + emotionCents
            : profile.detuneCents + emotionCents;
        }

        const itemGain = ctx.createGain();
        itemGain.gain.value = Math.min(1.35, turn.volumeMult);

        if (isGtxMaleShift) {
          const maleFormantShelf = ctx.createBiquadFilter();
          maleFormantShelf.type = 'lowshelf';
          maleFormantShelf.frequency.value = 150;
          maleFormantShelf.gain.value = 5;
          source.connect(maleFormantShelf);
          maleFormantShelf.connect(itemGain);
          itemGain.connect(gain);
        } else {
          source.connect(itemGain);
          itemGain.connect(gain);
        }
        this.activeSource = source;

        source.onended = () => {
          if (this.activeSource === source) {
            this.activeSource = null;
          }
          try {
            source.disconnect();
            itemGain.disconnect();
          } catch {}
          resolve();
        };

        source.start(0);
      } catch {
        resolve();
      }
    });
  }

  private playWebSpeechFallback(turn: DialogueTurn, gen: number): Promise<void> {
    return new Promise((resolve) => {
      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        !this.enabled ||
        gen !== this.generationId
      ) {
        resolve();
        return;
      }
      try {
        const profile = CHARACTER_PROFILES[turn.profileId];
        const utter = new SpeechSynthesisUtterance(turn.text);
        const voices = window.speechSynthesis.getVoices();
        const langPrefix = this.activeLangCode === 'mai' || this.activeLangCode === 'bho' ? 'hi' : this.activeLangCode;
        const preferred =
          voices.find(
            (v) =>
              v.lang.toLowerCase().startsWith(langPrefix) &&
              (profile.gender === 'F'
                ? /swara|female|kalpana|heera|woman|aria|jenny|sunhi|uzma|tanishaa|nanami|xiaoxiao/i.test(v.name)
                : /madhur|male|hemant|man|prabhat|andrew|guy|injoon|asad|bashkar|keita|yunxi/i.test(v.name))
          ) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
          voices[0];
        if (preferred) utter.voice = preferred;
        utter.lang = this.activeLangTag || 'hi-IN';
        utter.rate = Math.min(1.35, Math.max(0.95, profile.baseRate * turn.rateMult * this.videoPlaybackRate));
        utter.pitch = Math.min(1.4, Math.max(0.72, profile.basePitch * turn.pitchMult));
        utter.volume = Math.min(1, turn.volumeMult);
        utter.onend = () => resolve();
        utter.onerror = () => resolve();
        window.speechSynthesis.speak(utter);
      } catch {
        resolve();
      }
    });
  }

  public dispose(): void {
    this.disable();
    this.detachVideoGraph();
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
    }
    this.audioCtx = null;
    this.ttsGainNode = null;
    this.cache.clear();
  }
}
