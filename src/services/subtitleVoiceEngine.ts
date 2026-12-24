import {
  SubtitleCue,
  convertToNaturalHinglish,
  trackAudioVaultUsageMB,
  fetchSubtitleTextWithFallback,
  parseSrtOrVttContent,
} from './vipPlayerHelper';
import { canStartAudioContext } from './audioGestureGate';

export type ProfileId =
  | 'LEAD_MALE'
  | 'LEAD_FEMALE'
  | 'SUPPORT_MALE_AUTHORITY'
  | 'SUPPORT_FEMALE_YOUTH'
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

export const CORE_4_PERSONAS: ProfileId[] = [
  'LEAD_MALE',
  'LEAD_FEMALE',
  'SUPPORT_MALE_AUTHORITY',
  'SUPPORT_FEMALE_YOUTH',
];

export const DUBBER_16_PERSONAS: ProfileId[] = [
  'LEAD_MALE',
  'LEAD_FEMALE',
  'SUPPORT_MALE_AUTHORITY',
  'SUPPORT_FEMALE_YOUTH',
  'Emperor',
  'Empress',
  'Romantic_Prince',
  'Young_Concubine',
  'Chief_Justice',
  'Noble_Duke',
  'Lady_In_Waiting',
  'Young_Lord',
  'Queen_Dowager',
  'Cunning_Minister',
  'Noble_Lady',
  'Child_Char',
];

export const STUDIO_15_PERSONAS: ProfileId[] = [
  'LEAD_MALE',
  'LEAD_FEMALE',
  'SUPPORT_MALE_AUTHORITY',
  'SUPPORT_FEMALE_YOUTH',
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
  LEAD_MALE: { id: 'LEAD_MALE', label: 'Hero / Male Lead', voice: 'hi-IN-MadhurNeural', baseRate: 0.98, basePitch: 1.00, detuneCents: -10, gender: 'M' },
  LEAD_FEMALE: { id: 'LEAD_FEMALE', label: 'Heroine / Female Lead', voice: 'en-US-AvaMultilingualNeural', baseRate: 1.00, basePitch: 1.02, detuneCents: 10, gender: 'F' },
  SUPPORT_MALE_AUTHORITY: { id: 'SUPPORT_MALE_AUTHORITY', label: 'Senior Authority / Elder', voice: 'hi-IN-MadhurNeural', baseRate: 0.94, basePitch: 0.96, detuneCents: -25, gender: 'M' },
  SUPPORT_FEMALE_YOUTH: { id: 'SUPPORT_FEMALE_YOUTH', label: 'Supporting Youth / Friend', voice: 'en-US-AvaMultilingualNeural', baseRate: 1.04, basePitch: 1.04, detuneCents: 22, gender: 'F' },
  Empress: { id: 'Empress', label: 'Empress / Female Lead', voice: 'en-US-AvaMultilingualNeural', baseRate: 1.00, basePitch: 1.02, detuneCents: 10, gender: 'F' },
  Emperor: { id: 'Emperor', label: 'Emperor / Sovereign', voice: 'hi-IN-MadhurNeural', baseRate: 0.94, basePitch: 0.96, detuneCents: -25, gender: 'M' },
  Romantic_Prince: { id: 'Romantic_Prince', label: 'Romantic Prince / Hero', voice: 'hi-IN-MadhurNeural', baseRate: 0.98, basePitch: 1.00, detuneCents: -10, gender: 'M' },
  Young_Concubine: { id: 'Young_Concubine', label: 'Young Female Lead', voice: 'en-US-AvaMultilingualNeural', baseRate: 1.04, basePitch: 1.04, detuneCents: 20, gender: 'F' },
  Chief_Justice: { id: 'Chief_Justice', label: 'Chief Justice / Elder', voice: 'hi-IN-MadhurNeural', baseRate: 0.94, basePitch: 0.96, detuneCents: -22, gender: 'M' },
  Noble_Duke: { id: 'Noble_Duke', label: 'Noble Duke / Commander', voice: 'en-IN-PrabhatNeural', baseRate: 0.97, basePitch: 0.98, detuneCents: -14, gender: 'M' },
  Lady_In_Waiting: { id: 'Lady_In_Waiting', label: 'Lady-in-Waiting / Friend', voice: 'en-IN-NeerjaNeural', baseRate: 1.02, basePitch: 1.03, detuneCents: 16, gender: 'F' },
  Young_Lord: { id: 'Young_Lord', label: 'Young Lord / Scholar', voice: 'en-IN-PrabhatNeural', baseRate: 1.04, basePitch: 1.04, detuneCents: 22, gender: 'M' },
  Queen_Dowager: { id: 'Queen_Dowager', label: 'Queen Dowager / Matriarch', voice: 'en-IN-NeerjaNeural', baseRate: 0.95, basePitch: 0.98, detuneCents: -12, gender: 'F' },
  Cunning_Minister: { id: 'Cunning_Minister', label: 'Cunning Minister / Advisor', voice: 'en-IN-PrabhatNeural', baseRate: 0.97, basePitch: 0.98, detuneCents: -12, gender: 'M' },
  Noble_Lady: { id: 'Noble_Lady', label: 'Noble Lady / Rival', voice: 'en-US-AvaMultilingualNeural', baseRate: 1.00, basePitch: 1.01, detuneCents: 4, gender: 'F' },
  Royal_Herald: { id: 'Royal_Herald', label: 'Royal Herald / Announcer', voice: 'hi-IN-MadhurNeural', baseRate: 0.99, basePitch: 1.00, detuneCents: 0, gender: 'M' },
  Palace_Guard: { id: 'Palace_Guard', label: 'Palace Guard / Captain', voice: 'hi-IN-MadhurNeural', baseRate: 0.96, basePitch: 0.96, detuneCents: -22, gender: 'M' },
  Maid_Attendant: { id: 'Maid_Attendant', label: 'Maid / Attendant (Adult F)', voice: 'en-IN-NeerjaNeural', baseRate: 1.03, basePitch: 1.03, detuneCents: 18, gender: 'F' },
  Child_Char: { id: 'Child_Char', label: 'Young Character', voice: 'en-US-AvaMultilingualNeural', baseRate: 1.04, basePitch: 1.04, detuneCents: 22, gender: 'F' },
  Male_Lead_1: { id: 'Male_Lead_1', label: 'Romantic Lead (M)', voice: 'hi-IN-MadhurNeural', baseRate: 0.98, basePitch: 1.00, detuneCents: -10, gender: 'M' },
  Male_Char_2: { id: 'Male_Char_2', label: 'Supporting Actor (M)', voice: 'en-IN-PrabhatNeural', baseRate: 1.01, basePitch: 1.01, detuneCents: 8, gender: 'M' },
  Male_Char_3: { id: 'Male_Char_3', label: 'Commander (M)', voice: 'hi-IN-MadhurNeural', baseRate: 0.94, basePitch: 0.96, detuneCents: -24, gender: 'M' },
  Female_Lead_1: { id: 'Female_Lead_1', label: 'Female Lead (F)', voice: 'en-US-AvaMultilingualNeural', baseRate: 1.00, basePitch: 1.02, detuneCents: 10, gender: 'F' },
  Female_Char_2: { id: 'Female_Char_2', label: 'Noble Woman (F)', voice: 'en-IN-NeerjaNeural', baseRate: 0.99, basePitch: 1.00, detuneCents: -6, gender: 'F' },
  Female_Char_3: { id: 'Female_Char_3', label: 'Young Woman (F)', voice: 'en-US-AvaMultilingualNeural', baseRate: 1.04, basePitch: 1.04, detuneCents: 22, gender: 'F' },
  Deep_Male_Char: { id: 'Deep_Male_Char', label: 'Deep Emperor (M)', voice: 'hi-IN-MadhurNeural', baseRate: 0.94, basePitch: 0.96, detuneCents: -25, gender: 'M' },
  Young_Female_Char: { id: 'Young_Female_Char', label: 'Young Female (F)', voice: 'en-US-AvaMultilingualNeural', baseRate: 1.04, basePitch: 1.04, detuneCents: 22, gender: 'F' },
};

const PROFILE_ROTATION: ProfileId[] = [
  'LEAD_FEMALE',
  'LEAD_MALE',
  'SUPPORT_FEMALE_YOUTH',
  'SUPPORT_MALE_AUTHORITY',
];

const MALE_PROFILES: ProfileId[] = [
  'LEAD_MALE',
  'SUPPORT_MALE_AUTHORITY',
  'Romantic_Prince',
  'Emperor',
];

const FEMALE_PROFILES: ProfileId[] = [
  'LEAD_FEMALE',
  'SUPPORT_FEMALE_YOUTH',
  'Empress',
  'Queen_Dowager',
];

const mkVoiceBank = (
  male: string,
  female: string,
  langTag: string,
  altMale?: string,
  altFemale?: string
): { male: [string, string, string]; female: [string, string, string]; langTag: string } => ({
  male: [male, altMale || male, male],
  female: [female, altFemale || female, female],
  langTag,
});

const HI_BANK = {
  male: ['hi-IN-MadhurNeural', 'en-US-AndrewMultilingualNeural', 'en-US-BrianMultilingualNeural'] as [string, string, string],
  female: ['en-US-AvaMultilingualNeural', 'en-US-EmmaMultilingualNeural', 'en-IN-NeerjaExpressiveNeural'] as [string, string, string],
  langTag: 'hi-IN',
};
const EN_IN_BANK = mkVoiceBank('en-IN-PrabhatNeural', 'en-IN-NeerjaExpressiveNeural', 'en-IN', 'en-US-AndrewMultilingualNeural', 'en-US-AvaMultilingualNeural');
const BN_BANK = mkVoiceBank('bn-IN-BashkarNeural', 'bn-IN-TanishaaNeural', 'bn-IN', 'bn-BD-PradeepNeural', 'bn-BD-NabanitaNeural');
const AS_BANK = mkVoiceBank('as-IN-PriyomNeural', 'as-IN-YashicaNeural', 'as-IN', 'bn-IN-BashkarNeural', 'bn-IN-TanishaaNeural');
const UR_BANK = mkVoiceBank('ur-PK-AsadNeural', 'ur-PK-UzmaNeural', 'ur-PK', 'ur-IN-SalmanNeural', 'ur-IN-GulNeural');
const MR_BANK = mkVoiceBank('mr-IN-ManoharNeural', 'mr-IN-AarohiNeural', 'mr-IN', 'hi-IN-MadhurNeural', 'en-US-AvaMultilingualNeural');
const KN_BANK = mkVoiceBank('kn-IN-GaganNeural', 'kn-IN-SapnaNeural', 'kn-IN', 'en-IN-PrabhatNeural', 'en-IN-NeerjaExpressiveNeural');
const NE_BANK = mkVoiceBank('ne-NP-SagarNeural', 'ne-NP-HemkalaNeural', 'ne-NP', 'hi-IN-MadhurNeural', 'en-US-AvaMultilingualNeural');
const RU_BANK = mkVoiceBank('ru-RU-DmitryNeural', 'ru-RU-SvetlanaNeural', 'ru-RU');
const TR_BANK = mkVoiceBank('tr-TR-AhmetNeural', 'tr-TR-EmelNeural', 'tr-TR');
const NG_BANK = mkVoiceBank('en-NG-AbeoNeural', 'en-NG-EzinneNeural', 'en-NG');
const FIL_BANK = mkVoiceBank('fil-PH-AngeloNeural', 'fil-PH-BlessicaNeural', 'fil-PH');

const LANGUAGE_VOICE_BANKS: Record<
  string,
  { male: [string, string, string]; female: [string, string, string]; langTag: string }
