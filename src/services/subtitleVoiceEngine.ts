import { SubtitleCue, convertToNaturalHinglish, trackAudioVaultUsageMB } from './vipPlayerHelper';

export type ProfileId =
  | 'Empress'
  | 'Emperor'
  | 'Romantic_Prince'
  | 'Young_Concubine'
  | 'Chief_Justice'
  | 'Noble_Duke'
  | 'Lady_In_Waiting'
  | 'Young_Lord'
  | 'Queen_Dowager'
  | 'Cunning_Minister'
  | 'Noble_Lady'
  | 'Royal_Herald'
  | 'Palace_Guard'
  | 'Maid_Attendant'
  | 'Child_Char'
  | 'Male_Lead_1'
  | 'Male_Char_2'
  | 'Male_Char_3'
  | 'Female_Lead_1'
  | 'Female_Char_2'
  | 'Female_Char_3'
  | 'Deep_Male_Char'
  | 'Young_Female_Char';

export interface CharacterVoiceProfile {
  id: ProfileId;
  label: string;
  voice: string;
  baseRate: number;
  basePitch: number;
  detuneCents: number;
  gender: 'M' | 'F';
}

export const STUDIO_15_PERSONAS: ProfileId[] = [
  'Empress',
  'Emperor',
  'Romantic_Prince',
  'Young_Concubine',
  'Chief_Justice',
  'Noble_Duke',
  'Lady_In_Waiting',
  'Young_Lord',
  'Queen_Dowager',
  'Cunning_Minister',
  'Noble_Lady',
  'Royal_Herald',
  'Palace_Guard',
  'Maid_Attendant',
  'Child_Char',
];

export const CHARACTER_PROFILES: Record<ProfileId, CharacterVoiceProfile> = {
  Empress: { id: 'Empress', label: 'Empress / Female Lead', voice: 'hi-IN-SwaraNeural', baseRate: 1.0, basePitch: 1.02, detuneCents: 10, gender: 'F' },
  Emperor: { id: 'Emperor', label: 'Emperor / Sovereign', voice: 'hi-IN-MadhurNeural', baseRate: 0.98, basePitch: 0.92, detuneCents: -75, gender: 'M' },
  Romantic_Prince: { id: 'Romantic_Prince', label: 'Romantic Prince / Hero', voice: 'hi-IN-MadhurNeural', baseRate: 1.02, basePitch: 0.98, detuneCents: -10, gender: 'M' },
  Young_Concubine: { id: 'Young_Concubine', label: 'Young Female Lead', voice: 'hi-IN-SwaraNeural', baseRate: 1.03, basePitch: 1.04, detuneCents: 25, gender: 'F' },
  Chief_Justice: { id: 'Chief_Justice', label: 'Chief Justice / Elder', voice: 'hi-IN-MadhurNeural', baseRate: 0.97, basePitch: 0.94, detuneCents: -60, gender: 'M' },
  Noble_Duke: { id: 'Noble_Duke', label: 'Noble Duke / Commander', voice: 'en-IN-PrabhatNeural', baseRate: 1.01, basePitch: 0.96, detuneCents: -35, gender: 'M' },
  Lady_In_Waiting: { id: 'Lady_In_Waiting', label: 'Lady-in-Waiting / Friend', voice: 'en-IN-NeerjaNeural', baseRate: 1.03, basePitch: 1.03, detuneCents: 20, gender: 'F' },
  Young_Lord: { id: 'Young_Lord', label: 'Young Lord / Scholar', voice: 'en-IN-PrabhatNeural', baseRate: 1.04, basePitch: 1.0, detuneCents: 0, gender: 'M' },
  Queen_Dowager: { id: 'Queen_Dowager', label: 'Queen Dowager / Matriarch', voice: 'en-IN-NeerjaNeural', baseRate: 0.96, basePitch: 0.97, detuneCents: -35, gender: 'F' },
  Cunning_Minister: { id: 'Cunning_Minister', label: 'Cunning Minister / Advisor', voice: 'en-IN-PrabhatNeural', baseRate: 1.02, basePitch: 0.97, detuneCents: -20, gender: 'M' },
  Noble_Lady: { id: 'Noble_Lady', label: 'Noble Lady / Rival', voice: 'hi-IN-SwaraNeural', baseRate: 1.01, basePitch: 1.01, detuneCents: 0, gender: 'F' },
  Royal_Herald: { id: 'Royal_Herald', label: 'Royal Herald / Announcer', voice: 'hi-IN-MadhurNeural', baseRate: 1.04, basePitch: 1.0, detuneCents: 10, gender: 'M' },
  Palace_Guard: { id: 'Palace_Guard', label: 'Palace Guard / Captain', voice: 'hi-IN-MadhurNeural', baseRate: 1.02, basePitch: 0.93, detuneCents: -80, gender: 'M' },
  Maid_Attendant: { id: 'Maid_Attendant', label: 'Maid / Attendant (Adult F)', voice: 'en-IN-NeerjaNeural', baseRate: 1.04, basePitch: 1.03, detuneCents: 20, gender: 'F' },
  Child_Char: { id: 'Child_Char', label: 'Young Character', voice: 'hi-IN-SwaraNeural', baseRate: 1.05, basePitch: 1.08, detuneCents: 65, gender: 'F' },
  Male_Lead_1: { id: 'Male_Lead_1', label: 'Romantic Lead (M)', voice: 'hi-IN-MadhurNeural', baseRate: 1.02, basePitch: 0.98, detuneCents: 0, gender: 'M' },
  Male_Char_2: { id: 'Male_Char_2', label: 'Supporting Actor (M)', voice: 'en-IN-PrabhatNeural', baseRate: 1.04, basePitch: 1.01, detuneCents: 15, gender: 'M' },
  Male_Char_3: { id: 'Male_Char_3', label: 'Commander (M)', voice: 'hi-IN-MadhurNeural', baseRate: 0.99, basePitch: 0.93, detuneCents: -75, gender: 'M' },
  Female_Lead_1: { id: 'Female_Lead_1', label: 'Female Lead (F)', voice: 'hi-IN-SwaraNeural', baseRate: 1.02, basePitch: 1.02, detuneCents: 0, gender: 'F' },
  Female_Char_2: { id: 'Female_Char_2', label: 'Noble Woman (F)', voice: 'en-IN-NeerjaNeural', baseRate: 1.03, basePitch: 0.99, detuneCents: -15, gender: 'F' },
  Female_Char_3: { id: 'Female_Char_3', label: 'Young Woman (F)', voice: 'hi-IN-SwaraNeural', baseRate: 1.04, basePitch: 1.04, detuneCents: 25, gender: 'F' },
  Deep_Male_Char: { id: 'Deep_Male_Char', label: 'Deep Emperor (M)', voice: 'hi-IN-MadhurNeural', baseRate: 0.99, basePitch: 0.92, detuneCents: -90, gender: 'M' },
  Young_Female_Char: { id: 'Young_Female_Char', label: 'Young Female (F)', voice: 'hi-IN-SwaraNeural', baseRate: 1.04, basePitch: 1.04, detuneCents: 30, gender: 'F' },
};

const PROFILE_ROTATION: ProfileId[] = [
  'Empress',
  'Romantic_Prince',
  'Noble_Lady',
  'Noble_Duke',
  'Lady_In_Waiting',
  'Chief_Justice',
  'Queen_Dowager',
  'Young_Lord',
  'Young_Concubine',
  'Cunning_Minister',
  'Emperor',
];