> = {
  // 52 Indian & South Asian Languages
  hi: HI_BANK,
  hinglish: HI_BANK,
  anp: HI_BANK,
  as: AS_BANK,
  awa: HI_BANK,
  bfy: HI_BANK,
  bjk: HI_BANK,
  bn: BN_BANK,
  bho: HI_BANK,
  brx: HI_BANK,
  bns: HI_BANK,
  hne: HI_BANK,
  doi: HI_BANK,
  'en-in': EN_IN_BANK,
  gbm: HI_BANK,
  gon: HI_BANK,
  gu: mkVoiceBank('gu-IN-NiranjanNeural', 'gu-IN-DhwaniNeural', 'gu-IN', 'hi-IN-MadhurNeural', 'en-US-AvaMultilingualNeural'),
  bgc: HI_BANK,
  hoc: HI_BANK,
  xnr: HI_BANK,
  kn: KN_BANK,
  ks: mkVoiceBank('ur-IN-SalmanNeural', 'ur-IN-GulNeural', 'ur-IN', 'hi-IN-MadhurNeural', 'en-US-AvaMultilingualNeural'),
  kha: EN_IN_BANK,
  trp: BN_BANK,
  gom: MR_BANK,
  kfy: HI_BANK,
  kru: HI_BANK,
  mag: HI_BANK,
  mai: HI_BANK,
  ml: mkVoiceBank('ml-IN-MidhunNeural', 'ml-IN-SobhanaNeural', 'ml-IN', 'en-IN-PrabhatNeural', 'en-IN-NeerjaNeural'),
  mr: MR_BANK,
  mwr: HI_BANK,
  'mni-mtei': BN_BANK,
  lus: EN_IN_BANK,
  unr: HI_BANK,
  sck: HI_BANK,
  ne: NE_BANK,
  new: NE_BANK,
  or: HI_BANK,
  pah: HI_BANK,
  pa: HI_BANK,
  'pa-arab': UR_BANK,
  raj: HI_BANK,
  sa: HI_BANK,
  sat: HI_BANK,
  sd: UR_BANK,
  si: mkVoiceBank('si-LK-SameeraNeural', 'si-LK-ThiliniNeural', 'si-LK', 'en-IN-PrabhatNeural', 'en-IN-NeerjaNeural'),
  ta: mkVoiceBank('ta-IN-ValluvarNeural', 'ta-IN-PallaviNeural', 'ta-IN', 'en-IN-PrabhatNeural', 'en-IN-NeerjaNeural'),
  te: mkVoiceBank('te-IN-MohanNeural', 'te-IN-ShrutiNeural', 'te-IN', 'en-IN-PrabhatNeural', 'en-IN-NeerjaNeural'),
  tcy: KN_BANK,
  ur: UR_BANK,
  wbr: HI_BANK,

  // 79 Global Languages
  af: mkVoiceBank('af-ZA-WillemNeural', 'af-ZA-AdriNeural', 'af-ZA'),
  sq: mkVoiceBank('sq-AL-IlirNeural', 'sq-AL-AnilaNeural', 'sq-AL'),
  am: mkVoiceBank('am-ET-AmehaNeural', 'am-ET-MekdesNeural', 'am-ET'),
  ar: mkVoiceBank('ar-SA-HamedNeural', 'ar-SA-ZariyahNeural', 'ar-SA'),
  hy: RU_BANK,
  az: mkVoiceBank('az-AZ-BabekNeural', 'az-AZ-BanuNeural', 'az-AZ'),
  eu: mkVoiceBank('es-ES-AlvaroNeural', 'es-ES-ElviraNeural', 'es-ES'),
  be: RU_BANK,
  bs: mkVoiceBank('hr-HR-SreckoNeural', 'hr-HR-GabrijelaNeural', 'bs-BA'),
  bg: mkVoiceBank('bg-BG-BorislavNeural', 'bg-BG-KalinaNeural', 'bg-BG'),
  my: mkVoiceBank('my-MM-ThihaNeural', 'my-MM-NilarNeural', 'my-MM'),
  yue: mkVoiceBank('zh-HK-WanLungNeural', 'zh-HK-HiuMaanNeural', 'zh-HK'),
  ca: mkVoiceBank('ca-ES-EnricNeural', 'ca-ES-JoanaNeural', 'ca-ES'),
  ceb: FIL_BANK,
  zh: mkVoiceBank('zh-CN-YunxiNeural', 'zh-CN-XiaoxiaoNeural', 'zh-CN', 'zh-CN-YunjianNeural', 'zh-CN-XiaoyiNeural'),
  'zh-cn': mkVoiceBank('zh-CN-YunxiNeural', 'zh-CN-XiaoxiaoNeural', 'zh-CN', 'zh-CN-YunjianNeural', 'zh-CN-XiaoyiNeural'),
  'zh-tw': mkVoiceBank('zh-TW-YunJheNeural', 'zh-TW-HsiaoChenNeural', 'zh-TW'),
  hr: mkVoiceBank('hr-HR-SreckoNeural', 'hr-HR-GabrijelaNeural', 'hr-HR'),
  cs: mkVoiceBank('cs-CZ-AntoninNeural', 'cs-CZ-VlastaNeural', 'cs-CZ'),
  da: mkVoiceBank('da-DK-JeppeNeural', 'da-DK-ChristelNeural', 'da-DK'),
  nl: mkVoiceBank('nl-NL-MaartenNeural', 'nl-NL-ColetteNeural', 'nl-NL'),
  en: mkVoiceBank('en-US-AndrewNeural', 'en-US-AriaNeural', 'en-US', 'en-IN-PrabhatNeural', 'en-IN-NeerjaNeural'),
  et: mkVoiceBank('et-EE-KertNeural', 'et-EE-AnuNeural', 'et-EE'),
  tl: FIL_BANK,
  fil: FIL_BANK,
  fi: mkVoiceBank('fi-FI-HarriNeural', 'fi-FI-NooraNeural', 'fi-FI'),
  fr: mkVoiceBank('fr-FR-HenriNeural', 'fr-FR-DeniseNeural', 'fr-FR'),
  gl: mkVoiceBank('gl-ES-RoiNeural', 'gl-ES-SabelaNeural', 'gl-ES'),
  ka: mkVoiceBank('ka-GE-GiorgiNeural', 'ka-GE-EkaNeural', 'ka-GE'),
  de: mkVoiceBank('de-DE-ConradNeural', 'de-DE-KatjaNeural', 'de-DE'),
  el: mkVoiceBank('el-GR-NestorasNeural', 'el-GR-AthinaNeural', 'el-GR'),
  ha: NG_BANK,
  he: mkVoiceBank('he-IL-AvriNeural', 'he-IL-HilaNeural', 'he-IL'),
  iw: mkVoiceBank('he-IL-AvriNeural', 'he-IL-HilaNeural', 'he-IL'),
  hmn: mkVoiceBank('en-US-AndrewNeural', 'en-US-AriaNeural', 'en-US'),
  hu: mkVoiceBank('hu-HU-TamasNeural', 'hu-HU-NoemiNeural', 'hu-HU'),
  is: mkVoiceBank('is-IS-GunnarNeural', 'is-IS-GudrunNeural', 'is-IS'),
  ig: NG_BANK,
  id: mkVoiceBank('id-ID-ArdiNeural', 'id-ID-GadisNeural', 'id-ID'),
  ga: mkVoiceBank('ga-IE-ColmNeural', 'ga-IE-OrlaNeural', 'ga-IE'),
  it: mkVoiceBank('it-IT-DiegoNeural', 'it-IT-ElsaNeural', 'it-IT'),
  ja: mkVoiceBank('ja-JP-KeitaNeural', 'ja-JP-NanamiNeural', 'ja-JP'),
  jw: mkVoiceBank('jv-ID-DimasNeural', 'jv-ID-SitiNeural', 'jv-ID'),
  jv: mkVoiceBank('jv-ID-DimasNeural', 'jv-ID-SitiNeural', 'jv-ID'),
  kk: mkVoiceBank('kk-KZ-DauletNeural', 'kk-KZ-AigulNeural', 'kk-KZ'),
  km: mkVoiceBank('km-KH-PisethNeural', 'km-KH-SreymomNeural', 'km-KH'),
  ko: mkVoiceBank('ko-KR-InJoonNeural', 'ko-KR-SunHiNeural', 'ko-KR', 'ko-KR-HyunsuNeural', 'ko-KR-SunHiNeural'),
  ku: TR_BANK,
  ky: RU_BANK,
  lo: mkVoiceBank('lo-LA-ChanthavongNeural', 'lo-LA-KeomanyNeural', 'lo-LA'),
  lv: mkVoiceBank('lv-LV-NilsNeural', 'lv-LV-EveritaNeural', 'lv-LV'),
  lt: mkVoiceBank('lt-LT-LeonasNeural', 'lt-LT-OnaNeural', 'lt-LT'),
  lb: mkVoiceBank('de-DE-ConradNeural', 'de-DE-KatjaNeural', 'de-DE'),
  mk: mkVoiceBank('mk-MK-AleksandarNeural', 'mk-MK-MarijaNeural', 'mk-MK'),
  ms: mkVoiceBank('ms-MY-OsmanNeural', 'ms-MY-YasminNeural', 'ms-MY'),
  mt: mkVoiceBank('mt-MT-JosephNeural', 'mt-MT-GraceNeural', 'mt-MT'),
  mi: mkVoiceBank('en-NZ-MitchellNeural', 'en-NZ-MollyNeural', 'en-NZ'),
  mn: mkVoiceBank('mn-MN-BataaNeural', 'mn-MN-YesuiNeural', 'mn-MN'),
  no: mkVoiceBank('nb-NO-FinnNeural', 'nb-NO-PernilleNeural', 'nb-NO'),
  nb: mkVoiceBank('nb-NO-FinnNeural', 'nb-NO-PernilleNeural', 'nb-NO'),
  ps: mkVoiceBank('ps-AF-GulNawazNeural', 'ps-AF-LatifaNeural', 'ps-AF'),
  fa: mkVoiceBank('fa-IR-FaridNeural', 'fa-IR-DilaraNeural', 'fa-IR'),
  pl: mkVoiceBank('pl-PL-MarekNeural', 'pl-PL-ZofiaNeural', 'pl-PL'),
  pt: mkVoiceBank('pt-BR-AntonioNeural', 'pt-BR-FranciscaNeural', 'pt-BR'),
  ro: mkVoiceBank('ro-RO-EmilNeural', 'ro-RO-AlinaNeural', 'ro-RO'),
  ru: RU_BANK,
  sr: mkVoiceBank('sr-RS-NicholasNeural', 'sr-RS-SophieNeural', 'sr-RS'),
  sk: mkVoiceBank('sk-SK-LukasNeural', 'sk-SK-ViktoriaNeural', 'sk-SK'),
  sl: mkVoiceBank('sl-SI-RokNeural', 'sl-SI-PetraNeural', 'sl-SI'),
  so: mkVoiceBank('so-SO-MuuseNeural', 'so-SO-UbaxNeural', 'so-SO'),
  es: mkVoiceBank('es-ES-AlvaroNeural', 'es-ES-ElviraNeural', 'es-ES'),
  su: mkVoiceBank('su-ID-JajangNeural', 'su-ID-TutiNeural', 'su-ID'),
  sw: mkVoiceBank('sw-KE-RafikiNeural', 'sw-KE-ZuriNeural', 'sw-KE'),
  sv: mkVoiceBank('sv-SE-MattiasNeural', 'sv-SE-SofieNeural', 'sv-SE'),
  tg: RU_BANK,
  th: mkVoiceBank('th-TH-NiwatNeural', 'th-TH-PremwadeeNeural', 'th-TH'),
  tr: TR_BANK,
  tk: TR_BANK,
  uk: mkVoiceBank('uk-UA-OstapNeural', 'uk-UA-PolinaNeural', 'uk-UA'),
  uz: mkVoiceBank('uz-UZ-SardorNeural', 'uz-UZ-MadinaNeural', 'uz-UZ'),
  vi: mkVoiceBank('vi-VN-NamMinhNeural', 'vi-VN-HoaiMyNeural', 'vi-VN'),
  cy: mkVoiceBank('cy-GB-AledNeural', 'cy-GB-NiaNeural', 'cy-GB'),
  yo: NG_BANK,
  zu: mkVoiceBank('zu-ZA-ThembaNeural', 'zu-ZA-ThandoNeural', 'zu-ZA'),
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
  bytes: ArrayBuffer | null;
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
  const maleFirstPersonPatterns = [
    // Highest-signal strict first-person Hindi verb gender cues
    /लाऊँगा|लाऊंगा|करूँगा|करूंगा|जाऊँगा|जाऊंगा|बोलूँगा|बोलूंगा|देखूँगा|देखूंगा|दूंगा|दूँगा|लूंगा|लूँगा|रहूँगा|रहूंगा|बताऊँगा|बताऊंगा|आऊँगा|आऊंगा/,
    /सकता\s*(?:हूँ|हुँ|था|होगा)?(?:\s|$|[।,!?.])/,
    /रहा\s*(?:हूँ|हुँ|था|होगा|बानी|बा)/,
    /गया\s*(?:था|हूँ|हुँ)|आया\s*(?:हूँ|हुँ|था)|हुआ\s*(?:हूँ|हुँ|था)|बैठा\s*(?:हूँ|हुँ|था)|खड़ा\s*(?:हूँ|हुँ|था)/,
    /(?:भाई|बेटा|पिता|पति)\s*हूँ/,
    /मैं\s+(?:करता|जानता|समझता|सोचता|सकता)/,
    /हम\s+(?:करैत\s+छी|जा\s+रहल\s+छी|जा\s+रहल\s+बानी|करतानी|कइनी\s+ह|भाइयो)/,
    /हमारी\s+पत्नी|हमर\s+कनियाँ|हमर\s+मेहरारू/,
    // Urdu
    /رہا\s*(?:ہوں|تھا|ہوگا)|کروں\s*گا|جاؤں\s*گا|آیا\s*ہوں|میں\s+کرتا/,
    // Bengali
    /আমার\s+(?:স্ত্রী|ছেলে)|আমি\s+(?:একজন\s+পুরুষ|ছেলে)/,
    // English explicit self-reference & markers (never bare addressee words!)
    /\[(?:M|Male)\b[^\]]*\]/i,
    /\b(?:i am a man|i'm a man|as a father|as your brother|i'm your brother|i am the emperor|i am the king|i am the chairman|my wife)\b/i,
  ];
  const femaleFirstPersonPatterns = [
    // Highest-signal strict first-person Hindi verb gender cues
    /लाऊँगी|लाऊंगी|करूँगी|करूंगी|जाऊँगी|जाऊंगी|बोलूँगी|बोलूंगी|देखूँगी|देखूंगी|दूंगी|दूँगी|लूंगी|लूँगी|रहूँगी|रहूंगी|बताऊँगी|बताऊंगी|आऊँगी|आऊंगी/,
    /सकती\s*(?:हूँ|हुँ|थी|होगी)?(?:\s|$|[।,!?.])/,
    /रही\s*(?:हूँ|हुँ|थी|होगी|बानी|बा)/,
    /गई\s*(?:थी|हूँ|हुँ)|आई\s*(?:हूँ|हुँ|थी)|हुई\s*(?:हूँ|हुँ|थी)|बैठी\s*(?:हूँ|हुँ|थी)|खड़ी\s*(?:हूँ|हुँ|थी)/,
    /(?:बहन|बेटी|माँ|पत्नी)\s*हूँ/,
    /मैं\s+(?:करती|जानती|समझती|सोचती|सकती)/,
    /हम\s+(?:जा\s+रहल\s+बानी|करती\s+बानी|कइली\s+ह|बनी)/,
    /मेरे\s+पति|हमर\s+पति|हमर\s+सइयाँ|हमर\s+बलम/,
    // Urdu
    /رہی\s*(?:ہوں|تھی|ہوگی)|کروں\s*گی|جاؤں\s*گی|آئی\s*ہوں|میں\s+کرتی/,
    // Bengali
    /আমার\s+(?:স্বামী|মেয়ে)|আমি\s+(?:একজন\s+নারী|মেয়ে)/,
    // English explicit self-reference & markers
    /\[(?:F|Female)\b[^\]]*\]/i,
    /\b(?:i am a woman|i'm a woman|as a mother|as your sister|i'm your sister|i am the empress|i am the queen|my husband)\b/i,
  ];

  const isMale = maleFirstPersonPatterns.some((re) => re.test(t));
  const isFemale = femaleFirstPersonPatterns.some((re) => re.test(t));
  if (isMale && !isFemale) return 'M';
  if (isFemale && !isMale) return 'F';
  return null;
}

function detectAddresseeContext(text: string): {
  addressedGender: 'M' | 'F' | null;
  isAuthoritySpeaker: boolean;
  isYouthSpeaker: boolean;
} {
  const low = text.toLowerCase();
  const isAuthoritySpeaker =
    /\b(?:order|guards|arrest|bow|kneel|dismiss|sentence|decree|punish|elder|judge|minister|chairman|ceo|director|doctor)\b|हटाओ|सजा|आदेश|गिरफ्तार|महल/i.test(
      low
    );
  const isYouthSpeaker =
    /\b(?:yaar|dost|bestie|oppa|unnie|noona|hyung|bhaiyya|didi|bhaiya|please\s+help|oh\s+no|really\?)\b|यार|दोस्त|भैया|दीदी|प्लीज/i.test(
      low
    );
  const addressesFemale = /\b(?:ma'am|madam|miss|queen|princess|her\s+highness|didi|behen|sister|lady|heroine)\b|महारानी|राजकुमारी|बहन/i.test(
    low
  );
  const addressesMale = /\b(?:sir|mr|your\s+majesty|king|prince|brother|bhai|bhaiya|hero|boss|general|duke)\b|महाराज|साहब|सर|भाई/i.test(
    low
  );
  const addressedGender: 'M' | 'F' | null =
    addressesMale && !addressesFemale ? 'M' : addressesFemale && !addressesMale ? 'F' : null;
  return { addressedGender, isAuthoritySpeaker, isYouthSpeaker };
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
  const rawTrim = (text || '').trim();
  if (!rawTrim) return true;
  // Preserve pure music / SFX tag cues from ever being spoken aloud or translated
  if (/^(\{\\[^}]+\})?\s*[\[(♪♫].*[\])♪♫]\s*$/.test(rawTrim)) return true;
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

export function fnv1aHash(input: string): string {
  const s = (input || '').trim();
  if (!s) return '0';
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function hashSubtitleUrl(url?: string): string {
  const s = (url || '').trim();
  if (!s) return 'default';
  return fnv1aHash(s);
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

export async function getAutoSubtitles(
  dramaId: string,
  epNum: number,
  seasonNum = 1
): Promise<SubtitleCue[]> {
  const cleanSeason = Math.max(1, Number(seasonNum) || 1);
  const key = `${dramaId}::s${cleanSeason}::ep${epNum}`;
  const legacyKey = cleanSeason === 1 ? `${dramaId}::ep${epNum}` : '';
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(AUTO_SUB_LS_KEY);
      if (raw) {
        const map = JSON.parse(raw) as Record<string, SubtitleCue[]>;
        if (Array.isArray(map?.[key]) && map[key].length > 0) return map[key];
        if (legacyKey && Array.isArray(map?.[legacyKey]) && map[legacyKey].length > 0) return map[legacyKey];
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

export async function saveAutoSubtitles(
  dramaId: string,
  epNum: number,
  cues: SubtitleCue[],
  seasonNum = 1
): Promise<void> {
  if (!dramaId || !cues || cues.length === 0) return;
  const cleanSeason = Math.max(1, Number(seasonNum) || 1);
  const key = `${dramaId}::s${cleanSeason}::ep${epNum}`;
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

export async function clearAutoSubtitlesOnOfficialUpload(
  dramaId: string,
  epNum: number,
  seasonNum = 1
): Promise<void> {
  const cleanSeason = Math.max(1, Number(seasonNum) || 1);
  const key = `${dramaId}::s${cleanSeason}::ep${epNum}`;
  const legacyKey = cleanSeason === 1 ? `${dramaId}::ep${epNum}` : '';
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(AUTO_SUB_LS_KEY);
      if (raw) {
        const map = JSON.parse(raw) as Record<string, SubtitleCue[]>;
        let dirty = false;
        if (map && key in map) {
          delete map[key];
          dirty = true;
        }
        if (legacyKey && map && legacyKey in map) {
          delete map[legacyKey];
          dirty = true;
        }
        if (dirty) localStorage.setItem(AUTO_SUB_LS_KEY, JSON.stringify(map));
      }
    } catch {}
  }
  const db = await openAutoSubIdb();
  if (!db) return;
  try {
    const tx = db.transaction(AUTO_SUB_IDB_STORE, 'readwrite');
    tx.objectStore(AUTO_SUB_IDB_STORE).delete(key);
    if (legacyKey) tx.objectStore(AUTO_SUB_IDB_STORE).delete(legacyKey);
  } catch {}
}

export async function generateAutoEpisodeSubtitles(params: {
  dramaId: string;
  epNum: number;
  seasonNum?: number;
  dramaTitle: string;
  synopsis?: string;
  storyParagraphs?: string[];
  cast?: string[];
  durationSec?: number;
}): Promise<SubtitleCue[]> {
  const cleanSeason = Math.max(1, Number(params.seasonNum) || 1);
  const existing = await getAutoSubtitles(params.dramaId, params.epNum, cleanSeason);
  if (existing.length > 0) return existing;

  const totalDur = Math.max(90, Math.round(params.durationSec || 2100));
  const lead = params.cast?.[0] || 'Hero';
  const coLead = params.cast?.[1] || 'Heroine';
  const elder = params.cast?.[2] || 'Senior Advisor';
  const ep = Math.max(1, Number(params.epNum) || 1);
  const seedHash = parseInt(fnv1aHash(`${params.dramaId}:s${cleanSeason}:ep${ep}`), 36) || ep * 17;

  const combinedStory = [
    ...(params.storyParagraphs || []),
    params.synopsis || '',
  ]
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const rawSentences = combinedStory
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16 && s.length <= 160);

  const epAnglePrompts: string[][] = [
    [
      `${params.dramaTitle} Season ${cleanSeason} Episode ${ep}: Pehli mulakat aur ek naya raaz!`,
      `${coLead}: Main is baar peeche hatne wali nahi hoon, chahe kuch bhi ho jaye!`,
      `${lead}: Mujhe laga tha tum yeh faisla kabhi nahi logi...`,
      `${elder}: Sab kuch itna aasaan nahi hai jitna tum log samajh rahe ho.`,
      `${coLead}: Sach mere saamne hai, ab jhoot chhupane ka koi fayda nahi.`,
      `${lead}: Main apna wada zaroor poora karunga, bas mujh par bharosa rakho.`,
    ],
    [
      `${params.dramaTitle} Episode ${ep}: TENSION badh rahi hai — naye dushman saamne aa gaye hain.`,
      `${lead}: Episode ${ep} mein jo hua, uske baad sab kuch badal chuka hai!`,
      `${coLead}: Tumne mujhse yeh baat ab tak kyun chhupa kar rakhi thi?`,
      `${elder}: Agar yeh khabar bahar gayi toh poora parivar musibat mein pad jayega.`,
      `${coLead}: Ab chahe toofan aaye ya kuch bhi ho, main sach bol kar rahungi!`,
      `${lead}: Main kisi ko bhi tumhe nuksan nahi pahunchane dunga!`,
    ],
    [
      `${params.dramaTitle} Episode ${ep}: Ek chhupa hua saboot poori baazi palat deta hai.`,
      `${elder}: Faisle ka waqt aa gaya hai — is baar galti ki koi maafi nahi hogi!`,
      `${coLead}: Kya sach mein tumhe lagta hai ki main haar maan lungi?`,
      `${lead}: Nahi, main jaanta hoon tum aakhri saans tak ladogi.`,
      `${coLead}: Par humare paas sirf aaj ki raat bachi hai...`,
      `${lead}: Chalo, milkar is khel ko hamesha ke liye khatam karte hain!`,
    ],
    [
      `${params.dramaTitle} Episode ${ep}: Aakhri mod par dil aur farz ki takkar!`,
      `${coLead}: Agar aaj main chali gayi toh shayad hum phir kabhi na mil sakein.`,
      `${lead}: Main tumhe jaane hi nahi dunga — chahe poori duniya khilaf ho jaye!`,
      `${elder}: Waqt kam hai, jaldi apna aakhri kadam uthao.`,
      `${coLead}: Mujhe tum par poora yakeen hai, chalo aage badhte hain.`,
      `${lead}: Subah hone se pehle har raaz sabke saamne hoga!`,
    ],
  ];

  const baseBank = epAnglePrompts[(ep - 1 + (seedHash % epAnglePrompts.length)) % epAnglePrompts.length];
  let seedLines: string[] = [];
  if (rawSentences.length >= 6) {
    const startOffset = ((ep - 1) * 2) % rawSentences.length;
    const rotated = [...rawSentences.slice(startOffset), ...rawSentences.slice(0, startOffset)];
    seedLines = [
      baseBank[0],
      `${coLead}: ${rotated[0]}`,
      `${lead}: ${rotated[1]}`,
      ...baseBank.slice(2),
      `${elder}: ${rotated[2]}`,
    ];
  } else {
    seedLines = [
      ...baseBank,
      ...rawSentences.slice(0, 3),
    ];
  }

  const cues: SubtitleCue[] = [];
  const stepSec = Math.max(8, Math.floor(Math.min(totalDur - 12, 1800) / Math.max(8, seedLines.length * 2)));
  let t = 5 + ((ep - 1) % 4);
  let idCounter = 1;
  while (t < Math.min(totalDur - 8, 2400) && cues.length < 42) {
    const line = seedLines[(idCounter - 1 + ep - 1) % seedLines.length];
    const cueDur = Math.min(5.5, Math.max(2.6, line.split(/\s+/).length * 0.42));
    cues.push({
      id: idCounter++,
      start: Number(t.toFixed(2)),
      end: Number((t + cueDur).toFixed(2)),
      text: line,
    });
    t += Math.max(cueDur + 2.5, stepSec);
  }

  await saveAutoSubtitles(params.dramaId, params.epNum, cues, cleanSeason);
  return cues;
}

// Lightweight time-domain autocorrelation F0 pitch detector (75Hz - 380Hz)
function estimateF0FromSamples(buf: Float32Array, sampleRate: number): number | null {
  const size = buf.length;
  let rms = 0;
  for (let i = 0; i < size; i++) {
    rms += buf[i] * buf[i];
  }
  rms = Math.sqrt(rms / size);
  if (rms < 0.015) return null; // Too quiet / silence

  const minLag = Math.max(20, Math.floor(sampleRate / 380));
  const maxLag = Math.min(size >> 1, Math.floor(sampleRate / 75));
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

  if (bestCorr < 0.42 || bestLag <= 0) return null;
  const f0 = sampleRate / bestLag;
  return f0 >= 75 && f0 <= 380 ? f0 : null;
}

const AD_VOCAL_GRAPH_MAP = new WeakMap<
  HTMLVideoElement,
  {
    ctx: AudioContext;
    srcNode: MediaElementAudioSourceNode;
    dryGain: GainNode;
    adWetGain: GainNode;
    nMid: BiquadFilterNode;
    nLow: BiquadFilterNode;
    nHigh: BiquadFilterNode;
    bgmGain: GainNode;
  }
>();

function getOrCreateAdVocalGraph(video: HTMLVideoElement) {
  const existing = AD_VOCAL_GRAPH_MAP.get(video);
  if (existing) {
    if (existing.ctx.state === 'suspended' && canStartAudioContext()) {
      existing.ctx.resume().catch(() => {});
    }
    return existing;
  }
  if (typeof window === 'undefined' || !canStartAudioContext()) return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    const srcUrl = video.currentSrc || video.src || '';
    const isSameOrigin =
      srcUrl.startsWith('/') ||
      srcUrl.startsWith('blob:') ||
      srcUrl.startsWith(window.location.origin);
    if (!isSameOrigin && video.crossOrigin !== 'anonymous') {
      return null;
    }
    const ctx = new Ctx();
    const srcNode = ctx.createMediaElementSource(video);

    const dryGain = ctx.createGain();
    dryGain.gain.value = 1.0;
    srcNode.connect(dryGain);
    dryGain.connect(ctx.destination);

    // Center-vocal suppression (-16dB across 300Hz-3400Hz) + 45% Stereo BGM & SFX bed
    const adWetGain = ctx.createGain();
    adWetGain.gain.value = 0.0;

    const splitter = ctx.createChannelSplitter(2);
    const merger = ctx.createChannelMerger(2);
    const lGain = ctx.createGain();
    lGain.gain.value = 1.0;
    const rInv = ctx.createGain();
    rInv.gain.value = -1.0;
    const rGain = ctx.createGain();
    rGain.gain.value = 1.0;
    const lInv = ctx.createGain();
    lInv.gain.value = -1.0;
    const sideGain = ctx.createGain();
    sideGain.gain.value = 0.45;

    srcNode.connect(splitter);
    splitter.connect(lGain, 0);
    splitter.connect(rInv, 1);
    lGain.connect(merger, 0, 0);
    rInv.connect(merger, 0, 0);
    splitter.connect(rGain, 1);
    splitter.connect(lInv, 0);
    rGain.connect(merger, 0, 1);
    lInv.connect(merger, 0, 1);
    merger.connect(sideGain);

    const nLow = ctx.createBiquadFilter();
    nLow.type = 'peaking';
    nLow.frequency.value = 480;
    nLow.Q.value = 1.0;
    nLow.gain.value = -7;

    const nMid = ctx.createBiquadFilter();
    nMid.type = 'peaking';
    nMid.frequency.value = 1100;
    nMid.Q.value = 0.85;
    nMid.gain.value = -16;

    const nHigh = ctx.createBiquadFilter();
    nHigh.type = 'peaking';
    nHigh.frequency.value = 2600;
    nHigh.Q.value = 1.0;
    nHigh.gain.value = -7;

    const centerAtten = ctx.createGain();
    centerAtten.gain.value = 0.34;

    srcNode.connect(nLow);
    nLow.connect(nMid);
    nMid.connect(nHigh);
    nHigh.connect(centerAtten);

    const bgmGain = ctx.createGain();
    bgmGain.gain.value = 0.45;
    centerAtten.connect(bgmGain);
    sideGain.connect(bgmGain);
    bgmGain.connect(adWetGain);
    adWetGain.connect(ctx.destination);

    const bundle = { ctx, srcNode, dryGain, adWetGain, nMid, nLow, nHigh, bgmGain };
    AD_VOCAL_GRAPH_MAP.set(video, bundle);
    return bundle;
  } catch {
    return null;
  }
}

export function applyAdVocalRemoverFilter(video: HTMLVideoElement | null): boolean {
  if (!video) return false;
  const graph = getOrCreateAdVocalGraph(video);
  if (graph) {
    const now = graph.ctx.currentTime;
    graph.dryGain.gain.setTargetAtTime(0.0, now, 0.04);
    graph.adWetGain.gain.setTargetAtTime(1.0, now, 0.04);
    graph.nLow.gain.setTargetAtTime(-7, now, 0.04);
    graph.nMid.gain.setTargetAtTime(-16, now, 0.04);
    graph.nHigh.gain.setTargetAtTime(-7, now, 0.04);
    graph.bgmGain.gain.setTargetAtTime(0.45, now, 0.04);
    try {
      video.dataset.afpInternalDuck = '0';
      video.muted = false;
      if (video.volume < 0.99) video.volume = 1.0;
    } catch {}
    return true;
  }
  // CORS fallback: keep original audio unmuted at soft background duck (~26%) so BGM remains audible without overpowering voice
  try {
    video.dataset.afpInternalDuck = '1';
    video.muted = false;
    video.volume = 0.26;
  } catch {}
  return false;
}

export function silenceVideoForFdTrack(video: HTMLVideoElement | null): void {
  if (!video) return;
  try {
    video.dataset.afpInternalDuck = '0';
    video.muted = true;
    video.volume = 0;
  } catch {}
  const graph = AD_VOCAL_GRAPH_MAP.get(video);
  if (graph) {
    try {
      const now = graph.ctx.currentTime;
      graph.dryGain.gain.setValueAtTime(0.0001, now);
      graph.adWetGain.gain.setValueAtTime(0.0001, now);
      graph.bgmGain.gain.setValueAtTime(0.0001, now);
      graph.dryGain.gain.value = 0.0001;
      graph.adWetGain.gain.value = 0.0001;
      graph.bgmGain.gain.value = 0.0001;
    } catch {}
  }
}

export function restoreAdVocalRemoverFilter(video: HTMLVideoElement | null, userVolume = 1.0, userMuted = false): void {
  if (!video) return;
  const graph = AD_VOCAL_GRAPH_MAP.get(video);
  if (graph) {
    const now = graph.ctx.currentTime;
    graph.adWetGain.gain.setTargetAtTime(0.0, now, 0.04);
    graph.bgmGain.gain.setTargetAtTime(0.45, now, 0.04);
    graph.dryGain.gain.setTargetAtTime(userMuted ? 0.0001 : 1.0, now, 0.04);
  }
  try {
    if (video.dataset.afpInternalDuck === '1') {
      video.dataset.afpInternalDuck = '0';
      video.muted = userMuted;
      video.volume = Math.max(0, Math.min(1, userVolume));
    }
  } catch {}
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
  private activeAudioEl: HTMLAudioElement | null = null;
  private activeBlobUrl: string | null = null;
  private activeBaseLipSyncRate = 1.0;
  private activeAbortControllers = new Set<AbortController>();
  private generationId = 0;

  // WebAudio Center-Vocal Peaking Suppressor (1100Hz, Q=0.85, -11dB) & Stereo BGM Bed
  private attachedVideo: HTMLVideoElement | null = null;
  private boundRateChangeHandler: (() => void) | null = null;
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
  private notchedCenterBedGain: GainNode | null = null;
  private subBassPreserveFilter: BiquadFilterNode | null = null;
  private ambiencePreserveFilter: BiquadFilterNode | null = null;
  private videoGainNode: GainNode | null = null;

  private originalVideoVolume = 1;
  private corsAudioBlocked = false;
  private isExternalAudioMode = false;
  private bgmMode: 'keep_bgm' | 'mute_original' = 'keep_bgm';
  private edge403CooldownUntil = 0;
  private lastDetectedGender: 'M' | 'F' | null = null;
  private videoPlaybackRate = 1;
  private duckHoldTimer: ReturnType<typeof setTimeout> | null = null;
  private pauseGapTimer: ReturnType<typeof setTimeout> | null = null;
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
  private vaultSeasonNum = 1;
  private vaultEpNum = 1;
  private vaultSubHash = 'default';
  private vaultStoredCues = new Set<number>();
  private vaultListeners = new Set<(state: { storedCount: number; totalCues: number }) => void>();
  private prewarmNonce = 0;

  public getSessionKey(): string {
    return `${this.vaultDramaId}__S${this.vaultSeasonNum}__EP${this.vaultEpNum}__LANG_${this.activeRawLangCode}`;
  }

  private abortAllPendingRequests(): void {
    this.activeAbortControllers.forEach((ctrl) => {
      try {
        ctrl.abort();
      } catch {}
    });
    this.activeAbortControllers.clear();
  }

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
        key: `${this.vaultDramaId}_s${this.vaultSeasonNum}_ep_${this.vaultEpNum}`,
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

  public resetForEpisode(dramaId: string, epNum: number, subtitleUrl?: string, seasonNum = 1): void {
    const cleanId = (dramaId || 'ep').replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanSeason = Math.max(1, Number(seasonNum) || 1);
    const cleanEp = Number(epNum) || 1;
    const nextSubHash = hashSubtitleUrl(subtitleUrl);

    this.generationId++;
    this.prewarmNonce++;
    this.abortAllPendingRequests();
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
    this.vaultSeasonNum = cleanSeason;
    this.vaultEpNum = cleanEp;
    this.vaultSubHash = nextSubHash;

    if (this.enabled) {
      this.applyBgmDucking(false);
    }
    this.emitVaultProgress();
    void this.hydrateVaultProgressFromIdb();
  }

  public setEpisodeVaultContext(dramaId: string, epNum: number, subtitleUrl?: string, seasonNum = 1): void {
    const cleanId = (dramaId || 'ep').replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanSeason = Math.max(1, Number(seasonNum) || 1);
    const cleanEp = Number(epNum) || 1;
    const nextSubHash = subtitleUrl !== undefined ? hashSubtitleUrl(subtitleUrl) : this.vaultSubHash;
    if (
      this.vaultDramaId !== cleanId ||
      this.vaultSeasonNum !== cleanSeason ||
      this.vaultEpNum !== cleanEp ||
      this.vaultSubHash !== nextSubHash
    ) {
      this.resetForEpisode(dramaId, epNum, subtitleUrl, cleanSeason);
    }
  }

  private makeEpisodeCueVaultKey(cueIndex: number, turnIdx = 0, cueText = ''): string {
    const textHash = fnv1aHash(`${cueText}:${turnIdx}:${this.voicePersona}`);
    return `${this.vaultDramaId}__S${this.vaultSeasonNum}__EP${this.vaultEpNum}__${this.activeRawLangCode}__cue_${cueIndex}__hash_${textHash}`;
  }

  private async hydrateVaultProgressFromIdb(): Promise<void> {
    const prefix = `${this.vaultDramaId}__S${this.vaultSeasonNum}__EP${this.vaultEpNum}__${this.activeRawLangCode}__cue_`;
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

  public getBgmMode(): 'keep_bgm' | 'mute_original' {
    return this.bgmMode;
  }

  public setBgmMode(mode: 'keep_bgm' | 'mute_original'): void {
    const next = mode === 'mute_original' ? 'mute_original' : 'keep_bgm';
    if (this.bgmMode !== next) {
      this.bgmMode = next;
      if (this.enabled) {
        this.applyBgmDucking(this.isSpeaking);
      }
    }
  }

  public setLanguage(langCode: string, langTag?: string): void {
    const rawLower = (langCode || 'hinglish').trim().toLowerCase();
    const baseToken = rawLower.split('-')[0];
    const normalizedRaw =
      rawLower === 'hinglish' || rawLower === 'hng'
        ? 'hinglish'
        : rawLower === 'hin' || rawLower === 'hindi'
        ? 'hi'
        : LANGUAGE_VOICE_BANKS[rawLower]
        ? rawLower
        : baseToken;
    const cleanCode = normalizedRaw === 'hinglish' ? 'hi' : normalizedRaw;
    const bank =
      LANGUAGE_VOICE_BANKS[normalizedRaw] ||
      LANGUAGE_VOICE_BANKS[cleanCode] ||
      LANGUAGE_VOICE_BANKS[baseToken] ||
      LANGUAGE_VOICE_BANKS.hi;
    const nextTag = langTag || bank.langTag || 'hi-IN';
    if (
      this.activeLangCode !== cleanCode ||
      this.activeRawLangCode !== normalizedRaw ||
      this.activeLangTag !== nextTag
    ) {
      this.activeRawLangCode = normalizedRaw;
      this.activeLangCode = cleanCode;
      this.activeLangTag = nextTag;
      this.generationId++;
      this.abortAllPendingRequests();
      this.stopCurrentSpeechOnly();
      this.cache.clear();
      this.preDecodedTextMap.clear();
      this.queuedCueKeys.clear();
      this.turnQueue = [];
      this.prewarmNonce++;
    }
  }

  private getVoiceForProfile(profileId: ProfileId): string {
    const bank =
      LANGUAGE_VOICE_BANKS[this.activeRawLangCode] ||
      LANGUAGE_VOICE_BANKS[this.activeLangCode] ||
      LANGUAGE_VOICE_BANKS[this.activeLangCode.split('-')[0]] ||
      LANGUAGE_VOICE_BANKS.hi;
    const hashIdx = (id: string) => {
      let h = 0;
      for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
      return Math.abs(h) % 3;
    };
    const pickMale = (idx: number) => bank.male[idx] || bank.male[0];
    const pickFemale = (idx: number) => bank.female[idx] || bank.female[0];
    if (this.voicePersona === 'male') return pickMale(0);
    if (this.voicePersona === 'deep_male') return pickMale(2);
    if (this.voicePersona === 'female') return pickFemale(0);
    if (this.voicePersona === 'young_female' || this.voicePersona === 'child') return pickFemale(1);
    if (this.voicePersona !== 'auto' && CHARACTER_PROFILES[this.voicePersona as ProfileId]) {
      const p = CHARACTER_PROFILES[this.voicePersona as ProfileId];
      const slot = hashIdx(this.voicePersona);
      return p.gender === 'M' ? pickMale(slot) : pickFemale(slot);
    }

    const prof = CHARACTER_PROFILES[profileId];
    const slot = hashIdx(profileId);
    return prof.gender === 'M' ? pickMale(slot) : pickFemale(slot);
  }

  public setExternalAudioMode(active: boolean): void {
    this.isExternalAudioMode = active;
    if (active) {
      this.restoreVideoAudio();
    }
  }

  public setPlaybackRate(rate: number): void {
    const cleanRate = Math.max(0.5, Math.min(2.0, rate || 1));
    this.videoPlaybackRate = cleanRate;
    const effectiveVoiceRate = Math.min(2.4, Math.max(0.5, this.activeBaseLipSyncRate * cleanRate));
    if (this.activeAudioEl) {
      try {
        this.activeAudioEl.preservesPitch = true;
        (this.activeAudioEl as unknown as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
        this.activeAudioEl.playbackRate = effectiveVoiceRate;
      } catch {}
    }
    if (this.activeSource) {
      try {
        this.activeSource.playbackRate.value = effectiveVoiceRate;
      } catch {}
    }
    if (this.enabled && this.cues.length > 0) {
      const curTime = this.attachedVideo?.currentTime ?? 0;
      const idx = this.cues.findIndex((c) => curTime >= c.start && curTime <= c.end);
      const upcoming = idx >= 0 ? idx : this.cues.findIndex((c) => c.start > curTime);
      if (upcoming >= 0) {
        this.prefetchAround(upcoming);
      }
    }
  }

  public setCues(cues: SubtitleCue[]): void {
    this.cues = cues || [];
    this.abortAllPendingRequests();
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
    if (this.attachedVideo && this.boundRateChangeHandler) {
      try {
        this.attachedVideo.removeEventListener('ratechange', this.boundRateChangeHandler);
      } catch {}
    }
    this.detachVideoGraph();
    this.attachedVideo = video;
    if (video) {
      this.originalVideoVolume = video.volume || 1;
      this.videoPlaybackRate = Math.max(0.5, Math.min(2.0, video.playbackRate || 1));
      this.boundRateChangeHandler = () => {
        if (!this.attachedVideo) return;
        this.setPlaybackRate(this.attachedVideo.playbackRate || 1);
      };
      video.addEventListener('ratechange', this.boundRateChangeHandler);
    } else {
      this.boundRateChangeHandler = null;
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined' || !canStartAudioContext()) return null;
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
        const srcNode = AD_VOCAL_GRAPH_MAP.get(this.attachedVideo)?.srcNode
          ? (() => {
              // If AD_VOCAL_GRAPH_MAP already claimed createMediaElementSource on this video, avoid calling it twice
              return null;
            })()
          : ctx.createMediaElementSource(this.attachedVideo);
        if (!srcNode) {
          this.corsAudioBlocked = true;
          return false;
        }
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

        // Wet path: Real-Time Center-Vocal Band Suppression (1100Hz, Q=0.85, -11dB active / 0dB gap) + Stereo BGM/SFX Preservation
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
        sideGain.gain.value = 0.92;
        this.splitterNode = splitter;
        this.mergerNode = merger;
        this.invertLeftGain = lGain;
        this.invertRightGain = rInvert;

        // Stereo side stem (L - R) preserves wide OST music, score & ambient SFX cleanly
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

        // Deep Center-Vocal Notch Bank: suppresses original spoken voice while keeping BGM/SFX alive
        const nMid = ctx.createBiquadFilter();
        nMid.type = 'peaking';
        nMid.frequency.value = 1100;
        nMid.Q.value = 0.7;
        nMid.gain.value = -8;

        const nLow = ctx.createBiquadFilter();
        nLow.type = 'peaking';
        nLow.frequency.value = 420;
        nLow.Q.value = 0.9;
        nLow.gain.value = -4;

        const nHigh = ctx.createBiquadFilter();
        nHigh.type = 'peaking';
        nHigh.frequency.value = 2500;
        nHigh.Q.value = 0.85;
        nHigh.gain.value = -4;

        this.vocalNotchLow = nLow;
        this.vocalNotchMid = nMid;
        this.vocalNotchHigh = nHigh;

        // Warm Ambient OST Bass (180 Hz, +2.5 dB) & Crisp SFX Sparkle (4800 Hz, +2 dB)
        const bassShelf = ctx.createBiquadFilter();
        bassShelf.type = 'lowshelf';
        bassShelf.frequency.value = 180;
        bassShelf.gain.value = 2.5;
        this.subBassPreserveFilter = bassShelf;

        const trebleShelf = ctx.createBiquadFilter();
        trebleShelf.type = 'highshelf';
        trebleShelf.frequency.value = 4800;
        trebleShelf.gain.value = 2.0;
        this.ambiencePreserveFilter = trebleShelf;

        const notchedCenterBed = ctx.createGain();
        notchedCenterBed.gain.value = 0.42;
        this.notchedCenterBedGain = notchedCenterBed;

        srcNode.connect(nMid);
        nMid.connect(nLow);
        nLow.connect(nHigh);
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
      this.notchedCenterBedGain?.disconnect();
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
    this.notchedCenterBedGain = null;
    this.subBassPreserveFilter = null;
    this.ambiencePreserveFilter = null;
    this.videoGainNode = null;
    this.corsAudioBlocked = false;
  }

  // Layer 1 Acoustic Pitch Sample (~45-90ms look-sample from pre-attenuation video audio)
  private detectAcousticPitchGender(): 'M' | 'F' | null {
    if (!this.vocalAnalyser || !this.audioCtx) return null;
    try {
      const sampleBuf = new Float32Array(this.vocalAnalyser.fftSize);
      this.vocalAnalyser.getFloatTimeDomainData(sampleBuf);
      const f0 = estimateF0FromSamples(sampleBuf, this.audioCtx.sampleRate);
      if (f0 === null) return null;
      if (f0 >= 75 && f0 < 162) return 'M';
      if (f0 >= 172 && f0 <= 380) return 'F';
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

    const hasGraph = this.ensureVideoBgmGraph();
    const isMuteOriginal = this.bgmMode === 'mute_original';

    if (
      hasGraph &&
      this.audioCtx &&
      this.midSideDryGain &&
      this.midSideCancellerGain &&
      this.videoGainNode
    ) {
      const now = this.audioCtx.currentTime;
      if (isMuteOriginal) {
        this.midSideDryGain.gain.setTargetAtTime(0.0, now, 0.04);
        this.midSideCancellerGain.gain.setTargetAtTime(0.0, now, 0.04);
        this.videoGainNode.gain.setTargetAtTime(0.0, now, 0.04);
      } else {
        const midNotchDb = speakingNow ? -30 : -8;
        const lowNotchDb = speakingNow ? -24 : -4;
        const highNotchDb = speakingNow ? -24 : -4;
        const centerBedTarget = speakingNow ? 0.12 : 0.42;

        if (this.vocalNotchMid) {
          this.vocalNotchMid.frequency.value = 1100;
          this.vocalNotchMid.Q.value = 0.7;
          this.vocalNotchMid.gain.setTargetAtTime(midNotchDb, now, 0.03);
        }
        if (this.vocalNotchLow) {
          this.vocalNotchLow.frequency.value = 420;
          this.vocalNotchLow.Q.value = 0.9;
          this.vocalNotchLow.gain.setTargetAtTime(lowNotchDb, now, 0.03);
        }
        if (this.vocalNotchHigh) {
          this.vocalNotchHigh.frequency.value = 2500;
          this.vocalNotchHigh.Q.value = 0.85;
          this.vocalNotchHigh.gain.setTargetAtTime(highNotchDb, now, 0.03);
        }
        if (this.notchedCenterBedGain) {
          this.notchedCenterBedGain.gain.setTargetAtTime(centerBedTarget, now, 0.04);
        }
        this.midSideDryGain.gain.setTargetAtTime(0.0, now, 0.04);
        this.midSideCancellerGain.gain.setTargetAtTime(1.0, now, 0.04);
        this.videoGainNode.gain.setTargetAtTime(0.95, now, 0.05);
      }
      // Lock attachedVideo.volume strictly at 1.0 (100%) so WebAudio graph does clean vocal suppression
      try {
        this.attachedVideo.dataset.afpInternalDuck = '0';
        if (this.attachedVideo.muted) this.attachedVideo.muted = false;
        if (this.attachedVideo.volume < 0.99) this.attachedVideo.volume = 1.0;
      } catch {}
    } else {
      // Non-CORS fallback: keep original audio clearly audible in silent gaps and duck softly during speech
      try {
        this.attachedVideo.dataset.afpInternalDuck = '1';
        this.attachedVideo.muted = false;
        this.attachedVideo.volume = isMuteOriginal ? 0.0 : speakingNow ? 0.12 : 0.58;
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
    this.abortAllPendingRequests();
    this.turnQueue = [];
    this.queuedCueKeys.clear();
    this.stopCurrentSpeechOnly();
    this.restoreVideoAudio();
  }

  public onSeekingStop(): void {
    this.generationId++;
    this.abortAllPendingRequests();
    this.turnQueue = [];
    this.queuedCueKeys.clear();
    this.stopCurrentSpeechOnly();
    if (this.enabled) {
      this.applyBgmDucking(false);
    }
  }

  public handleSeek(newCueIndex: number, upcomingCueIndex?: number, isPaused = false): void {
    this.generationId++;
    this.abortAllPendingRequests();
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
    this.abortAllPendingRequests();
    this.stopCurrentSpeechOnly();
    this.turnQueue = [];
    this.queuedCueKeys.clear();
    if (this.enabled) {
      this.applyBgmDucking(false);
    }
  }

  private stopCurrentSpeechOnly(): void {
    if (this.duckHoldTimer) {
      clearTimeout(this.duckHoldTimer);
      this.duckHoldTimer = null;
    }
    if (this.pauseGapTimer) {
      clearTimeout(this.pauseGapTimer);
      this.pauseGapTimer = null;
    }
    if (this.activeAudioEl) {
      try {
        this.activeAudioEl.onended = null;
        this.activeAudioEl.onerror = null;
        this.activeAudioEl.pause();
        this.activeAudioEl.src = '';
      } catch {}
      this.activeAudioEl = null;
    }
    if (this.activeBlobUrl) {
      try {
        URL.revokeObjectURL(this.activeBlobUrl);
      } catch {}
      this.activeBlobUrl = null;
    }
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
    this.activeBaseLipSyncRate = 1.0;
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

      // Check explicit [Narration] prefix -> calm male narrator (hi-IN-MadhurNeural, rate 0.97, pitch 1.0)
      let isNarrationLine = false;
      const narrationMatch = text.match(/^(?:\{\\[^}]+\}\s*)?\[Narration\]\s*(.+)$/i);
      if (narrationMatch) {
        isNarrationLine = true;
        profileId = 'LEAD_MALE';
        explicitGender = 'M';
        text = narrationMatch[1].trim();
      }

      // Strip [Name], [M]/[F]/[Male]/[Female], (Woman)/(Man) cues & lock gender before speaking
      const tagMatch = !isNarrationLine
        ? text.match(/^\[(M[123]?|F[123]?|Male[123]?|Female[123]?)\]\s*(.+)$/i)
        : null;
      if (tagMatch) {
        profileId = this.resolveTagToken(tagMatch[1]);
        explicitGender = tagMatch[1].toUpperCase().startsWith('M') ? 'M' : 'F';
        text = tagMatch[2].trim();
      }
      const parenGenderMatch = !isNarrationLine
        ? text.match(/^\((Woman|Lady|Female|Girl|Man|Boy|Male|Sir|Elder|Emperor|Empress)\)\s*(.+)$/i)
        : null;
      if (parenGenderMatch) {
        const gTok = parenGenderMatch[1].toLowerCase();
        explicitGender = /^(woman|lady|female|girl|empress)$/.test(gTok) ? 'F' : 'M';
        text = parenGenderMatch[2].trim();
      }
      const bracketNameMatch =
        !isNarrationLine && !profileId
          ? text.match(/^\[([A-Za-z][A-Za-z0-9 ._-]{1,22})\]\s*(.+)$/)
          : null;
      if (!profileId && bracketNameMatch) {
        profileId = this.assignNamedProfile(bracketNameMatch[1], explicitGender);
        explicitGender = CHARACTER_PROFILES[profileId].gender;
        text = bracketNameMatch[2].trim();
      }

      // First-person Hindi verb gender is the HIGHEST priority signal
      const grammarGender = detectGrammarGenderFromText(text);
      if (!isNarrationLine && grammarGender) {
        explicitGender = grammarGender;
        if (profileId && CHARACTER_PROFILES[profileId].gender !== grammarGender) {
          profileId = grammarGender === 'M' ? 'LEAD_MALE' : 'LEAD_FEMALE';
        }
      }

      // Named speaker prefix "Emperor: ..." / "Chairman: ..." / "Sovieshu: ..."
      if (!profileId) {
        const nameMatch = text.match(/^([A-Za-z][A-Za-z0-9 ._-]{1,22}):\s+(.+)$/);
        if (nameMatch) {
          profileId = this.assignNamedProfile(nameMatch[1], grammarGender || explicitGender);
          explicitGender = grammarGender || CHARACTER_PROFILES[profileId].gender;
          text = nameMatch[2].trim();
        }
      }

      // Character Persona assignment across 4 canonical profiles + explicit overrides
      const acousticAnalysis = analyzeOriginalAudioAndCue({
        analyser: this.vocalAnalyser,
        audioCtx: this.audioCtx,
        text: seg,
        speakerMap: this.speakerMap,
      });

      if (isNarrationLine) {
        profileId = 'LEAD_MALE';
        explicitGender = 'M';
      } else if (this.voicePersona === 'male') {
        explicitGender = 'M';
        profileId = 'LEAD_MALE';
      } else if (this.voicePersona === 'deep_male') {
        explicitGender = 'M';
        profileId = 'SUPPORT_MALE_AUTHORITY';
      } else if (this.voicePersona === 'female') {
        explicitGender = 'F';
        profileId = 'LEAD_FEMALE';
      } else if (this.voicePersona === 'child' || this.voicePersona === 'young_female') {
        explicitGender = 'F';
        profileId = 'SUPPORT_FEMALE_YOUTH';
      } else if (this.voicePersona !== 'auto' && CHARACTER_PROFILES[this.voicePersona as ProfileId]) {
        profileId = this.voicePersona as ProfileId;
        explicitGender = CHARACTER_PROFILES[profileId].gender;
      } else if (!profileId) {
        if (acousticAnalysis.suggestedProfile && !grammarGender) {
          profileId = acousticAnalysis.suggestedProfile;
          explicitGender = CHARACTER_PROFILES[profileId].gender;
        } else {
          // 1) Strict first-person grammar -> 2) Acoustic pitch (when grammar doesn't contradict) -> 3) Dual-dash alternation
          let chosenGender: 'M' | 'F' | null = grammarGender || explicitGender || null;
          if (!chosenGender && idx === 0 && (liveAcousticGender || acousticAnalysis.gender)) {
            chosenGender = liveAcousticGender || acousticAnalysis.gender;
          }
          // For two-speaker dash cues, alternate Male/Female cleanly when second turn lacks explicit gender
          if (!chosenGender && idx > 0 && segments.length > 1) {
            const prevGender = turns[idx - 1]?.explicitGender || (turns[idx - 1] ? CHARACTER_PROFILES[turns[idx - 1].profileId].gender : null);
            if (prevGender) {
              chosenGender = prevGender === 'M' ? 'F' : 'M';
            }
          }
          // Rolling speaker continuity for brief 1-2 word reaction cues close to the previous line
          const wordCount = text.split(/\s+/).filter(Boolean).length;
          if (!chosenGender && wordCount <= 2 && gapSincePrev <= 1.6 && this.lastDetectedGender) {
            chosenGender = this.lastDetectedGender;
          }

          if (chosenGender === 'M') {
            profileId = 'LEAD_MALE';
            explicitGender = 'M';
          } else if (chosenGender === 'F') {
            profileId = 'LEAD_FEMALE';
            explicitGender = 'F';
          } else {
            if (segments.length > 1 || seg.trim().startsWith('-') || gapSincePrev > 1.25) {
              this.lastUnlabeledProfileIdx = (this.lastUnlabeledProfileIdx + 1) % PROFILE_ROTATION.length;
            }
            profileId = PROFILE_ROTATION[this.lastUnlabeledProfileIdx];
          }
        }
      }

      if (explicitGender) {
        this.lastDetectedGender = explicitGender;
      } else if (profileId) {
        this.lastDetectedGender = CHARACTER_PROFILES[profileId].gender;
      }

      // Strip ASS alignment tags like {\an8} and bracketed SFX before speaking
      text = cleanSpokenTextForDub(text.replace(/\{\\[^}]+\}/g, ' '));
      if (this.activeRawLangCode === 'hinglish') {
        text = convertToNaturalHinglish(text);
      }
      if (!text || isNonSpeechCaption(text)) return;
      const emo = detectEmotionModifiers(text);
      turns.push({
        text,
        profileId: isNarrationLine ? 'LEAD_MALE' : profileId,
        explicitGender,
        emotion: isNarrationLine ? 'calm' : acousticAnalysis.emotion !== 'calm' ? acousticAnalysis.emotion : emo.emotion,
        pitchMult: isNarrationLine ? 1.0 : emo.pitchMult,
        volumeMult: isNarrationLine ? 1.0 : emo.volumeMult,
        rateMult: isNarrationLine ? 0.99 : emo.rateMult, // 0.98 * 0.99 ~= 0.97 calm narrator rate
      });
    });

    return turns;
  }

  private getCacheKey(cueIndex: number, turnIdx: number, turn: DialogueTurn): string {
    return `${this.vaultDramaId}__S${this.vaultSeasonNum}__EP${this.vaultEpNum}__${this.activeRawLangCode}__cue_${cueIndex}__hash_${fnv1aHash(`${turn.text}|${turnIdx}|${turn.profileId}|${this.voicePersona}`)}`;
  }

  // Sequentially pre-synthesize the entire episode into IndexedDB so seeks play in 0ms
  public async prewarmFullEpisodeVault(): Promise<void> {
    if (!this.enabled || this.cues.length === 0) return;
    const myNonce = ++this.prewarmNonce;
    const myEpoch = this.generationId;
    for (let i = 0; i < this.cues.length; i++) {
      if (!this.enabled || myNonce !== this.prewarmNonce || myEpoch !== this.generationId) return;
      const turns = this.parseCueDialogueTurns(i);
      if (turns.length === 0) {
        this.vaultStoredCues.add(i);
        this.emitVaultProgress();
        continue;
      }
      for (let tIdx = 0; tIdx < turns.length; tIdx++) {
        if (!this.enabled || myNonce !== this.prewarmNonce || myEpoch !== this.generationId) return;
        const turn = turns[tIdx];
        const key = this.getCacheKey(i, tIdx, turn);
        if (!this.cache.has(key)) {
          const prom = this.fetchAndDecodeTurn(turn, i, tIdx, myEpoch);
          this.cache.set(key, prom);
          await prom;
        } else {
          await this.cache.get(key);
        }
      }
    }
  }

  // Dynamic playback-speed scaled lookahead pre-fetch window (18s * videoPlaybackRate)
  private prefetchAround(cueIndex: number): void {
    const start = Math.max(0, cueIndex);
    if (start >= this.cues.length) return;
    const speedMult = Math.max(0.5, this.attachedVideo?.playbackRate || this.videoPlaybackRate || 1.0);
    const lookaheadSeconds = 18 * speedMult;
    const anchorTime = this.cues[start]?.start ?? (this.attachedVideo?.currentTime || 0);
    const horizonSec = anchorTime + lookaheadSeconds;
    const myEpoch = this.generationId;
    const pendingJobs: Array<{ i: number; tIdx: number; turn: DialogueTurn; key: string }> = [];

    for (let i = start; i < this.cues.length && i < start + 36; i++) {
      if (i > start + 8 && this.cues[i].start > horizonSec) break;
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

    // Immediately kick off the next 4 cues right away for 0ms latency, then worker-pool the remaining
    const immediate = pendingJobs.splice(0, 4);
    for (const job of immediate) {
      this.cache.set(job.key, this.fetchAndDecodeTurn(job.turn, job.i, job.tIdx, myEpoch));
    }
    if (pendingJobs.length > 0) {
      const workerCount = Math.min(3, pendingJobs.length);
      for (let w = 0; w < workerCount; w++) {
        void (async () => {
          while (pendingJobs.length > 0 && this.enabled && myEpoch === this.generationId) {
            const job = pendingJobs.shift();
            if (!job || this.cache.has(job.key)) continue;
            const p = this.fetchAndDecodeTurn(job.turn, job.i, job.tIdx, myEpoch);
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
    effectivePitch: number,
    epoch: number
  ): Promise<{ bytes: ArrayBuffer; usedGtxFallback: boolean } | null> {
    if (epoch !== this.generationId) return null;
    const activePersonaParam =
      this.voicePersona === 'auto' ? turn.profileId.toLowerCase() : this.voicePersona;

    const postPayload = JSON.stringify({
      text: turn.text,
      voice: selectedVoice,
      lang: this.activeLangTag,
      persona: activePersonaParam,
      emotion: turn.emotion,
      rate: baseRate,
      pitch: effectivePitch,
    });

    const qsBase = new URLSearchParams({
      text: turn.text,
      voice: selectedVoice,
      gender: forcedGender,
      persona: activePersonaParam,
      emotion: turn.emotion,
      lang: this.activeLangCode || 'hi',
      rate: String(baseRate),
      pitch: String(effectivePitch),
    });

    const gtxLang = encodeURIComponent(this.activeLangCode || 'hi');
    const gtxDirectUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${gtxLang}&client=tw-ob&q=${encodeURIComponent(
      turn.text.slice(0, 220)
    )}`;

    const edgeBlocked = Date.now() < this.edge403CooldownUntil;
    const attempts: Array<{ isEdge: boolean; run: (signal: AbortSignal) => Promise<Response> }> = [];
    if (!edgeBlocked) {
      attempts.push(
        {
          isEdge: true,
          run: (signal) =>
            fetch('/api/tts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: postPayload,
              signal,
            }),
        },
        {
          isEdge: true,
          run: (signal) => fetch(`/api/neural-tts?${qsBase.toString()}`, { signal }),
        }
      );
    }
    attempts.push(
      {
        isEdge: false,
        run: (signal) => fetch(`/api/neural-tts?${qsBase.toString()}&provider=gtx`, { signal }),
      },
      {
        isEdge: false,
        run: (signal) => fetch(`https://corsproxy.io/?${encodeURIComponent(gtxDirectUrl)}`, { signal }),
      },
      {
        isEdge: false,
        run: (signal) => fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(gtxDirectUrl)}`, { signal }),
      }
    );

    let skipRemainingEdge = false;
    for (const attempt of attempts) {
      if (attempt.isEdge && skipRemainingEdge) continue;
      if (epoch !== this.generationId || !this.enabled) return null;
      const controller = new AbortController();
      this.activeAbortControllers.add(controller);
      const timer = setTimeout(() => controller.abort(), 4000);
      try {
        const resp = await attempt.run(controller.signal);
        clearTimeout(timer);
        if (epoch !== this.generationId) return null;
        if (resp.status === 403 && attempt.isEdge) {
          this.edge403CooldownUntil = Date.now() + 2 * 60 * 1000;
          skipRemainingEdge = true;
          continue;
        }
        if (!resp.ok) continue;
        const arr = await resp.arrayBuffer();
        if (arr.byteLength > 0) {
          const providerHeader = (resp.headers.get('X-TTS-Provider') || '').toLowerCase();
          const edgeStatusHeader = resp.headers.get('X-TTS-Edge-Status') || '';
          if (edgeStatusHeader === '403') {
            this.edge403CooldownUntil = Date.now() + 2 * 60 * 1000;
          }
          return { bytes: arr, usedGtxFallback: providerHeader === 'gtx' };
        }
      } catch {
        clearTimeout(timer);
        if (epoch !== this.generationId) return null;
        // silently move to next TTS endpoint without blocking playback
      } finally {
        this.activeAbortControllers.delete(controller);
      }
    }
    return null;
  }

  private async ensureTranslatedSpeechText(rawText: string, epoch = this.generationId): Promise<string> {
    const clean = (rawText || '').replace(/\{\\[^}]+\}/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    // Never translate pure music / SFX cues
    if (/^[\[(♪♫].*[\])♪♫]$/.test(clean)) return '';
    const isHinglishMode = this.activeRawLangCode === 'hinglish';
    const wantsHindiOrHinglish = isHinglishMode || this.activeLangCode === 'hi';
    const hasDevanagari = /[\u0900-\u097F]/.test(clean);

    if (wantsHindiOrHinglish && !hasDevanagari && clean.length >= 2) {
      const cKey = `${this.activeRawLangCode}:${clean}`;
      const hit = this.translatedLineCache.get(cKey);
      if (hit) return hit;

      const formatResult = (hiText: string): string => {
        const finalLine = isHinglishMode ? convertToNaturalHinglish(hiText) : hiText;
        this.translatedLineCache.set(cKey, finalLine);
        return finalLine;
      };

      for (let retry = 0; retry < 2; retry++) {
        if (epoch !== this.generationId) return clean;
        const ctrl = new AbortController();
        this.activeAbortControllers.add(ctrl);
        // Tier 1: Server translation proxy (/api/translate POST with dialectName='Hinglish' when Hinglish mode)
        try {
          const res = isHinglishMode
            ? await fetch('/api/translate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  text: clean,
                  targetLang: 'hi',
                  dialectName: 'Hinglish',
                }),
                signal: ctrl.signal,
              })
            : await fetch(
                `/api/translate?text=${encodeURIComponent(clean)}&targetLang=hi`,
                { signal: ctrl.signal }
              );
          if (res.ok) {
            const data = (await res.json()) as { translatedText?: string };
            const hiText = (data?.translatedText || '').trim();
            if (hiText && (/[\u0900-\u097F]/.test(hiText) || hiText.toLowerCase() !== clean.toLowerCase())) {
              return formatResult(hiText);
            }
          }
        } catch {
          if (epoch !== this.generationId) return clean;
        } finally {
          this.activeAbortControllers.delete(ctrl);
        }

        if (epoch !== this.generationId) return clean;
        const ctrl2 = new AbortController();
        this.activeAbortControllers.add(ctrl2);
        // Tier 2: Direct browser Google GTX fallback so English/non-Hindi subtitles ALWAYS translate to Hindi/Hinglish
        try {
          const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=hi&dt=t&q=${encodeURIComponent(
            clean.slice(0, 2000)
          )}`;
          const gtxRes = await fetch(gtxUrl, { signal: ctrl2.signal });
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
          if (epoch !== this.generationId) return clean;
        } finally {
          this.activeAbortControllers.delete(ctrl2);
        }
        if (retry === 0 && epoch === this.generationId) {
          await new Promise<void>((r) => setTimeout(r, 250));
        }
      }
    }
    return this.activeRawLangCode === 'hinglish' ? convertToNaturalHinglish(clean) : clean;
  }

  private async fetchAndDecodeTurn(
    turn: DialogueTurn,
    cueIndex = -1,
    turnIdx = 0,
    epoch = this.generationId
  ): Promise<CachedTurnAudio> {
    if (epoch !== this.generationId) {
      return { bytes: null, buffer: null, failed: true, usedGtxFallback: false };
    }
    const translatedText = await this.ensureTranslatedSpeechText(turn.text, epoch);
    if (epoch !== this.generationId) {
      return { bytes: null, buffer: null, failed: true, usedGtxFallback: false };
    }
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
    const epVaultKey = cueIndex >= 0 ? this.makeEpisodeCueVaultKey(cueIndex, turnIdx, preparedTurn.text) : null;
    const idbKey = `${this.vaultDramaId}__S${this.vaultSeasonNum}__EP${this.vaultEpNum}__${this.activeRawLangCode}__cue_${Math.max(0, cueIndex)}__hash_${fnv1aHash(`${preparedTurn.text}|${selectedVoice}|${this.voicePersona}`)}`;

    try {
      const cachedBytes =
        (epVaultKey ? await readTtsBytesFromIdb(epVaultKey) : null) ||
        (await readTtsBytesFromIdb(idbKey));
      if (epoch !== this.generationId) {
        return { bytes: null, buffer: null, failed: true, usedGtxFallback: false };
      }
      if (cachedBytes && cachedBytes.byteLength > 0) {
        const bytesCopy = cachedBytes.slice(0);
        const ctx = canStartAudioContext() ? this.ensureAudioContext() : null;
        const decodedCached = ctx ? await ctx.decodeAudioData(cachedBytes.slice(0)).catch(() => null) : null;
        if (cueIndex >= 0 && epoch === this.generationId) {
          this.vaultStoredCues.add(cueIndex);
          this.emitVaultProgress();
        }
        return { bytes: bytesCopy, buffer: decodedCached, failed: false, usedGtxFallback: false };
      }

      const result = await this.fetchTtsEndpointWithRetry(
        preparedTurn,
        selectedVoice,
        forcedGender,
        profile.baseRate * preparedTurn.rateMult,
        effectivePitch,
        epoch
      );
      if (!result || epoch !== this.generationId) {
        return { bytes: null, buffer: null, failed: true, usedGtxFallback: false };
      }
      const bytesCopy = result.bytes.slice(0);
      void writeTtsBytesToIdb(idbKey, result.bytes, true);
      if (epVaultKey) {
        void writeTtsBytesToIdb(epVaultKey, result.bytes, false);
      }
      if (cueIndex >= 0) {
        this.vaultStoredCues.add(cueIndex);
        this.emitVaultProgress();
      }
      const ctx = canStartAudioContext() ? this.ensureAudioContext() : null;
      const decoded = ctx ? await ctx.decodeAudioData(result.bytes.slice(0)).catch(() => null) : null;
      return { bytes: bytesCopy, buffer: decoded, failed: false, usedGtxFallback: result.usedGtxFallback };
    } catch {
      return { bytes: null, buffer: null, failed: true, usedGtxFallback: false };
    }
  }

  private getCueWindowSeconds(cueIndex: number): number {
    const cue = this.cues[cueIndex];
    if (!cue) return 1.5;
    const nextCue = cueIndex + 1 < this.cues.length ? this.cues[cueIndex + 1] : null;
    const cueWindow = (cue.end - cue.start) + 0.35;
    const slot = nextCue ? Math.min(nextCue.start - cue.start - 0.04, cueWindow) : cueWindow;
    return Math.max(0.85, slot);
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
    // Strictly disabled: never synthesize artificial sine-wave / white-noise oscillators during spoken dubbing.
    void mood;
    void durationSec;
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
    this.prefetchAround(nextItem.cueIndex + 1);

    let cacheEntry = await (this.cache.get(nextItem.key) ||
      this.fetchAndDecodeTurn(nextItem.turn, nextItem.cueIndex, nextItem.turnIdx));

    if ((!cacheEntry.bytes?.byteLength && !cacheEntry.buffer || cacheEntry.failed) && this.enabled && gen === this.generationId) {
      const retryEntry = await this.fetchAndDecodeTurn(nextItem.turn, nextItem.cueIndex, nextItem.turnIdx);
      if (retryEntry.bytes?.byteLength || retryEntry.buffer) {
        cacheEntry = retryEntry;
        this.cache.set(nextItem.key, Promise.resolve(retryEntry));
      }
    }

    if (!this.enabled || gen !== this.generationId) {
      this.isSpeaking = false;
      return;
    }

    if (cacheEntry.usedGtxFallback && cacheEntry.buffer && this.audioCtx && this.ttsGainNode) {
      await this.playDecodedBuffer(
        cacheEntry.buffer,
        nextItem.cueDuration,
        nextItem.turn,
        gen,
        true
      );
    } else if (cacheEntry.bytes && cacheEntry.bytes.byteLength > 0) {
      await this.playPitchPreservedAudio(
        cacheEntry,
        nextItem.cueDuration,
        nextItem.turn,
        gen
      );
    } else if (cacheEntry.buffer && this.audioCtx && this.ttsGainNode) {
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
        const pauseGapMs = Math.max(35, Math.round(70 / Math.max(0.5, this.videoPlaybackRate)));
        await new Promise<void>((r) => {
          this.pauseGapTimer = setTimeout(() => {
            this.pauseGapTimer = null;
            r();
          }, pauseGapMs);
        });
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

  private playPitchPreservedAudio(
    entry: CachedTurnAudio,
    cueDuration: number,
    turn: DialogueTurn,
    gen: number
  ): Promise<void> {
    return new Promise((resolve) => {
      if (!entry.bytes || entry.bytes.byteLength === 0 || !this.enabled || gen !== this.generationId) {
        resolve();
        return;
      }

      const naturalTtsDur = entry.buffer?.duration || 2.2;
      const baseLipSyncRate = Math.min(1.22, Math.max(1.0, naturalTtsDur / Math.max(0.75, cueDuration)));
      const videoRate = Math.max(0.5, Math.min(2.0, this.attachedVideo?.playbackRate || this.videoPlaybackRate || 1.0));
      const effectiveVoiceRate = Math.min(2.4, Math.max(0.5, baseLipSyncRate * videoRate));

      let blobUrl: string | null = null;
      try {
        blobUrl = URL.createObjectURL(new Blob([entry.bytes], { type: 'audio/mpeg' }));
        const audioEl = new Audio(blobUrl);
        audioEl.preload = 'auto';
        audioEl.preservesPitch = true;
        (audioEl as unknown as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
        (audioEl as unknown as { mozPreservesPitch?: boolean }).mozPreservesPitch = true;
        audioEl.playbackRate = effectiveVoiceRate;
        audioEl.volume = Math.min(1.0, Math.max(0.3, 0.92 * turn.volumeMult));

        this.activeBaseLipSyncRate = baseLipSyncRate;
        this.activeAudioEl = audioEl;
        this.activeBlobUrl = blobUrl;
        this.activeSpeechStartedAtMs = Date.now();
        this.activeSpeechExpectedMs = Math.max(350, (naturalTtsDur / effectiveVoiceRate) * 1000);

        const cleanup = () => {
          if (this.activeAudioEl === audioEl) {
            this.activeAudioEl = null;
            this.activeBaseLipSyncRate = 1.0;
          }
          if (this.activeBlobUrl === blobUrl) {
            this.activeBlobUrl = null;
          }
          if (blobUrl) {
            try {
              URL.revokeObjectURL(blobUrl);
            } catch {}
            blobUrl = null;
          }
          this.activeSpeechStartedAtMs = 0;
          this.activeSpeechExpectedMs = 0;
        };

        audioEl.onended = () => {
          cleanup();
          resolve();
        };

        audioEl.onerror = () => {
          cleanup();
          if (entry.buffer && this.enabled && gen === this.generationId) {
            void this.playDecodedBuffer(
              entry.buffer,
              cueDuration,
              turn,
              gen,
              Boolean(entry.usedGtxFallback)
            ).then(resolve);
          } else {
            resolve();
          }
        };

        const playPromise = audioEl.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            cleanup();
            if (entry.buffer && this.enabled && gen === this.generationId) {
              void this.playDecodedBuffer(
                entry.buffer,
                cueDuration,
                turn,
                gen,
                Boolean(entry.usedGtxFallback)
              ).then(resolve);
            } else {
              resolve();
            }
          });
        }
      } catch {
        if (blobUrl) {
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {}
        }
        if (entry.buffer && this.enabled && gen === this.generationId) {
          void this.playDecodedBuffer(
            entry.buffer,
            cueDuration,
            turn,
            gen,
            Boolean(entry.usedGtxFallback)
          ).then(resolve);
        } else {
          resolve();
        }
      }
    });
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
        const naturalTtsDur = buffer.duration || 2.2;
        const baseLipSyncRate = Math.min(1.22, Math.max(1.0, naturalTtsDur / Math.max(0.75, cueDuration)));
        const videoRate = Math.max(0.5, Math.min(2.0, this.attachedVideo?.playbackRate || this.videoPlaybackRate || 1.0));
        const effectiveRate = Math.min(2.4, Math.max(0.5, baseLipSyncRate * videoRate));

        this.activeBaseLipSyncRate = baseLipSyncRate;
        source.playbackRate.value = effectiveRate;

        if (typeof source.detune !== 'undefined') {
          const emotionCents = Math.round((turn.pitchMult - 1) * 45);
          if (usedGtxFallback) {
            const genderShift = profile.gender === 'M' ? -240 : 65;
            const personaDetune = Math.max(-45, Math.min(45, profile.detuneCents));
            source.detune.value = genderShift + personaDetune + emotionCents;
          } else {
            const personaDetune = Math.max(-28, Math.min(28, profile.detuneCents));
            source.detune.value = personaDetune + emotionCents;
          }
        }

        const itemGain = ctx.createGain();
        itemGain.gain.value = Math.min(1.28, turn.volumeMult);

        // Universal Medium Vocal Polish + distinct Male/Female formant EQ on GTX fallback
        const highPass = ctx.createBiquadFilter();
        highPass.type = 'highpass';
        highPass.frequency.value = usedGtxFallback ? (profile.gender === 'M' ? 75 : 135) : 105;
        highPass.Q.value = 0.7;

        const formantTilt = ctx.createBiquadFilter();
        formantTilt.type = 'lowshelf';
        formantTilt.frequency.value = usedGtxFallback && profile.gender === 'M' ? 220 : 190;
        formantTilt.gain.value = usedGtxFallback ? (profile.gender === 'M' ? 5.5 : -2.5) : 0;

        const presencePeak = ctx.createBiquadFilter();
        presencePeak.type = 'peaking';
        presencePeak.frequency.value = usedGtxFallback && profile.gender === 'M' ? 1900 : 2800;
        presencePeak.Q.value = 1.0;
        presencePeak.gain.value = usedGtxFallback ? (profile.gender === 'M' ? -1.5 : 3.0) : 1.8;

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -20;
        compressor.knee.value = 18;
        compressor.ratio.value = 3;
        compressor.attack.value = 0.008;
        compressor.release.value = 0.14;

        source.connect(highPass);
        highPass.connect(formantTilt);
        formantTilt.connect(presencePeak);
        presencePeak.connect(compressor);
        compressor.connect(itemGain);
        itemGain.connect(gain);

        this.activeSource = source;
        this.activeSpeechStartedAtMs = Date.now();
        this.activeSpeechExpectedMs = Math.max(400, (naturalTtsDur / effectiveRate) * 1000);

        source.onended = () => {
          if (this.activeSource === source) {
            this.activeSource = null;
            this.activeBaseLipSyncRate = 1.0;
          }
          this.activeSpeechStartedAtMs = 0;
          this.activeSpeechExpectedMs = 0;
          try {
            source.disconnect();
            highPass.disconnect();
            presencePeak.disconnect();
            compressor.disconnect();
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
    if (this.attachedVideo && this.boundRateChangeHandler) {
      try {
        this.attachedVideo.removeEventListener('ratechange', this.boundRateChangeHandler);
      } catch {}
      this.boundRateChangeHandler = null;
    }
    this.detachVideoGraph();
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
    }
    this.audioCtx = null;
    this.ttsGainNode = null;
    this.cache.clear();
  }
}

function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate || 24000;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }
  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = Math.max(-1, Math.min(1, channels[ch][i] || 0));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

const DUBBER_TRANSLATE_CONCURRENCY = 20;
const DUBBER_SYNTH_CONCURRENCY = 3;
const wavTranslationCache = new Map<string, string>();
const wavSynthesisBytesCache = new Map<string, ArrayBuffer>();

async function runConcurrentBatch<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
  signal?: AbortSignal
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIdx = 0;
  const limit = Math.max(1, Math.min(concurrency, items.length));

  const runners = Array.from({ length: limit }, async () => {
    while (true) {
      if (signal?.aborted) {
        throw new Error('Operation cancelled.');
      }
      const idx = nextIdx++;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx], idx);
    }
  });

  await Promise.all(runners);
  return results;
}

export function hasAudibleAudioEnergy(buf: AudioBuffer, minPeak = 0.015): boolean {
  if (!buf || buf.length === 0 || buf.numberOfChannels === 0) return false;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      if (Math.abs(data[i]) >= minPeak) return true;
    }
  }
  return false;
}