const MALE_PROFILES: ProfileId[] = [
  'Romantic_Prince',
  'Noble_Duke',
  'Young_Lord',
  'Emperor',
  'Chief_Justice',
  'Cunning_Minister',
  'Royal_Herald',
  'Palace_Guard',
];

const FEMALE_PROFILES: ProfileId[] = [
  'Empress',
  'Lady_In_Waiting',
  'Noble_Lady',
  'Queen_Dowager',
  'Young_Concubine',
];

const LANGUAGE_VOICE_BANKS: Record<
  string,
  { male: [string, string, string]; female: [string, string, string]; langTag: string }
> = {
  hi: {
    male: ['hi-IN-MadhurNeural', 'hi-IN-MadhurNeural', 'hi-IN-MadhurNeural'],
    female: ['hi-IN-SwaraNeural', 'hi-IN-SwaraNeural', 'hi-IN-SwaraNeural'],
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

export type VoicePersonaMode =
  | 'auto'
  | 'male'
  | 'female'
  | 'child'
  | 'deep_male'
  | 'young_female'
  | ProfileId;

export interface AiDubAudioTrackOption {
  code: string;
  langTag: string;
  gtxCode: string;
  label: string;
  shortLabel: string;
}

export const AI_DUB_AUDIO_TRACKS: AiDubAudioTrackOption[] = [
  { code: 'hinglish', langTag: 'hi-IN', gtxCode: 'hinglish', label: '🇮🇳 Hinglish (Natural Hindi + English)', shortLabel: '🇮🇳 Hinglish AI Dub' },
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
  emotion: DialogueEmotion;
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

export type DialogueEmotion =
  | 'excited'
  | 'question'
  | 'sad'
  | 'romantic'
  | 'angry'
  | 'whisper'
  | 'crying'
  | 'calm';

export function analyzeEmotionalProsody(text: string): {
  emotion: DialogueEmotion;
  pitchMult: number;
  volumeMult: number;
  rateMult: number;
} {
  let pitchMult = 1;
  let volumeMult = 1;
  let rateMult = 1;
  let emotion: DialogueEmotion = 'calm';
  const low = text.toLowerCase();

  if (/\b(whisper|whispers|shh|quietly|secretly|chupke|dheere)\b|\[whisper/i.test(low)) {
    emotion = 'whisper';
    pitchMult = 0.94;
    volumeMult = 0.78;
    rateMult = 0.88;
  } else if (
    /\b(sobbing|crying|weeps|tears|ro\s+rahi|ro\s+raha|aansu|bikhra)\b|\[cry/i.test(low)
  ) {
    emotion = 'crying';
    pitchMult = 1.03;
    volumeMult = 0.86;
    rateMult = 0.87;
  } else if (
    /\b(hate|kill|stop|shut\s+up|bastard|liar|enough|damn|bakwas|chup|mat|mar\s+dunga|himmat|gussa|arrest|guards)\b|गुस्सा|चुप|बंद\s*करो|हिम्मत/i.test(
      low
    ) ||
    text.includes('!!')
  ) {
    emotion = 'angry';
    pitchMult = 1.09;
    volumeMult = 1.18;
    rateMult = 1.07;
  } else if (
    /\b(love|pyar|pyaar|ishq|miss\s+you|promise|forever|heart|jaan|dil|mohabbat|hug|kiss|pasand)\b|प्यार|इश्क़|मोहब्बत|दिल|जान/i.test(
      low
    )
  ) {
    emotion = 'romantic';
    pitchMult = 0.96;
    volumeMult = 0.94;
    rateMult = 0.92;
  } else if (
    /\b(sorry|cry|hurt|pain|alone|dead|goodbye|maaf|dard|rona|toot|alvida|udaas)\b|माफ़|दर्द|अकेला|अलविदा|आँसू/i.test(
      low
    ) ||
    text.includes('...') ||
    text.includes('…')
  ) {
    emotion = 'sad';
    pitchMult = 0.91;
    volumeMult = 0.87;
    rateMult = 0.9;
  } else if (text.includes('!')) {
    emotion = 'excited';
    pitchMult = 1.07;
    volumeMult = 1.14;
    rateMult = 1.05;
  } else if (text.includes('?') || text.includes('？')) {
    emotion = 'question';
    pitchMult = 1.08;
    volumeMult = 1.02;
    rateMult = 1.01;
  }

  return { emotion, pitchMult, volumeMult, rateMult };
}

function detectEmotionModifiers(text: string): {
  emotion: DialogueEmotion;
  pitchMult: number;
  volumeMult: number;
  rateMult: number;
} {
  return analyzeEmotionalProsody(text);
}

export interface OriginalAudioCueAnalysis {
  gender: 'M' | 'F' | null;
  f0Hz: number | null;
  rms: number;
  crestFactor: number;
  emotion: DialogueEmotion;
  suggestedProfile: ProfileId | null;
  hasCrowdAmbience: boolean;
}

/**
 * Inspects real-time original audio waveform (F0 pitch 80-340Hz, RMS energy, crest factor)
 * combined with text honorifics/pronouns/speaker cues to assign consistent character & emotion.
 */
export function analyzeOriginalAudioAndCue(params: {
  analyser: AnalyserNode | null;
  audioCtx: AudioContext | null;
  text: string;
  speakerMap?: Map<string, ProfileId>;
}): OriginalAudioCueAnalysis {
  const { analyser, audioCtx, text, speakerMap } = params;
  let f0Hz: number | null = null;
  let rms = 0;
  let crestFactor = 1;

  if (analyser && audioCtx) {
    try {
      const sampleBuf = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(sampleBuf);
      let sumSq = 0;
      let peak = 0;
      for (let i = 0; i < sampleBuf.length; i++) {
        const v = Math.abs(sampleBuf[i]);
        sumSq += v * v;
        if (v > peak) peak = v;
      }
      rms = Math.sqrt(sumSq / Math.max(1, sampleBuf.length));
      crestFactor = rms > 0.0001 ? peak / rms : 1;
      const rawF0 = estimateF0FromSamples(sampleBuf, audioCtx.sampleRate);
      if (rawF0 !== null && rawF0 >= 80 && rawF0 <= 340) {
        f0Hz = rawF0;
      }
    } catch {}
  }

  const low = text.toLowerCase();
  const baseEmo = analyzeEmotionalProsody(text);
  let emotion: DialogueEmotion = baseEmo.emotion;

  if (rms > 0.004 && rms < 0.032 && baseEmo.emotion === 'calm') {
    emotion = 'whisper';
  } else if (crestFactor > 4.6 && rms > 0.14 && baseEmo.emotion === 'calm') {
    emotion = 'angry';
  } else if (f0Hz !== null && f0Hz > 245 && rms > 0.04 && rms < 0.11 && /\.\.\.|sorry|maaf/i.test(low)) {
    emotion = 'crying';
  }

  const acousticGender: 'M' | 'F' | null =
    f0Hz === null ? null : f0Hz < 168 ? 'M' : f0Hz > 175 ? 'F' : null;

  let suggestedProfile: ProfileId | null = null;
  const namedMatch = text.match(/^([A-Za-z][A-Za-z0-9 ._-]{1,22}):\s+/);
  if (namedMatch && speakerMap) {
    const existing = speakerMap.get(namedMatch[1].trim().toLowerCase());
    if (existing) suggestedProfile = existing;
  }

  if (!suggestedProfile) {
    if (/\b(?:emperor|your\s+majesty|king|maharaj|samrat)\b|महाराज|सम्राट/i.test(low) && acousticGender !== 'F') {
      suggestedProfile = 'Emperor';
    } else if (/\b(?:empress|maharani|queen\s+mother|queen\s+dowager)\b|महारानी|राजमाता/i.test(low)) {
      suggestedProfile = /\b(?:dowager|mother|rajmata)\b/i.test(low) ? 'Queen_Dowager' : 'Empress';
    } else if (/\b(?:justice|judge|magistrate|elder|chairman)\b/i.test(low)) {
      suggestedProfile = 'Chief_Justice';
    } else if (/\b(?:minister|advisor|chancellor|counselor)\b|मंत्री/i.test(low)) {
      suggestedProfile = 'Cunning_Minister';
    } else if (/\b(?:duke|general|commander|senapati)\b|सेनापति/i.test(low)) {
      suggestedProfile = 'Noble_Duke';
    } else if (/\b(?:guard|soldier|captain|sipahi)\b|सिपाही/i.test(low)) {
      suggestedProfile = 'Palace_Guard';
    } else if (/\b(?:herald|announcer|proclaim|hear\s+ye)\b/i.test(low)) {
      suggestedProfile = 'Royal_Herald';
    } else if (/\b(?:concubine|princess|rajkumari)\b/i.test(low)) {
      suggestedProfile = 'Empress';
    } else if (/\b(?:maid|servant|attendant|dasi)\b/i.test(low)) {
      suggestedProfile = 'Lady_In_Waiting';
    } else if (/\b(?:prince|rajkumar|oppa|hyung)\b/i.test(low)) {
      suggestedProfile = 'Romantic_Prince';
    } else if (f0Hz !== null) {
      if (f0Hz < 120) suggestedProfile = 'Emperor';
      else if (f0Hz < 168) suggestedProfile = 'Romantic_Prince';
      else if (f0Hz > 175) suggestedProfile = 'Empress';
    }
  }

  const hasCrowdAmbience =
    /\[(?:crowd|murmurs?|cheering|gasps?|courtroom|applause|chatter|people\s+(?:gasp|cheer|whisper))\]|\b(?:crowd\s+(?:murmurs|cheers|gasps)|all\s+hail|long\s+live\s+the\s+(?:king|emperor|empress)|court\s+murmurs|shor|bheed|sab\s+log)\b/i.test(
      text
    );

  return {
    gender: acousticGender,
    f0Hz,
    rms,
    crestFactor,
    emotion,
    suggestedProfile,
    hasCrowdAmbience,
  };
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

// Persistent IndexedDB Fan Dub Vault v3 + Per-Episode Store v6 + Auto Subtitle Vault
const TTS_IDB_NAME = 'AsiaFlixFanDubVault_v3';
const TTS_IDB_STORE = 'fandub_cues';
const EPISODE_DUB_IDB_NAME = 'AsiaFlixEpisodeAudioStore_v6';
const EPISODE_DUB_IDB_STORE = 'episode_dubs';
const EPISODE_DUB_LS_KEY = 'asiaflix_episode_dubs_v6_idx';

function hashSubtitleUrl(url?: string): string {
  const s = (url || '').trim();
  if (!s) return 'default';
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
const AUTO_SUB_IDB_NAME = 'AsiaFlixAutoSubtitleVault';
const AUTO_SUB_IDB_STORE = 'auto_subtitles';
const AUTO_SUB_LS_KEY = 'asiaflix_auto_subtitle_vault_v1';

export interface EpisodeDubManifest {
  key: string;
  dramaId: string;
  epNum: number;
  langCode: string;
  cueCount: number;
  storedCues: number;
  ready: boolean;
  updatedAt: number;
}

function openEpisodeDubIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(EPISODE_DUB_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(EPISODE_DUB_IDB_STORE)) {
          db.createObjectStore(EPISODE_DUB_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveEpisodeDubManifest(manifest: EpisodeDubManifest): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(EPISODE_DUB_LS_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, EpisodeDubManifest>) : {};
      map[manifest.key] = manifest;
      localStorage.setItem(EPISODE_DUB_LS_KEY, JSON.stringify(map));
    } catch {}
  }
  const db = await openEpisodeDubIdb();
  if (!db) return;
  try {
    const tx = db.transaction(EPISODE_DUB_IDB_STORE, 'readwrite');
    tx.objectStore(EPISODE_DUB_IDB_STORE).put(manifest, manifest.key);
  } catch {}
}

export function hasEpisodeDubReadySync(dramaId: string, epNum: number): boolean {
  if (typeof window === 'undefined' || !dramaId) return false;
  try {
    const cleanId = dramaId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const key = `${cleanId}_ep_${Number(epNum) || 1}`;
    const raw = localStorage.getItem(EPISODE_DUB_LS_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, EpisodeDubManifest>;
    return Boolean(map?.[key]?.ready || (map?.[key]?.storedCues || 0) > 0);
  } catch {
    return false;
  }
}

export async function hasEpisodeDubReady(dramaId: string, epNum: number): Promise<boolean> {
  if (hasEpisodeDubReadySync(dramaId, epNum)) return true;
  const cleanId = (dramaId || 'ep').replace(/[^a-zA-Z0-9_-]/g, '_');
  const key = `${cleanId}_ep_${Number(epNum) || 1}`;
  const db = await openEpisodeDubIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(EPISODE_DUB_IDB_STORE, 'readonly');
      const req = tx.objectStore(EPISODE_DUB_IDB_STORE).get(key);
      req.onsuccess = () => {
        const res = req.result as EpisodeDubManifest | undefined;
        resolve(Boolean(res?.ready || (res?.storedCues || 0) > 0));
      };
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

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

async function writeTtsBytesToIdb(key: string, buf: ArrayBuffer, trackStorage = false): Promise<void> {
  const db = await openTtsIdb();
  if (!db || buf.byteLength === 0) return;
  try {
    const tx = db.transaction(TTS_IDB_STORE, 'readwrite');
    tx.objectStore(TTS_IDB_STORE).put(buf.slice(0), key);
    if (trackStorage) {
      trackAudioVaultUsageMB(buf.byteLength / (1024 * 1024));
    }
  } catch {
    // ignore storage quota errors
  }
}

async function countVaultKeysForEpisode(prefix: string): Promise<number[]> {
  const db = await openTtsIdb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(TTS_IDB_STORE, 'readonly');
      const req = tx.objectStore(TTS_IDB_STORE).getAllKeys();
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result : [];
        const indices: number[] = [];
        for (const k of keys) {
          if (typeof k === 'string' && k.startsWith(prefix)) {
            const m = k.slice(prefix.length).match(/^(\d+)/);
            if (m) indices.push(Number(m[1]));
          }
        }
        resolve(indices);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function openAutoSubIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(AUTO_SUB_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(AUTO_SUB_IDB_STORE)) {
          db.createObjectStore(AUTO_SUB_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getAutoSubtitles(dramaId: string, epNum: number): Promise<SubtitleCue[]> {
  const key = `${dramaId}::ep${epNum}`;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(AUTO_SUB_LS_KEY);
      if (raw) {
        const map = JSON.parse(raw) as Record<string, SubtitleCue[]>;
        if (Array.isArray(map?.[key]) && map[key].length > 0) return map[key];
      }
    } catch {}
  }
  const db = await openAutoSubIdb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUTO_SUB_IDB_STORE, 'readonly');
      const req = tx.objectStore(AUTO_SUB_IDB_STORE).get(key);
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveAutoSubtitles(dramaId: string, epNum: number, cues: SubtitleCue[]): Promise<void> {
  if (!dramaId || !cues || cues.length === 0) return;
  const key = `${dramaId}::ep${epNum}`;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(AUTO_SUB_LS_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, SubtitleCue[]>) : {};
      map[key] = cues;
      localStorage.setItem(AUTO_SUB_LS_KEY, JSON.stringify(map));
    } catch {}
  }
  const db = await openAutoSubIdb();
  if (!db) return;
  try {
    const tx = db.transaction(AUTO_SUB_IDB_STORE, 'readwrite');
    tx.objectStore(AUTO_SUB_IDB_STORE).put(cues, key);
  } catch {}
}

export async function clearAutoSubtitlesOnOfficialUpload(dramaId: string, epNum: number): Promise<void> {
  const key = `${dramaId}::ep${epNum}`;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(AUTO_SUB_LS_KEY);
      if (raw) {
        const map = JSON.parse(raw) as Record<string, SubtitleCue[]>;
        if (map && key in map) {
          delete map[key];
          localStorage.setItem(AUTO_SUB_LS_KEY, JSON.stringify(map));
        }
      }
    } catch {}
  }
  const db = await openAutoSubIdb();
  if (!db) return;
  try {
    const tx = db.transaction(AUTO_SUB_IDB_STORE, 'readwrite');
    tx.objectStore(AUTO_SUB_IDB_STORE).delete(key);
  } catch {}
}

export async function generateAutoEpisodeSubtitles(params: {
  dramaId: string;
  epNum: number;
  dramaTitle: string;
  synopsis?: string;
  storyParagraphs?: string[];
  cast?: string[];
  durationSec?: number;
}): Promise<SubtitleCue[]> {
  const existing = await getAutoSubtitles(params.dramaId, params.epNum);
  if (existing.length > 0) return existing;

  const totalDur = Math.max(90, Math.round(params.durationSec || 2100));
  const lead = params.cast?.[0] || 'Main Lead';
  const coLead = params.cast?.[1] || 'Partner';
  const combinedStory = [
    ...(params.storyParagraphs || []),
    params.synopsis || '',
  ]
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const rawSentences = combinedStory
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16 && s.length <= 160);

  const seedLines: string[] =
    rawSentences.length >= 4
      ? rawSentences
      : [
          `${params.dramaTitle} Episode ${params.epNum} — Kahani yahin se shuru hoti hai.`,
          `${lead}: Kya tum sach mein yeh sab chhod kar jaane wale ho?`,
          `${coLead}: Mere paas koi aur rasta nahi bacha hai!`,
          `${lead}: Par hamara wada abhi bhi baaki hai...`,
          `${coLead}: Waqt aane par tumhe saari sachai samajh aa jayegi.`,
          `${lead}: Main kisi bhi haal mein tumhe akela nahi chhodunga!`,
          `Kya yeh raaz unki zindagi hamesha ke liye badal dega?`,
          `${coLead}: Bas bharosa rakho... subah hone tak sab theek ho jayega.`,
        ];

  const cues: SubtitleCue[] = [];
  const stepSec = Math.max(8, Math.floor(Math.min(totalDur - 12, 1800) / Math.max(8, seedLines.length * 2)));
  let t = 6;
  let idCounter = 1;
  while (t < Math.min(totalDur - 8, 2400) && cues.length < 42) {
    const line = seedLines[(idCounter - 1) % seedLines.length];
    const cueDur = Math.min(5.5, Math.max(2.6, line.split(/\s+/).length * 0.42));
    cues.push({
      id: idCounter++,
      start: Number(t.toFixed(2)),
      end: Number((t + cueDur).toFixed(2)),
      text: line,
    });
    t += Math.max(cueDur + 2.5, stepSec);
  }

  await saveAutoSubtitles(params.dramaId, params.epNum, cues);
  return cues;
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
  return f0 >= 80 && f0 <= 340 ? f0 : null;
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
    turnIdx: number;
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
  private activeRawLangCode = 'hinglish';
  private activeLangTag = 'hi-IN';
  private voicePersona: VoicePersonaMode = 'auto';
  private lastSpokenCueIndex = -1;
  private lastSpokenNormText = '';
  private lastSpokenWallMs = 0;
  private activeSpeechStartedAtMs = 0;
  private activeSpeechExpectedMs = 0;
  private preDecodedTextMap = new Map<string, string>();
  private translatedLineCache = new Map<string, string>();
  private vaultDramaId = 'ep';
  private vaultEpNum = 1;
  private vaultSubHash = 'default';
  private vaultStoredCues = new Set<number>();
  private vaultListeners = new Set<(state: { storedCount: number; totalCues: number }) => void>();
  private prewarmNonce = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getVaultProgress(): { storedCount: number; totalCues: number } {
    return {
      storedCount: Math.min(this.cues.length, this.vaultStoredCues.size),
      totalCues: this.cues.length,
    };
  }

  public onVaultProgress(
    listener: (state: { storedCount: number; totalCues: number }) => void
  ): () => void {
    this.vaultListeners.add(listener);
    listener(this.getVaultProgress());
    return () => {
      this.vaultListeners.delete(listener);
    };
  }

  private emitVaultProgress(): void {
    const snapshot = this.getVaultProgress();
    if (this.vaultDramaId && snapshot.storedCount > 0) {
      void saveEpisodeDubManifest({
        key: `${this.vaultDramaId}_ep_${this.vaultEpNum}`,
        dramaId: this.vaultDramaId,
        epNum: this.vaultEpNum,
        langCode: this.activeRawLangCode,
        cueCount: snapshot.totalCues,
        storedCues: snapshot.storedCount,
        ready: snapshot.totalCues > 0 && snapshot.storedCount >= Math.min(3, snapshot.totalCues),
        updatedAt: Date.now(),
      });
    }
    this.vaultListeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch {}
    });
  }

  public resetForEpisode(dramaId: string, epNum: number, subtitleUrl?: string): void {
    const cleanId = (dramaId || 'ep').replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanEp = Number(epNum) || 1;
    const nextSubHash = hashSubtitleUrl(subtitleUrl);

    this.generationId++;
    this.prewarmNonce++;
    this.stopCurrentSpeechOnly();
    this.turnQueue = [];
    this.queuedCueKeys.clear();
    this.cache.clear();
    this.preDecodedTextMap.clear();
    this.speakerMap.clear();
    this.vaultStoredCues.clear();
    this.lastSpokenCueIndex = -1;
    this.lastSpokenNormText = '';
    this.lastSpokenWallMs = 0;
    this.lastCueEndSec = -10;
    this.nextMaleIdx = 0;
    this.nextFemaleIdx = 0;
    this.lastUnlabeledProfileIdx = 0;

    this.vaultDramaId = cleanId;
    this.vaultEpNum = cleanEp;
    this.vaultSubHash = nextSubHash;

    if (this.enabled) {
      this.applyBgmDucking(false);
    }
    this.emitVaultProgress();
    void this.hydrateVaultProgressFromIdb();
  }

  public setEpisodeVaultContext(dramaId: string, epNum: number, subtitleUrl?: string): void {
    const cleanId = (dramaId || 'ep').replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanEp = Number(epNum) || 1;
    const nextSubHash = subtitleUrl !== undefined ? hashSubtitleUrl(subtitleUrl) : this.vaultSubHash;
    if (this.vaultDramaId !== cleanId || this.vaultEpNum !== cleanEp || this.vaultSubHash !== nextSubHash) {
      this.resetForEpisode(dramaId, epNum, subtitleUrl);
    }
  }

  private makeEpisodeCueVaultKey(cueIndex: number, turnIdx = 0): string {
    return `${this.vaultDramaId}__ep_${this.vaultEpNum}__subHash_${this.vaultSubHash}__cue_${cueIndex}_${turnIdx}_${this.activeRawLangCode}_${this.voicePersona}`;
  }

  private async hydrateVaultProgressFromIdb(): Promise<void> {
    const prefix = `${this.vaultDramaId}__ep_${this.vaultEpNum}__subHash_${this.vaultSubHash}__cue_`;
    const indices = await countVaultKeysForEpisode(prefix);
    indices.forEach((idx) => this.vaultStoredCues.add(idx));
    this.emitVaultProgress();
  }

  public getVoicePersona(): VoicePersonaMode {
    return this.voicePersona;
  }

  public setVoicePersona(mode: VoicePersonaMode): void {
    const legacyModes: VoicePersonaMode[] = ['auto', 'male', 'female', 'child', 'deep_male', 'young_female'];
    const isValid =
      legacyModes.includes(mode) || Object.prototype.hasOwnProperty.call(CHARACTER_PROFILES, mode);
    const next: VoicePersonaMode = isValid ? mode : 'auto';
    if (this.voicePersona !== next) {
      this.voicePersona = next;
      this.cache.clear();
      this.queuedCueKeys.clear();
      this.turnQueue = [];
      this.prewarmNonce++;
      if (this.enabled) {
        const curTime = this.attachedVideo?.currentTime ?? 0;
        const idx = this.cues.findIndex((c) => curTime >= c.start && curTime <= c.end);
        this.prefetchAround(Math.max(0, idx));
      }
    }
  }

  public setLanguage(langCode: string, langTag?: string): void {
    const token = (langCode || 'hinglish').toLowerCase().split('-')[0];
    const normalizedRaw =
      token === 'hi' || token === 'hin' || token === 'hindi' || token === 'hinglish'
        ? 'hinglish'
        : token;
    const cleanCode = normalizedRaw === 'hinglish' ? 'hi' : normalizedRaw;
    const bank = LANGUAGE_VOICE_BANKS[cleanCode] || LANGUAGE_VOICE_BANKS.hi;
    const nextTag = langTag || bank.langTag || 'hi-IN';
    if (
      this.activeLangCode !== cleanCode ||
      this.activeRawLangCode !== normalizedRaw ||
      this.activeLangTag !== nextTag
    ) {
      this.activeRawLangCode = normalizedRaw;
      this.activeLangCode = cleanCode;
      this.activeLangTag = nextTag;
      this.cache.clear();
      this.preDecodedTextMap.clear();
      this.queuedCueKeys.clear();
      this.turnQueue = [];
      this.prewarmNonce++;
    }
  }

  private getVoiceForProfile(profileId: ProfileId): string {
    const isHindiMode = this.activeRawLangCode === 'hinglish' || this.activeLangCode === 'hi';
    const bank = LANGUAGE_VOICE_BANKS[this.activeLangCode] || LANGUAGE_VOICE_BANKS.hi;
    const pickMale = (idx: number) =>
      isHindiMode ? 'hi-IN-MadhurNeural' : bank.male[idx] || bank.male[0];
    const pickFemale = (idx: number) =>
      isHindiMode ? 'hi-IN-SwaraNeural' : bank.female[idx] || bank.female[0];
    if (this.voicePersona === 'male' || this.voicePersona === 'deep_male') return pickMale(0);
    if (this.voicePersona === 'female' || this.voicePersona === 'young_female' || this.voicePersona === 'child') {
      return pickFemale(0);
    }
    if (this.voicePersona !== 'auto' && CHARACTER_PROFILES[this.voicePersona as ProfileId]) {
      const p = CHARACTER_PROFILES[this.voicePersona as ProfileId];
      return p.gender === 'M' ? pickMale(1) : pickFemale(1);
    }

    const prof = CHARACTER_PROFILES[profileId];
    return prof.gender === 'M' ? pickMale(0) : pickFemale(0);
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
    this.vaultStoredCues.clear();
    this.prewarmNonce++;
    this.lastSpokenCueIndex = -1;
    this.lastSpokenNormText = '';
    this.lastSpokenWallMs = 0;
    this.nextMaleIdx = 0;
    this.nextFemaleIdx = 0;
    this.lastUnlabeledProfileIdx = 0;
    this.lastCueEndSec = -10;
    this.emitVaultProgress();
    void this.hydrateVaultProgressFromIdb();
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

        // BGM Bed output gain (38% while speaking, 45% idle)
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

        // Wet path: Real Stereo Mid-Side (L - R) Center-Vocal Phase Canceller + -24dB Vocal Notches
        const wetGain = ctx.createGain();
        wetGain.gain.value = 0.0;
        this.midSideCancellerGain = wetGain;

        const splitter = ctx.createChannelSplitter(2);
        const merger = ctx.createChannelMerger(2);
        const lGain = ctx.createGain();
        lGain.gain.value = 1.0;
        const rInvert = ctx.createGain();
        rInvert.gain.value = -1.0;
        const rGain = ctx.createGain();
        rGain.gain.value = 1.0;
        const lInvert = ctx.createGain();
        lInvert.gain.value = -1.0;
        const sideGain = ctx.createGain();
        sideGain.gain.value = 0.72;
        this.splitterNode = splitter;
        this.mergerNode = merger;
        this.invertLeftGain = lGain;
        this.invertRightGain = rInvert;

        // Stereo (L - R) into left output & (R - L) into right output cancels panned-center dialogue on BOTH channels while keeping stereo BGM
        srcNode.connect(splitter);
        splitter.connect(lGain, 0);
        splitter.connect(rInvert, 1);
        lGain.connect(merger, 0, 0);
        rInvert.connect(merger, 0, 0);
        splitter.connect(rGain, 1);
        splitter.connect(lInvert, 0);
        rGain.connect(merger, 0, 1);
        lInvert.connect(merger, 0, 1);
        merger.connect(sideGain);

        const nLow = ctx.createBiquadFilter();
        nLow.type = 'peaking';
        nLow.frequency.value = 550;
        nLow.Q.value = 1.4;
        nLow.gain.value = -24;

        const nMid = ctx.createBiquadFilter();
        nMid.type = 'peaking';
        nMid.frequency.value = 1350;
        nMid.Q.value = 1.4;
        nMid.gain.value = -24;

        const nHigh = ctx.createBiquadFilter();
        nHigh.type = 'peaking';
        nHigh.frequency.value = 2500;
        nHigh.Q.value = 1.4;
        nHigh.gain.value = -24;

        this.vocalNotchLow = nLow;
        this.vocalNotchMid = nMid;
        this.vocalNotchHigh = nHigh;

        // Warm Ambient OST Bass (180 Hz, +3.5 dB) & Crisp Sparkle (4800 Hz, +3 dB) for BGM Bed
        const bassShelf = ctx.createBiquadFilter();
        bassShelf.type = 'lowshelf';
        bassShelf.frequency.value = 180;
        bassShelf.gain.value = 3.5;
        this.subBassPreserveFilter = bassShelf;

        const trebleShelf = ctx.createBiquadFilter();
        trebleShelf.type = 'highshelf';
        trebleShelf.frequency.value = 4800;
        trebleShelf.gain.value = 3.0;
        this.ambiencePreserveFilter = trebleShelf;

        const notchedCenterBed = ctx.createGain();
        notchedCenterBed.gain.value = 0.28;

        srcNode.connect(nLow);
        nLow.connect(nMid);
        nMid.connect(nHigh);
        nHigh.connect(notchedCenterBed);
        notchedCenterBed.connect(bassShelf);
        sideGain.connect(bassShelf);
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

    // Silence original speech vocals while keeping BGM audible (side L-R / R-L + deep vocal notches when CORS-safe)
    const hasGraph = this.ensureVideoBgmGraph();

    if (
      hasGraph &&
      this.audioCtx &&
      this.midSideDryGain &&
      this.midSideCancellerGain &&
      this.videoGainNode
    ) {
      const now = this.audioCtx.currentTime;
      const targetGain = speakingNow ? 0.34 : 0.40;
      const notchDepth = speakingNow ? -28 : -20;
      if (this.vocalNotchLow) this.vocalNotchLow.gain.setTargetAtTime(notchDepth, now, 0.03);
      if (this.vocalNotchMid) this.vocalNotchMid.gain.setTargetAtTime(notchDepth, now, 0.03);
      if (this.vocalNotchHigh) this.vocalNotchHigh.gain.setTargetAtTime(notchDepth, now, 0.03);
      this.midSideDryGain.gain.setTargetAtTime(0.0, now, 0.04);
      this.midSideCancellerGain.gain.setTargetAtTime(1.0, now, 0.04);
      this.videoGainNode.gain.setTargetAtTime(targetGain, now, 0.05);
      // Lock attachedVideo.volume at 1.0 (100%) when WebAudio graph controls BGM bed
      try {
        this.attachedVideo.dataset.afpInternalDuck = '0';
        if (this.attachedVideo.muted) this.attachedVideo.muted = false;
        if (this.attachedVideo.volume < 0.99) this.attachedVideo.volume = 1.0;
      } catch {}
    } else {
      // Non-CORS fallback: mute original voice completely during active dub speech while tagging afpInternalDuck so UI slider stays locked at 100%
      try {
        this.attachedVideo.dataset.afpInternalDuck = '1';
        this.attachedVideo.muted = false;
        this.attachedVideo.volume = speakingNow ? 0.0 : 0.18;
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
        const vid = this.attachedVideo;
        if (vid.dataset.afpInternalDuck === '1') {
          vid.volume = Math.max(0.25, this.originalVideoVolume || 1);
          queueMicrotask(() => {
            try {
              vid.dataset.afpInternalDuck = '0';
            } catch {}
          });
        }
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
      if (this.attachedVideo.dataset.afpInternalDuck !== '1') {
        this.originalVideoVolume = this.attachedVideo.volume || 1;
      }
    }
    this.applyBgmDucking(false);
    const lookaheadStart =
      currentCueIndex >= 0 ? currentCueIndex : Math.max(0, upcomingCueIndex ?? 0);
    this.prefetchAround(lookaheadStart);
    if (!isPaused && currentCueIndex >= 0 && currentCueIndex < this.cues.length) {
      this.enqueueCue(currentCueIndex);
    }
    void this.prewarmFullEpisodeVault();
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
      // Queue incoming dialogue without interrupting the active utterance mid-sentence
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

      // Character Persona assignment across all 15 studio voice personas + auto acoustic & cast cue
      const acousticAnalysis = analyzeOriginalAudioAndCue({
        analyser: this.vocalAnalyser,
        audioCtx: this.audioCtx,
        text: seg,
        speakerMap: this.speakerMap,
      });

      if (this.voicePersona === 'male') {
        explicitGender = 'M';
        profileId = 'Romantic_Prince';
      } else if (this.voicePersona === 'deep_male') {
        explicitGender = 'M';
        profileId = 'Emperor';
      } else if (this.voicePersona === 'female') {
        explicitGender = 'F';
        profileId = 'Empress';
      } else if (this.voicePersona === 'child') {
        explicitGender = 'F';
        profileId = 'Child_Char';
      } else if (this.voicePersona === 'young_female') {
        explicitGender = 'F';
        profileId = 'Young_Concubine';
      } else if (this.voicePersona !== 'auto' && CHARACTER_PROFILES[this.voicePersona as ProfileId]) {
        profileId = this.voicePersona as ProfileId;
        explicitGender = CHARACTER_PROFILES[profileId].gender;
      } else if (!profileId) {
        if (acousticAnalysis.suggestedProfile) {
          profileId = acousticAnalysis.suggestedProfile;
          explicitGender = CHARACTER_PROFILES[profileId].gender;
        } else {
          const chosenGender = explicitGender || (idx === 0 ? liveAcousticGender || acousticAnalysis.gender : null);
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
      }

      // Clean all bracketed SFX, Hindi/Hinglish/English noise cues, and speaker labels before speaking
      text = cleanSpokenTextForDub(text);
      if (this.activeRawLangCode === 'hinglish') {
        text = convertToNaturalHinglish(text);
      }
      if (!text || isNonSpeechCaption(text)) return;
      const emo = detectEmotionModifiers(text);
      turns.push({
        text,
        profileId,
        explicitGender,
        emotion: acousticAnalysis.emotion !== 'calm' ? acousticAnalysis.emotion : emo.emotion,
        pitchMult: emo.pitchMult,
        volumeMult: emo.volumeMult,
        rateMult: emo.rateMult,
      });
    });

    return turns;
  }

  private getCacheKey(cueIndex: number, turnIdx: number, turn: DialogueTurn): string {
    return `${this.vaultDramaId}:ep${this.vaultEpNum}:${this.vaultSubHash}:${this.activeRawLangCode}:${this.voicePersona}:${cueIndex}:${turnIdx}:${turn.profileId}:${turn.text}`;
  }

  // Sequentially pre-synthesize the entire episode into IndexedDB AsiaFlixFanDubVault_v2 so seeks play in 0ms
  public async prewarmFullEpisodeVault(): Promise<void> {
    if (!this.enabled || this.cues.length === 0) return;
    const myNonce = ++this.prewarmNonce;
    for (let i = 0; i < this.cues.length; i++) {
      if (!this.enabled || myNonce !== this.prewarmNonce) return;
      const turns = this.parseCueDialogueTurns(i);
      if (turns.length === 0) {
        this.vaultStoredCues.add(i);
        this.emitVaultProgress();
        continue;
      }
      for (let tIdx = 0; tIdx < turns.length; tIdx++) {
        if (!this.enabled || myNonce !== this.prewarmNonce) return;
        const turn = turns[tIdx];
        const key = this.getCacheKey(i, tIdx, turn);
        if (!this.cache.has(key)) {
          const prom = this.fetchAndDecodeTurn(turn, i, tIdx);
          this.cache.set(key, prom);
          await prom;
        } else {
          await this.cache.get(key);
        }
      }
    }
  }

  // Pre-fetch & decode next 20 cues ahead smoothly via parallel workers so every line starts at 0ms delay
  private prefetchAround(cueIndex: number): void {
    const start = Math.max(0, cueIndex);
    const end = Math.min(this.cues.length - 1, start + 19);
    const pendingJobs: Array<{ i: number; tIdx: number; turn: DialogueTurn; key: string }> = [];

    for (let i = start; i <= end; i++) {
      const turns = this.parseCueDialogueTurns(i);
      turns.forEach((turn, tIdx) => {
        const key = this.getCacheKey(i, tIdx, turn);
        this.preDecodedTextMap.set(`${i}:${tIdx}`, turn.text);
        if (!this.cache.has(key)) {
          pendingJobs.push({ i, tIdx, turn, key });
        }
      });
    }

    if (pendingJobs.length === 0) return;

    // Immediately kick off the next 4 cues right away for 0ms latency, then worker-pool the remaining 16
    const immediate = pendingJobs.splice(0, 4);
    for (const job of immediate) {
      this.cache.set(job.key, this.fetchAndDecodeTurn(job.turn, job.i, job.tIdx));
    }
    if (pendingJobs.length > 0) {
      const workerCount = Math.min(3, pendingJobs.length);
      for (let w = 0; w < workerCount; w++) {
        void (async () => {
          while (pendingJobs.length > 0 && this.enabled) {
            const job = pendingJobs.shift();
            if (!job || this.cache.has(job.key)) continue;
            const p = this.fetchAndDecodeTurn(job.turn, job.i, job.tIdx);
            this.cache.set(job.key, p);
            await p;
          }
        })();
      }
    }
  }

  private async fetchTtsEndpointWithRetry(
    turn: DialogueTurn,
    selectedVoice: string,
    forcedGender: 'male' | 'female',
    baseRate: number,
    effectivePitch: number
  ): Promise<{ bytes: ArrayBuffer; usedGtxFallback: boolean } | null> {
    const postPayload = JSON.stringify({
      text: turn.text,
      voice: selectedVoice,
      lang: this.activeLangTag,
      persona: this.voicePersona,
      emotion: turn.emotion,
      rate: baseRate,
      pitch: effectivePitch,
    });

    const qsBase = new URLSearchParams({
      text: turn.text,
      voice: selectedVoice,
      gender: forcedGender,
      persona: this.voicePersona,
      emotion: turn.emotion,
      lang: this.activeLangCode || 'hi',
      rate: String(baseRate),
      pitch: String(effectivePitch),
    });

    const attempts: Array<(signal: AbortSignal) => Promise<Response>> = [
      (signal) =>
        fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: postPayload,
          signal,
        }),
      (signal) => fetch(`/api/neural-tts?${qsBase.toString()}`, { signal }),
      (signal) => fetch(`/api/neural-tts?${qsBase.toString()}&provider=gtx`, { signal }),
    ];

    for (const doFetch of attempts) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 900);
      try {
        const resp = await doFetch(controller.signal);
        clearTimeout(timer);
        if (!resp.ok) continue;
        const arr = await resp.arrayBuffer();
        if (arr.byteLength > 0) {
          const providerHeader = (resp.headers.get('X-TTS-Provider') || '').toLowerCase();
          return { bytes: arr, usedGtxFallback: providerHeader === 'gtx' };
        }
      } catch {
        clearTimeout(timer);
        // silently move to next TTS endpoint without blocking playback
      }
    }
    return null;
  }

  private async ensureTranslatedSpeechText(rawText: string): Promise<string> {
    const clean = (rawText || '').trim();
    if (!clean) return '';
    const wantsHindiOrHinglish = this.activeRawLangCode === 'hinglish' || this.activeLangCode === 'hi';
    const hasDevanagari = /[\u0900-\u097F]/.test(clean);

    if (wantsHindiOrHinglish && !hasDevanagari && clean.length >= 2) {
      const cKey = `${this.activeRawLangCode}:${clean}`;
      const hit = this.translatedLineCache.get(cKey);
      if (hit) return hit;

      const formatResult = (hiText: string): string => {
        const finalLine =
          this.activeRawLangCode === 'hinglish' ? convertToNaturalHinglish(hiText) : hiText;
        this.translatedLineCache.set(cKey, finalLine);
        return finalLine;
      };

      for (let retry = 0; retry < 2; retry++) {
        // Tier 1: Server translation proxy (/api/translate GET)
        try {
          const res = await fetch(
            `/api/translate?text=${encodeURIComponent(clean)}&targetLang=hi`
          );
          if (res.ok) {
            const data = (await res.json()) as { translatedText?: string };
            const hiText = (data?.translatedText || '').trim();
            if (hiText && (/[\u0900-\u097F]/.test(hiText) || hiText.toLowerCase() !== clean.toLowerCase())) {
              return formatResult(hiText);
            }
          }
        } catch {
          // Fall through to direct browser Google GTX call
        }

        // Tier 2: Direct browser Google GTX fallback so English/non-Hindi subtitles ALWAYS translate to Hindi/Hinglish
        try {
          const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=hi&dt=t&q=${encodeURIComponent(
            clean.slice(0, 2000)
          )}`;
          const gtxRes = await fetch(gtxUrl);
          if (gtxRes.ok) {
            const data = (await gtxRes.json()) as unknown[];
            const sentences = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : [];
            const hiText = sentences
              .map((s) => (typeof s?.[0] === 'string' ? s[0] : ''))
              .join('')
              .trim();
            if (hiText) {
              return formatResult(hiText);
            }
          }
        } catch {
          // Retry once silently
        }
        if (retry === 0) {
          await new Promise<void>((r) => setTimeout(r, 250));
        }
      }
    }
    return this.activeRawLangCode === 'hinglish' ? convertToNaturalHinglish(clean) : clean;
  }

  private async fetchAndDecodeTurn(
    turn: DialogueTurn,
    cueIndex = -1,
    turnIdx = 0
  ): Promise<CachedTurnAudio> {
    const translatedText = await this.ensureTranslatedSpeechText(turn.text);
    const preparedTurn: DialogueTurn =
      translatedText && translatedText !== turn.text ? { ...turn, text: translatedText } : turn;

    const profile = CHARACTER_PROFILES[preparedTurn.profileId];
    const effectivePitch = profile.basePitch * preparedTurn.pitchMult;
    const selectedVoice = this.getVoiceForProfile(preparedTurn.profileId);
    const forcedGender =
      this.voicePersona === 'male' || this.voicePersona === 'deep_male'
        ? 'male'
        : this.voicePersona === 'female' || this.voicePersona === 'child' || this.voicePersona === 'young_female'
        ? 'female'
        : profile.gender === 'M'
        ? 'male'
        : 'female';
    const epVaultKey = cueIndex >= 0 ? this.makeEpisodeCueVaultKey(cueIndex, turnIdx) : null;
    const idbKey = `${this.vaultDramaId}__ep_${this.vaultEpNum}__subHash_${this.vaultSubHash}__${this.activeRawLangCode}:${this.voicePersona}:${selectedVoice}:${preparedTurn.text.toLowerCase()}`;

    try {
      const ctx = this.ensureAudioContext();
      const cachedBytes =
        (epVaultKey ? await readTtsBytesFromIdb(epVaultKey) : null) ||
        (await readTtsBytesFromIdb(idbKey));
      if (cachedBytes && cachedBytes.byteLength > 0 && ctx) {
        const decodedCached = await ctx.decodeAudioData(cachedBytes.slice(0));
        if (cueIndex >= 0) {
          this.vaultStoredCues.add(cueIndex);
          this.emitVaultProgress();
        }
        return { buffer: decodedCached, failed: false, usedGtxFallback: false };
      }

      const result = await this.fetchTtsEndpointWithRetry(
        preparedTurn,
        selectedVoice,
        forcedGender,
        profile.baseRate * preparedTurn.rateMult,
        effectivePitch
      );
      if (!result || !ctx) {
        return { buffer: null, failed: true, usedGtxFallback: false };
      }
      void writeTtsBytesToIdb(idbKey, result.bytes, true);
      if (epVaultKey) {
        void writeTtsBytesToIdb(epVaultKey, result.bytes, false);
      }
      if (cueIndex >= 0) {
        this.vaultStoredCues.add(cueIndex);
        this.emitVaultProgress();
      }
      const decoded = await ctx.decodeAudioData(result.bytes.slice(0));
      return { buffer: decoded, failed: false, usedGtxFallback: result.usedGtxFallback };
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
    if (/\[(?:crowd|murmurs?|cheering|gasps?|courtroom|applause|chatter)\]/i.test(cue.text)) {
      this.synthesizeBackgroundCrowdAmbience(
        /cheer|applause/i.test(cue.text) ? 'cheer' : /gasp|shock/i.test(cue.text) ? 'gasp' : 'murmur',
        Math.min(3.5, Math.max(1.4, cueDuration))
      );
    }
    const turns = this.parseCueDialogueTurns(cueIndex, acousticGender);
    if (turns.length === 0) return;

    turns.forEach((turn, tIdx) => {
      const key = this.getCacheKey(cueIndex, tIdx, turn);
      if (this.queuedCueKeys.has(key)) return;
      this.queuedCueKeys.add(key);
      if (!this.cache.has(key)) {
        this.cache.set(key, this.fetchAndDecodeTurn(turn, cueIndex, tIdx));
      }
      this.turnQueue.push({ cueIndex, turnIdx: tIdx, cueDuration, turn, key });
    });

    if (!this.isSpeaking) {
      void this.drainQueue();
    }
  }

  /**
   * Layered stereo crowd murmur / gasps / cheering ambience bed with soft WebAudio reverb.
   */
  public synthesizeBackgroundCrowdAmbience(
    mood: 'murmur' | 'cheer' | 'gasp' = 'murmur',
    durationSec = 2.4
  ): void {
    const ctx = this.ensureAudioContext();
    if (!ctx || !this.enabled) return;
    try {
      const len = Math.floor(ctx.sampleRate * Math.max(0.9, Math.min(4.0, durationSec)));
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99 * b0 + white * 0.05;
          b1 = 0.96 * b1 + white * 0.08;
          b2 = 0.85 * b2 + white * 0.12;
          const env =
            Math.sin((Math.PI * i) / len) *
            (mood === 'cheer' ? 0.22 : mood === 'gasp' ? 0.19 : 0.12);
          const wave = Math.sin((i / ctx.sampleRate) * (mood === 'cheer' ? 280 : 145) + ch * 1.4);
          data[i] = (b0 + b1 * 0.6 + b2 * 0.25 + wave * 0.04) * env;
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = mood === 'cheer' ? 980 : mood === 'gasp' ? 760 : 520;
      bp.Q.value = 0.8;
      const pan = ctx.createStereoPanner();
      pan.pan.value = mood === 'gasp' ? 0.15 : -0.1;
      const g = ctx.createGain();
      g.gain.value = 0.14;
      src.connect(bp);
      bp.connect(pan);
      pan.connect(g);
      g.connect(ctx.destination);
      src.start();
    } catch {}
  }

  private async drainQueue(): Promise<void> {
    if (this.isSpeaking || !this.enabled) return;

    const currentVidTime = this.attachedVideo?.currentTime;
    while (this.turnQueue.length > 0) {
      const peek = this.turnQueue[0];
      const cue = this.cues[peek.cueIndex];
      if (
        typeof currentVidTime === 'number' &&
        Number.isFinite(currentVidTime) &&
        cue &&
        cue.end > 0 &&
        currentVidTime > cue.end + 0.35
      ) {
        this.turnQueue.shift();
        continue;
      }
      break;
    }

    const nextItem = this.turnQueue.shift();

    if (!nextItem) {
      this.applyBgmDucking(false);
      return;
    }

    this.isSpeaking = true;
    const gen = this.generationId;
    this.applyBgmDucking(true);

    let cacheEntry = await (this.cache.get(nextItem.key) ||
      this.fetchAndDecodeTurn(nextItem.turn, nextItem.cueIndex, nextItem.turnIdx));

    if ((!cacheEntry.buffer || cacheEntry.failed) && this.enabled && gen === this.generationId) {
      const retryEntry = await this.fetchAndDecodeTurn(nextItem.turn, nextItem.cueIndex, nextItem.turnIdx);
      if (retryEntry.buffer) {
        cacheEntry = retryEntry;
        this.cache.set(nextItem.key, Promise.resolve(retryEntry));
      }
    }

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
    }

    if (gen === this.generationId) {
      this.isSpeaking = false;
      if (this.turnQueue.length > 0 && this.enabled) {
        await new Promise<void>((r) => setTimeout(r, 90));
        if (this.enabled && gen === this.generationId) {
          void this.drainQueue();
        }
      } else if (this.enabled) {
        this.duckHoldTimer = setTimeout(() => {
          if (!this.isSpeaking && this.enabled) {
            this.applyBgmDucking(false);
          }
        }, 200);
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
        // Natural conversational speed clamping (1.0x - 1.15x) so dialogues never sound rushed or cut off
        const naturalTtsDur = buffer.duration || 2.2;
        const requiredRate = Math.min(1.15, Math.max(1.0, naturalTtsDur / Math.max(0.85, cueDuration * 0.92)));
        const targetRate = requiredRate * this.videoPlaybackRate;

        const isGtxMaleShift = usedGtxFallback && profile.gender === 'M';
        const isGtxDeepShift =
          usedGtxFallback &&
          (turn.profileId === 'Deep_Male_Char' || turn.profileId === 'Emperor' || this.voicePersona === 'deep_male');
        const isYouthOrChild =
          turn.profileId === 'Child_Char' || this.voicePersona === 'child';

        const effectiveRate = Math.min(1.15 * Math.max(1, this.videoPlaybackRate), Math.max(1.0, targetRate));
        source.playbackRate.value = effectiveRate;

        if (typeof source.detune !== 'undefined') {
          const emotionCents = Math.round((turn.pitchMult - 1) * 90);
          const personaDetune = isGtxDeepShift
            ? -140
            : isGtxMaleShift
            ? -90
            : isYouthOrChild
            ? usedGtxFallback
              ? 85
              : 55
            : Math.max(-90, Math.min(65, profile.detuneCents));
          source.detune.value = personaDetune + emotionCents;
        }

        const itemGain = ctx.createGain();
        itemGain.gain.value = Math.min(1.38, turn.volumeMult);

        if (isGtxMaleShift || isGtxDeepShift || turn.profileId === 'Emperor') {
          const maleFormantShelf = ctx.createBiquadFilter();
          maleFormantShelf.type = 'lowshelf';
          maleFormantShelf.frequency.value = isGtxDeepShift || turn.profileId === 'Emperor' ? 145 : 165;
          maleFormantShelf.gain.value = isGtxDeepShift || turn.profileId === 'Emperor' ? 5 : 3.5;
          source.connect(maleFormantShelf);
          maleFormantShelf.connect(itemGain);
          itemGain.connect(gain);
        } else if (isYouthOrChild) {
          const childWarmth = ctx.createBiquadFilter();
          childWarmth.type = 'peaking';
          childWarmth.frequency.value = 420;
          childWarmth.Q.value = 0.9;
          childWarmth.gain.value = 2.8;
          const childSoften = ctx.createBiquadFilter();
          childSoften.type = 'highshelf';
          childSoften.frequency.value = 5200;
          childSoften.gain.value = -2.5;
          source.connect(childWarmth);
          childWarmth.connect(childSoften);
          childSoften.connect(itemGain);
          itemGain.connect(gain);
        } else {
          source.connect(itemGain);
          itemGain.connect(gain);
        }
        this.activeSource = source;
        this.activeSpeechStartedAtMs = Date.now();
        this.activeSpeechExpectedMs = Math.max(400, (naturalTtsDur / effectiveRate) * 1000);

        source.onended = () => {
          if (this.activeSource === source) {
            this.activeSource = null;
          }
          this.activeSpeechStartedAtMs = 0;
          this.activeSpeechExpectedMs = 0;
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