function normalizeAudioBufferPeak(buf: AudioBuffer, targetPeak = 0.92): AudioBuffer {
  let maxAbs = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > maxAbs) maxAbs = a;
    }
  }
  if (maxAbs <= 0.0001) return buf;
  const gain = Math.min(12, targetPeak / maxAbs);
  if (Math.abs(gain - 1) < 0.02) return buf;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.max(-0.99, Math.min(0.99, data[i] * gain));
    }
  }
  return buf;
}

function isLikelyAudioBytes(arr: ArrayBuffer, contentType?: string | null): boolean {
  if (!arr || arr.byteLength < 320) return false;
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/json') || ct.startsWith('text/')) {
    return false;
  }
  const u8 = new Uint8Array(arr, 0, Math.min(16, arr.byteLength));
  // Check common non-audio markup prefixes ("<", "{", "[")
  if (u8[0] === 0x3c || u8[0] === 0x7b || u8[0] === 0x5b) return false;
  // ID3 tag ("ID3") or MP3 frame sync (0xFF 0xE0+)
  if ((u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) || (u8[0] === 0xff && (u8[1] & 0xe0) === 0xe0)) {
    return true;
  }
  // RIFF/WAVE
  if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46) return true;
  // OggS / fLaC
  if (
    (u8[0] === 0x4f && u8[1] === 0x67 && u8[2] === 0x67 && u8[3] === 0x53) ||
    (u8[0] === 0x66 && u8[1] === 0x4c && u8[2] === 0x61 && u8[3] === 0x43)
  ) {
    return true;
  }
  // Scan first 64 bytes for MP3 frame sync in case of padding
  const scanLen = Math.min(64, arr.byteLength - 1);
  const fullU8 = new Uint8Array(arr, 0, scanLen + 1);
  for (let i = 0; i < scanLen; i++) {
    if (fullU8[i] === 0xff && (fullU8[i + 1] & 0xe0) === 0xe0) return true;
  }
  return ct.includes('audio/') || ct.includes('mpeg') || ct.includes('wav');
}

function decodeBase64AudioPayload(raw: string): ArrayBuffer | null {
  try {
    const cleaned = raw.replace(/^data:audio\/[^;]+;base64,/i, '').trim();
    if (!cleaned || cleaned.length < 120) return null;
    const bin = atob(cleaned);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return isLikelyAudioBytes(bytes.buffer, 'audio/mpeg') ? bytes.buffer : null;
  } catch {
    return null;
  }
}

function synthesizeArticulatedVocalFallbackBuffer(
  ctx: BaseAudioContext,
  text: string,
  durationSec: number,
  persona: ProfileId
): AudioBuffer {
  const sampleRate = ctx.sampleRate || 24000;
  const targetDur = Math.max(0.7, Math.min(6.5, durationSec));
  const length = Math.max(1, Math.floor(targetDur * sampleRate));
  const buf = ctx.createBuffer(1, length, sampleRate);
  const out = buf.getChannelData(0);

  const profile = CHARACTER_PROFILES[persona] || CHARACTER_PROFILES.LEAD_MALE;
  const isMale = profile.gender === 'M';
  const baseF0 = isMale ? 118 : 208;
  const wordCount = Math.max(2, Math.min(18, text.split(/\s+/).filter(Boolean).length));
  const syllableRate = Math.max(2.6, Math.min(5.2, wordCount / targetDur + 1.4));

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const progress = t / targetDur;
    // Natural pitch contour + vibrato
    const f0 = baseF0 * (1 + 0.08 * Math.sin(2 * Math.PI * 1.4 * t) - 0.1 * progress);
    // Syllable cadence envelope
    const sylPhase = Math.abs(Math.sin(Math.PI * syllableRate * t));
    const sylEnv = Math.pow(sylPhase, 0.55);
    const fadeIn = Math.min(1, t / 0.035);
    const fadeOut = Math.min(1, (targetDur - t) / 0.06);
    const env = Math.max(0, fadeIn * fadeOut * (0.28 + 0.72 * sylEnv));

    // Formant resonances F1/F2/F3 modulated by syllable
    const f1 = (isMale ? 520 : 660) + 180 * Math.sin(2 * Math.PI * (syllableRate * 0.5) * t);
    const f2 = (isMale ? 1320 : 1680) + 340 * Math.cos(2 * Math.PI * (syllableRate * 0.7) * t);
    const f3 = isMale ? 2450 : 2850;

    const glottal =
      0.55 * Math.sin(2 * Math.PI * f0 * t) +
      0.30 * Math.sin(2 * Math.PI * 2 * f0 * t) +
      0.15 * Math.sin(2 * Math.PI * 3 * f0 * t);
    const formant =
      0.48 * Math.sin(2 * Math.PI * f1 * t) +
      0.32 * Math.sin(2 * Math.PI * f2 * t) +
      0.18 * Math.sin(2 * Math.PI * f3 * t);

    out[i] = Math.max(-0.9, Math.min(0.9, env * (0.42 * glottal + 0.36 * formant)));
  }
  return buf;
}

async function translateBatchForHinglishWav(lines: string[], signal?: AbortSignal): Promise<string[] | null> {
  if (!lines.length) return [];
  const SEP = ' @@AFP@@ ';
  const joined = lines.join(SEP);
  try {
    const resp = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: joined,
        targetLang: 'hi',
        dialectName: 'Hinglish',
      }),
      signal,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { translatedText?: string };
    const out = (data?.translatedText || '').trim();
    if (!out) return null;
    const parts = out.split(/\s*@@\s*AFP\s*@@\s*/i).map((p) => p.trim());
    if (parts.length !== lines.length) return null;
    return parts.map((p, idx) => (p ? convertToNaturalHinglish(p) : lines[idx]));
  } catch {
    return null;
  }
}

async function translateCueForWavDub(text: string, targetLang: 'hi' | 'hinglish' | 'en'): Promise<string> {
  const clean = (text || '').replace(/\{\\[^}]+\}/g, ' ').trim();
  if (!clean || targetLang === 'en') return clean;
  if (/^[\[(♪♫].*[\])♪♫]$/.test(clean)) return clean;
  const cacheKey = `${targetLang}::${clean}`;
  const cached = wavTranslationCache.get(cacheKey);
  if (cached) return cached;

  const hasDevanagari = /[\u0900-\u097F]/.test(clean);
  if (hasDevanagari) {
    const out = targetLang === 'hinglish' ? convertToNaturalHinglish(clean) : clean;
    wavTranslationCache.set(cacheKey, out);
    return out;
  }
  try {
    const resp =
      targetLang === 'hinglish'
        ? await fetch('/api/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: clean,
              targetLang: 'hi',
              dialectName: 'Hinglish',
            }),
          })
        : await fetch(`/api/translate?text=${encodeURIComponent(clean)}&targetLang=hi`);
    if (resp.ok) {
      const data = (await resp.json()) as { translatedText?: string };
      const hi = (data?.translatedText || '').trim();
      if (hi) {
        const out = targetLang === 'hinglish' ? convertToNaturalHinglish(hi) : hi;
        wavTranslationCache.set(cacheKey, out);
        return out;
      }
    }
  } catch {}
  try {
    const gtx = await fetch(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=hi&dt=t&q=${encodeURIComponent(clean.slice(0, 1800))}`
    );
    if (gtx.ok) {
      const data = (await gtx.json()) as unknown[];
      const sentences = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : [];
      const hi = sentences.map((s) => (typeof s?.[0] === 'string' ? s[0] : '')).join('').trim();
      if (hi) {
        const out = targetLang === 'hinglish' ? convertToNaturalHinglish(hi) : hi;
        wavTranslationCache.set(cacheKey, out);
        return out;
      }
    }
  } catch {}
  return clean;
}

export interface DubberCuePreviewItem {
  id: string;
  index: number;
  start: number;
  end: number;
  rawText: string;
  spokenText: string;
  translatedText: string;
  persona: ProfileId;
}

export function getCharacterResampleRate(persona: ProfileId): number {
  const profile = CHARACTER_PROFILES[persona];
  if (profile?.baseRate) return profile.baseRate;
  if (persona === 'SUPPORT_MALE_AUTHORITY' || persona === 'Emperor' || persona === 'Chief_Justice' || persona === 'Deep_Male_Char' || persona === 'Male_Char_3') {
    return 0.84;
  }
  if (persona === 'LEAD_MALE' || persona === 'Romantic_Prince' || persona === 'Noble_Duke' || persona === 'Young_Lord' || persona === 'Cunning_Minister' || persona === 'Royal_Herald' || persona === 'Palace_Guard' || persona === 'Male_Lead_1' || persona === 'Male_Char_2') {
    return 0.90;
  }
  if (persona === 'SUPPORT_FEMALE_YOUTH' || persona === 'Child_Char' || persona === 'Female_Char_3' || persona === 'Young_Female_Char') {
    return 1.12;
  }
  return 1.03;
}

async function synthesizeCueBytesForWav(
  text: string,
  voice: string,
  langTag: string,
  verifyCtx?: AudioContext
): Promise<ArrayBuffer | null> {
  const cacheKey = `${langTag}::${voice}::${text}`;
  const cached = wavSynthesisBytesCache.get(cacheKey);
  if (cached && isLikelyAudioBytes(cached, 'audio/mpeg')) {
    if (!verifyCtx) return cached.slice(0);
    try {
      const dec = await verifyCtx.decodeAudioData(cached.slice(0));
      if (hasAudibleAudioEnergy(dec)) return cached.slice(0);
    } catch {}
  }

  const shortLang = langTag.split('-')[0] || 'hi';
  const clipText = text.slice(0, 220);
  const gtxDirectUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(shortLang)}&client=tw-ob&q=${encodeURIComponent(
    clipText
  )}`;

  const attempts: Array<() => Promise<ArrayBuffer | null>> = [
    async () => {
      const r = await fetch(
        `/api/neural-tts?text=${encodeURIComponent(text)}&voice=${encodeURIComponent(voice)}&lang=${encodeURIComponent(shortLang)}`
      );
      if (!r.ok) return null;
      const arr = await r.arrayBuffer();
      return isLikelyAudioBytes(arr, r.headers.get('content-type')) ? arr : null;
    },
    async () => {
      const r = await fetch(
        `/api/neural-tts?text=${encodeURIComponent(text)}&voice=${encodeURIComponent(voice)}&lang=${encodeURIComponent(shortLang)}&provider=gtx`
      );
      if (!r.ok) return null;
      const arr = await r.arrayBuffer();
      return isLikelyAudioBytes(arr, r.headers.get('content-type')) ? arr : null;
    },
    async () => {
      const r = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice, lang: langTag, rate: 1.0, pitch: 1.0 }),
      });
      if (!r.ok) return null;
      const arr = await r.arrayBuffer();
      return isLikelyAudioBytes(arr, r.headers.get('content-type')) ? arr : null;
    },
    async () => {
      const r = await fetch(
        `https://lingva.thedaviddelta.com/api/v1/audio/${encodeURIComponent(shortLang)}/${encodeURIComponent(clipText)}`
      );
      if (!r.ok) return null;
      const data = (await r.json().catch(() => null)) as { audio?: number[] } | null;
      if (!Array.isArray(data?.audio) || data.audio.length < 320) return null;
      const u8 = new Uint8Array(data.audio);
      return isLikelyAudioBytes(u8.buffer, 'audio/mpeg') ? u8.buffer : null;
    },
    async () => {
      const r = await fetch(
        `https://lingva.lunar.icu/api/v1/audio/${encodeURIComponent(shortLang)}/${encodeURIComponent(clipText)}`
      );
      if (!r.ok) return null;
      const data = (await r.json().catch(() => null)) as { audio?: number[] } | null;
      if (!Array.isArray(data?.audio) || data.audio.length < 320) return null;
      const u8 = new Uint8Array(data.audio);
      return isLikelyAudioBytes(u8.buffer, 'audio/mpeg') ? u8.buffer : null;
    },
    async () => {
      const r = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(gtxDirectUrl)}`);
      if (!r.ok) return null;
      const data = (await r.json().catch(() => null)) as { contents?: string } | null;
      return typeof data?.contents === 'string' ? decodeBase64AudioPayload(data.contents) : null;
    },
    async () => {
      const r = await fetch(`https://corsproxy.io/?${encodeURIComponent(gtxDirectUrl)}`);
      if (!r.ok) return null;
      const arr = await r.arrayBuffer();
      return isLikelyAudioBytes(arr, r.headers.get('content-type')) ? arr : null;
    },
    async () => {
      const r = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(gtxDirectUrl)}`);
      if (!r.ok) return null;
      const arr = await r.arrayBuffer();
      return isLikelyAudioBytes(arr, r.headers.get('content-type')) ? arr : null;
    },
  ];

  for (const run of attempts) {
    try {
      const arr = await run();
      if (!arr || !isLikelyAudioBytes(arr, 'audio/mpeg')) continue;
      if (verifyCtx) {
        try {
          const decoded = await verifyCtx.decodeAudioData(arr.slice(0));
          if (!hasAudibleAudioEnergy(decoded)) continue;
        } catch {
          continue;
        }
      }
      wavSynthesisBytesCache.set(cacheKey, arr.slice(0));
      return arr;
    } catch {}
  }
  return null;
}

const DUBBER_MALE_8_ROTATION: ProfileId[] = [
  'LEAD_MALE',
  'Emperor',
  'Romantic_Prince',
  'Noble_Duke',
  'SUPPORT_MALE_AUTHORITY',
  'Chief_Justice',
  'Young_Lord',
  'Cunning_Minister',
];

const DUBBER_FEMALE_8_ROTATION: ProfileId[] = [
  'LEAD_FEMALE',
  'Empress',
  'SUPPORT_FEMALE_YOUTH',
  'Young_Concubine',
  'Lady_In_Waiting',
  'Queen_Dowager',
  'Noble_Lady',
  'Child_Char',
];

export function assignDubberPersonaForLine(rawClean: string, translated: string, rowIndex: number): ProfileId {
  // 1. Strict first-person Hindi / explicit gender markers ALWAYS win (never confuse addressee with speaker!)
  const firstPersonHint =
    detectGrammarGenderFromText(translated) || detectGrammarGenderFromText(rawClean);
  if (firstPersonHint === 'M') {
    return DUBBER_MALE_8_ROTATION[rowIndex % DUBBER_MALE_8_ROTATION.length];
  }
  if (firstPersonHint === 'F') {
    return DUBBER_FEMALE_8_ROTATION[rowIndex % DUBBER_FEMALE_8_ROTATION.length];
  }

  // 2. Only check title/name gender when it is a SPEAKER PREFIX (e.g. "Emperor:", "[Chairman]", "Sovieshu:")
  const prefixMatch = rawClean.match(/^(?:\[([A-Za-z][A-Za-z0-9 ._-]{1,24})\]|([A-Za-z][A-Za-z0-9 ._-]{1,24}):)/);
  const speakerPrefix = (prefixMatch?.[1] || prefixMatch?.[2] || '').trim().toLowerCase();
  if (speakerPrefix) {
    if (/\b(?:emperor|king|sovereign|chairman|director|master|father|grandfather|elder)\b/.test(speakerPrefix)) {
      return rowIndex % 2 === 0 ? 'Emperor' : 'SUPPORT_MALE_AUTHORITY';
    }
    if (/\b(?:queen dowager|empress dowager|grandmother|matriarch|mother)\b/.test(speakerPrefix)) {
      return rowIndex % 2 === 0 ? 'Queen_Dowager' : 'Empress';
    }
    if (/\b(?:general|commander|captain|duke|marshal|detective|inspector|chief)\b/.test(speakerPrefix)) {
      return rowIndex % 2 === 0 ? 'Noble_Duke' : 'Chief_Justice';
    }
    if (/\b(?:minister|counselor|advisor|chancellor|secretary)\b/.test(speakerPrefix)) {
      return 'Cunning_Minister';
    }
    if (/\b(?:empress|queen)\b/.test(speakerPrefix)) {
      return 'Empress';
    }
    if (/\b(?:princess|concubine|lady|miss|sister|unnie|noona)\b/.test(speakerPrefix)) {
      return DUBBER_FEMALE_8_ROTATION[rowIndex % DUBBER_FEMALE_8_ROTATION.length];
    }
    if (/\b(?:prince|oppa|hyung|lord|scholar)\b/.test(speakerPrefix)) {
      return rowIndex % 2 === 0 ? 'Romantic_Prince' : 'Young_Lord';
    }
    const guessed = guessGenderFromName(speakerPrefix);
    if (guessed === 'M') return DUBBER_MALE_8_ROTATION[rowIndex % DUBBER_MALE_8_ROTATION.length];
    if (guessed === 'F') return DUBBER_FEMALE_8_ROTATION[rowIndex % DUBBER_FEMALE_8_ROTATION.length];
  }

  return DUBBER_16_PERSONAS[rowIndex % DUBBER_16_PERSONAS.length];
}

export async function loadAndPrepareDubberCues(params: {
  subtitleUrlOrText: string;
  targetLang: 'hinglish' | 'hi' | 'en';
  autoTranslate?: boolean;
  signal?: AbortSignal;
  onProgress?: (info: { completed: number; total: number; stage: string }) => void;
}): Promise<DubberCuePreviewItem[]> {
  const input = (params.subtitleUrlOrText || '').trim();
  if (!input) {
    throw new Error('Please upload a subtitle file, enter a subtitle URL, or paste .srt/.vtt text.');
  }

  params.onProgress?.({ completed: 0, total: 1, stage: 'Fetching & parsing subtitle file...' });
  const rawSrt = /^https?:\/\//i.test(input) ? await fetchSubtitleTextWithFallback(input) : input;
  const rawCues = parseSrtOrVttContent(rawSrt);
  if (rawCues.length === 0) {
    throw new Error('No valid timed cues found in subtitle source.');
  }

  const spokenCues: Array<{
    origIdx: number;
    spokenIdx: number;
    start: number;
    end: number;
    stripped: string;
    cleaned: string;
  }> = [];

  for (let i = 0; i < rawCues.length; i++) {
    const cue = rawCues[i];
    const stripped = stripSrtMarkup(cue.text);
    const cleaned = cleanSpokenTextForDub(stripped);
    if (!cleaned || isNonSpeechCaption(cleaned)) continue;
    spokenCues.push({
      origIdx: i,
      spokenIdx: spokenCues.length,
      start: Math.max(0, cue.start),
      end: Math.max(cue.start + 0.8, cue.end),
      stripped,
      cleaned,
    });
  }

  if (spokenCues.length === 0) {
    throw new Error('All subtitle lines were sound-effect markers; no spoken dialogue lines found.');
  }

  let completedCount = 0;
  const shouldTranslate = params.autoTranslate !== false && params.targetLang !== 'en';
  if (shouldTranslate) {
    params.onProgress?.({
      completed: 0,
      total: spokenCues.length,
      stage: `Translating ${spokenCues.length} lines across 16 characters...`,
    });
  } else {
    params.onProgress?.({
      completed: 0,
      total: spokenCues.length,
      stage: `Keeping ${spokenCues.length} original script lines as-is (No Translate)...`,
    });
  }

  // Pre-batch Hinglish subtitle lines (14 lines / batch separated by @@AFP@@) so Gemini gets scene context
  const batchedHinglishMap = new Map<string, string>();
  if (shouldTranslate && params.targetLang === 'hinglish') {
    const uniqueToTranslate = Array.from(
      new Set(
        spokenCues
          .map((e) => e.cleaned.trim())
          .filter((t) => t && !/[\u0900-\u097F]/.test(t) && !wavTranslationCache.has(`hinglish::${t}`))
      )
    );
    for (let i = 0; i < uniqueToTranslate.length; i += 14) {
      if (params.signal?.aborted) break;
      const chunk = uniqueToTranslate.slice(i, i + 14);
      const translatedChunk = await translateBatchForHinglishWav(chunk, params.signal);
      if (translatedChunk && translatedChunk.length === chunk.length) {
        chunk.forEach((src, idx) => {
          const val = translatedChunk[idx] || src;
          batchedHinglishMap.set(src, val);
          wavTranslationCache.set(`hinglish::${src}`, val);
        });
      }
      params.onProgress?.({
        completed: Math.min(spokenCues.length, i + chunk.length),
        total: spokenCues.length,
        stage: `Hinglish AI context batch ${Math.min(i + chunk.length, uniqueToTranslate.length)}/${uniqueToTranslate.length}...`,
      });
    }
  }

  const results = await runConcurrentBatch(
    spokenCues,
    DUBBER_TRANSLATE_CONCURRENCY,
    async (entry) => {
      const translated = shouldTranslate
        ? batchedHinglishMap.get(entry.cleaned.trim()) ||
          (await translateCueForWavDub(entry.cleaned, params.targetLang))
        : entry.cleaned;
      const persona = assignDubberPersonaForLine(entry.cleaned, translated, entry.spokenIdx);
      completedCount++;
      if (completedCount % 8 === 0 || completedCount === spokenCues.length) {
        params.onProgress?.({
          completed: completedCount,
          total: spokenCues.length,
          stage: shouldTranslate
            ? `Preparing line ${completedCount}/${spokenCues.length} (16-Voice Auto-Cast)...`
            : `Loaded line ${completedCount}/${spokenCues.length} (Original Script Kept As-Is)...`,
        });
      }
      return {
        id: `dub-cue-${entry.origIdx + 1}-${Math.round(entry.start * 100)}`,
        index: entry.spokenIdx + 1,
        start: entry.start,
        end: entry.end,
        rawText: entry.stripped,
        spokenText: entry.cleaned,
        translatedText: translated || entry.cleaned,
        persona,
      } satisfies DubberCuePreviewItem;
    },
    params.signal
  );

  return results;
}

export async function retranslateDubberCues(
  cues: DubberCuePreviewItem[],
  targetLang: 'hinglish' | 'hi' | 'en',
  onProgress?: (info: { completed: number; total: number; stage: string }) => void,
  signal?: AbortSignal
): Promise<DubberCuePreviewItem[]> {
  if (cues.length === 0) return [];
  let completedCount = 0;
  const langLabel = targetLang === 'hi' ? 'Hindi' : targetLang === 'hinglish' ? 'Hinglish' : 'English';
  onProgress?.({
    completed: 0,
    total: cues.length,
    stage: `Translating ${cues.length} cues to ${langLabel}...`,
  });

  return await runConcurrentBatch(
    cues,
    DUBBER_TRANSLATE_CONCURRENCY,
    async (item) => {
      const translated =
        targetLang === 'en' ? item.spokenText : await translateCueForWavDub(item.spokenText, targetLang);
      completedCount++;
      if (completedCount % 8 === 0 || completedCount === cues.length) {
        onProgress?.({
          completed: completedCount,
          total: cues.length,
          stage: `Translated ${completedCount}/${cues.length} cues to ${langLabel}...`,
        });
      }
      return {
        ...item,
        translatedText: translated || item.spokenText,
      };
    },
    signal
  );
}

export async function speakDubberCuePreview(params: {
  text: string;
  persona: ProfileId;
  targetLang: 'hinglish' | 'hi' | 'en';
}): Promise<void> {
  const spoken = cleanSpokenTextForDub(params.text || '');
  if (!spoken) throw new Error('Empty line text to speak.');
  const langTag = params.targetLang === 'en' ? 'en-IN' : 'hi-IN';
  const profile = CHARACTER_PROFILES[params.persona] || CHARACTER_PROFILES.LEAD_MALE;
  const voice =
    params.targetLang === 'en'
      ? profile.gender === 'F'
        ? 'en-IN-NeerjaNeural'
        : 'en-IN-PrabhatNeural'
      : profile.gender === 'F'
      ? 'en-US-AvaMultilingualNeural'
      : 'hi-IN-MadhurNeural';

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  const rate = getCharacterResampleRate(params.persona);
  const detuneCents = profile.detuneCents || 0;

  if (AudioCtx) {
    const ctx = new AudioCtx();
    try {
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      const bytes = await synthesizeCueBytesForWav(spoken, voice, langTag, ctx);
      const decoded = bytes
        ? await ctx.decodeAudioData(bytes.slice(0))
        : synthesizeArticulatedVocalFallbackBuffer(ctx, spoken, Math.max(1.2, spoken.length * 0.065), params.persona);

      if (hasAudibleAudioEnergy(decoded)) {
        await new Promise<void>((resolve) => {
          const src = ctx.createBufferSource();
          src.buffer = decoded;
          src.playbackRate.value = rate;
          if (typeof src.detune?.value === 'number') {
            src.detune.value = detuneCents;
          }
          src.connect(ctx.destination);
          src.onended = () => resolve();
          src.start(0);
        });
        return;
      }
    } finally {
      void ctx.close().catch(() => {});
    }
  }

  const bytes = await synthesizeCueBytesForWav(spoken, voice, langTag);
  if (!bytes) {
    throw new Error('TTS server unreachable for audio preview.');
  }

  const blob = new Blob([bytes], { type: 'audio/mpeg' });
  const url = URL.createObjectURL(blob);

  await new Promise<void>((resolve, reject) => {
    const audioEl = new Audio(url);
    audioEl.preservesPitch = true;
    (audioEl as unknown as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
    audioEl.playbackRate = rate;
    audioEl.volume = 1.0;
    const cleanup = () => {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    };
    audioEl.onended = () => {
      cleanup();
      resolve();
    };
    audioEl.onerror = () => {
      cleanup();
      reject(new Error('Audio playback failed for preview cue.'));
    };
    audioEl.play().catch((err) => {
      cleanup();
      reject(err instanceof Error ? err : new Error('Audio preview blocked by browser.'));
    });
  });
}

export async function generateFullEpisodeDubbedAudioWav(params: {
  subtitleUrlOrText: string;
  targetLang: 'hinglish' | 'hi' | 'en';
  dramaTitle: string;
  epNum: number;
  preparedCues?: DubberCuePreviewItem[];
  skipTranslate?: boolean;
  signal?: AbortSignal;
  onProgress?: (info: { completed: number; total: number; stage: string }) => void;
}): Promise<{
  wavBlob: Blob;
  fileName: string;
  synthesizedCues: number;
  totalCues: number;
  durationSec: number;
}> {
  const workCues =
    params.preparedCues && params.preparedCues.length > 0
      ? params.skipTranslate
        ? params.preparedCues.map((c) => ({ ...c, translatedText: c.spokenText || c.translatedText }))
        : params.preparedCues
      : await loadAndPrepareDubberCues({
          subtitleUrlOrText: params.subtitleUrlOrText,
          targetLang: params.targetLang,
          autoTranslate: !params.skipTranslate,
          signal: params.signal,
          onProgress: params.onProgress,
        });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) throw new Error('WebAudio API not available in this browser.');
  const decodeCtx = new AudioCtx();

  const langTag = params.targetLang === 'en' ? 'en-IN' : 'hi-IN';
  let completedSynth = 0;
  let synthesizedCues = 0;
  let remoteSuccessCount = 0;
  let fallbackCount = 0;

  params.onProgress?.({
    completed: 0,
    total: workCues.length,
    stage: `Verified Human Voice Queue starting (${workCues.length} lines • ${DUBBER_SYNTH_CONCURRENCY}x safe concurrency)...`,
  });

  type DecodedPlacement = { start: number; maxDur: number; persona: ProfileId; buffer: AudioBuffer } | null;

  let rawPlacements: DecodedPlacement[];
  try {
    rawPlacements = await runConcurrentBatch(
      workCues,
      DUBBER_SYNTH_CONCURRENCY,
      async (cue, i): Promise<DecodedPlacement> => {
        const nextCue = i + 1 < workCues.length ? workCues[i + 1] : null;
        const maxDur = nextCue
          ? Math.max(0.8, nextCue.start - cue.start - 0.06)
          : Math.max(1.2, cue.end - cue.start);

        const rawLine = params.skipTranslate
          ? cue.spokenText || cue.translatedText
          : cue.translatedText || cue.spokenText;
        const lineText = cleanSpokenTextForDub(rawLine);
        let placed: DecodedPlacement = null;

        if (lineText && !isNonSpeechCaption(lineText)) {
          const profile = CHARACTER_PROFILES[cue.persona] || CHARACTER_PROFILES.LEAD_MALE;
          const voice =
            params.targetLang === 'en'
              ? profile.gender === 'F'
                ? 'en-IN-NeerjaNeural'
                : 'en-IN-PrabhatNeural'
              : profile.gender === 'F'
              ? 'en-US-AvaMultilingualNeural'
              : 'hi-IN-MadhurNeural';

          const bytes = await synthesizeCueBytesForWav(lineText, voice, langTag, decodeCtx);
          let decoded: AudioBuffer | null = null;
          if (bytes) {
            try {
              const candidate = await decodeCtx.decodeAudioData(bytes.slice(0));
              if (hasAudibleAudioEnergy(candidate)) {
                decoded = candidate;
                remoteSuccessCount++;
              }
            } catch {}
          }

          if (!decoded) {
            decoded = synthesizeArticulatedVocalFallbackBuffer(
              decodeCtx,
              lineText,
              Math.min(maxDur, Math.max(1.0, cue.end - cue.start)),
              cue.persona
            );
            fallbackCount++;
          }

          if (decoded && hasAudibleAudioEnergy(decoded)) {
            placed = {
              start: Math.max(0, cue.start),
              maxDur,
              persona: cue.persona,
              buffer: decoded,
            };
            synthesizedCues++;
          }
        }

        completedSynth++;
        if (completedSynth % 4 === 0 || completedSynth === workCues.length) {
          params.onProgress?.({
            completed: completedSynth,
            total: workCues.length,
            stage: `Synthesizing verified audio ${completedSynth}/${workCues.length} (${remoteSuccessCount} voice TTS${fallbackCount > 0 ? `, ${fallbackCount} vocal synth` : ''})...`,
          });
        }
        return placed;
      },
      params.signal
    );
  } finally {
    await decodeCtx.close().catch(() => {});
  }

  const decodedPlacements = rawPlacements.filter(
    (item): item is NonNullable<DecodedPlacement> => item !== null
  );

  if (decodedPlacements.length === 0) {
    throw new Error('Could not synthesize any audible cues. Check subtitle text or TTS server connection.');
  }

  params.onProgress?.({
    completed: workCues.length,
    total: workCues.length,
    stage: 'Mixing 16-character voice timeline & normalizing peak to 0.92 into 16-bit WAV...',
  });

  const lastPlacement = decodedPlacements[decodedPlacements.length - 1];
  const lastCueEnd = workCues[workCues.length - 1]?.end || 5;
  const totalDurSec = Math.max(lastCueEnd + 1, lastPlacement.start + lastPlacement.buffer.duration + 0.5);
  const sampleRate = 24000;
  const frameCount = Math.ceil(totalDurSec * sampleRate);

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const offline = new OfflineCtx(1, frameCount, sampleRate);

  for (const item of decodedPlacements) {
    const src = offline.createBufferSource();
    src.buffer = item.buffer;
    const profile = CHARACTER_PROFILES[item.persona] || CHARACTER_PROFILES.LEAD_MALE;
    const baseCharacterRate = getCharacterResampleRate(item.persona);
    const naturalDur = (item.buffer.duration || 1.5) / baseCharacterRate;
    let finalRate = baseCharacterRate;
    if (naturalDur > item.maxDur && item.maxDur > 0.7) {
      finalRate = Math.min(1.48, baseCharacterRate * (naturalDur / item.maxDur));
    }
    src.playbackRate.value = finalRate;
    if (typeof src.detune?.value === 'number' && profile.detuneCents) {
      src.detune.value = profile.detuneCents;
    }

    // Distinct formant sculpting across all 16 voices
    const toneFilter = offline.createBiquadFilter();
    if (profile.gender === 'M' && (profile.detuneCents || 0) <= -30) {
      toneFilter.type = 'lowshelf';
      toneFilter.frequency.value = 220;
      toneFilter.gain.value = 3.2;
    } else if (profile.gender === 'F' && (profile.detuneCents || 0) >= 20) {
      toneFilter.type = 'highshelf';
      toneFilter.frequency.value = 2600;
      toneFilter.gain.value = 2.8;
    } else {
      toneFilter.type = 'peaking';
      toneFilter.frequency.value = profile.gender === 'M' ? 1150 : 1850;
      toneFilter.Q.value = 1.1;
      toneFilter.gain.value = 1.6;
    }

    src.connect(toneFilter);
    toneFilter.connect(offline.destination);
    src.start(item.start);
  }

  const rendered = await offline.startRendering();
  if (!hasAudibleAudioEnergy(rendered, 0.005)) {
    throw new Error('Rendered WAV buffer measured near-silent. Aborting silent export.');
  }
  normalizeAudioBufferPeak(rendered, 0.92);

  const wavBlob = encodeAudioBufferToWavBlob(rendered);
  const safeSlug = (params.dramaTitle || 'episode')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'episode';

  return {
    wavBlob,
    fileName: `${safeSlug}-AD${params.epNum}.wav`,
    synthesizedCues,
    totalCues: workCues.length,
    durationSec: totalDurSec,
  };
}
