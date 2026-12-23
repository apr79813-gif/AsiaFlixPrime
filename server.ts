import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import dns from 'node:dns/promises';
import net from 'node:net';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { WebSocket } from 'ws';
import { createServer as createViteServer, ViteDevServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const DEFAULT_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1uz-4QI_K5VGhWeqgx32jZnZffaB0oTGCpbS9hmxEN8U/export?format=csv&gid=0';
const DEFAULT_LOGO_URL = 'https://raw.githubusercontent.com/apr79813-gif/asiaflix-bot/main/logo.png';
const SITE_BASE_URL = 'https://asiaflixprime.pages.dev';

// Edge Neural TTS constants
const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const CHROMIUM_FULL_VERSION = '130.0.2849.68';
const SEC_MS_GEC_VERSION = `1-${CHROMIUM_FULL_VERSION}`;
const EDGE_WS_BASE =
  'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1';

const NEURAL_VOICE_BY_LANG: Record<string, { male: string; female: string }> = {
  hi: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  hinglish: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  anp: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  awa: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  bfy: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  bjk: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  bho: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  brx: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  bns: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  hne: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  doi: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  gbm: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  gon: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  bgc: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  hoc: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  xnr: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  kfy: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  kru: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  mag: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  mai: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  mwr: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  unr: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  sck: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  pah: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  pa: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  raj: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  sa: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  sat: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  wbr: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  'en-in': { male: 'en-IN-PrabhatNeural', female: 'en-IN-NeerjaNeural' },
  kha: { male: 'en-IN-PrabhatNeural', female: 'en-IN-NeerjaNeural' },
  lus: { male: 'en-IN-PrabhatNeural', female: 'en-IN-NeerjaNeural' },
  as: { male: 'as-IN-PriyomNeural', female: 'as-IN-YashicaNeural' },
  bn: { male: 'bn-IN-BashkarNeural', female: 'bn-IN-TanishaaNeural' },
  trp: { male: 'bn-IN-BashkarNeural', female: 'bn-IN-TanishaaNeural' },
  'mni-mtei': { male: 'bn-IN-BashkarNeural', female: 'bn-IN-TanishaaNeural' },
  gu: { male: 'gu-IN-NiranjanNeural', female: 'gu-IN-DhwaniNeural' },
  kn: { male: 'kn-IN-GaganNeural', female: 'kn-IN-SapnaNeural' },
  tcy: { male: 'kn-IN-GaganNeural', female: 'kn-IN-SapnaNeural' },
  ml: { male: 'ml-IN-MidhunNeural', female: 'ml-IN-SobhanaNeural' },
  mr: { male: 'mr-IN-ManoharNeural', female: 'mr-IN-AarohiNeural' },
  gom: { male: 'mr-IN-ManoharNeural', female: 'mr-IN-AarohiNeural' },
  ne: { male: 'ne-NP-SagarNeural', female: 'ne-NP-HemkalaNeural' },
  new: { male: 'ne-NP-SagarNeural', female: 'ne-NP-HemkalaNeural' },
  or: { male: 'hi-IN-MadhurNeural', female: 'en-US-AvaMultilingualNeural' },
  si: { male: 'si-LK-SameeraNeural', female: 'si-LK-ThiliniNeural' },
  ta: { male: 'ta-IN-ValluvarNeural', female: 'ta-IN-PallaviNeural' },
  te: { male: 'te-IN-MohanNeural', female: 'te-IN-ShrutiNeural' },
  ur: { male: 'ur-IN-SalmanNeural', female: 'ur-PK-UzmaNeural' },
  ks: { male: 'ur-IN-SalmanNeural', female: 'ur-IN-GulNeural' },
  'pa-arab': { male: 'ur-PK-AsadNeural', female: 'ur-PK-UzmaNeural' },
  sd: { male: 'ur-PK-AsadNeural', female: 'ur-PK-UzmaNeural' },
  af: { male: 'af-ZA-WillemNeural', female: 'af-ZA-AdriNeural' },
  sq: { male: 'sq-AL-IlirNeural', female: 'sq-AL-AnilaNeural' },
  am: { male: 'am-ET-AmehaNeural', female: 'am-ET-MekdesNeural' },
  ar: { male: 'ar-SA-HamedNeural', female: 'ar-SA-ZariyahNeural' },
  az: { male: 'az-AZ-BabekNeural', female: 'az-AZ-BanuNeural' },
  bg: { male: 'bg-BG-BorislavNeural', female: 'bg-BG-KalinaNeural' },
  my: { male: 'my-MM-ThihaNeural', female: 'my-MM-NilarNeural' },
  yue: { male: 'zh-HK-WanLungNeural', female: 'zh-HK-HiuMaanNeural' },
  ca: { male: 'ca-ES-EnricNeural', female: 'ca-ES-JoanaNeural' },
  ceb: { male: 'fil-PH-AngeloNeural', female: 'fil-PH-BlessicaNeural' },
  'zh-cn': { male: 'zh-CN-YunxiNeural', female: 'zh-CN-XiaoxiaoNeural' },
  'zh-tw': { male: 'zh-TW-YunJheNeural', female: 'zh-TW-HsiaoChenNeural' },
  zh: { male: 'zh-CN-YunxiNeural', female: 'zh-CN-XiaoxiaoNeural' },
  hr: { male: 'hr-HR-SreckoNeural', female: 'hr-HR-GabrijelaNeural' },
  cs: { male: 'cs-CZ-AntoninNeural', female: 'cs-CZ-VlastaNeural' },
  da: { male: 'da-DK-JeppeNeural', female: 'da-DK-ChristelNeural' },
  nl: { male: 'nl-NL-MaartenNeural', female: 'nl-NL-ColetteNeural' },
  en: { male: 'en-US-AndrewNeural', female: 'en-US-AriaNeural' },
  et: { male: 'et-EE-KertNeural', female: 'et-EE-AnuNeural' },
  tl: { male: 'fil-PH-AngeloNeural', female: 'fil-PH-BlessicaNeural' },
  fil: { male: 'fil-PH-AngeloNeural', female: 'fil-PH-BlessicaNeural' },
  fi: { male: 'fi-FI-HarriNeural', female: 'fi-FI-NooraNeural' },
  fr: { male: 'fr-FR-HenriNeural', female: 'fr-FR-DeniseNeural' },
  gl: { male: 'gl-ES-RoiNeural', female: 'gl-ES-SabelaNeural' },
  ka: { male: 'ka-GE-GiorgiNeural', female: 'ka-GE-EkaNeural' },
  de: { male: 'de-DE-ConradNeural', female: 'de-DE-KatjaNeural' },
  el: { male: 'el-GR-NestorasNeural', female: 'el-GR-AthinaNeural' },
  he: { male: 'he-IL-AvriNeural', female: 'he-IL-HilaNeural' },
  iw: { male: 'he-IL-AvriNeural', female: 'he-IL-HilaNeural' },
  hu: { male: 'hu-HU-TamasNeural', female: 'hu-HU-NoemiNeural' },
  is: { male: 'is-IS-GunnarNeural', female: 'is-IS-GudrunNeural' },
  id: { male: 'id-ID-ArdiNeural', female: 'id-ID-GadisNeural' },
  ga: { male: 'ga-IE-ColmNeural', female: 'ga-IE-OrlaNeural' },
  it: { male: 'it-IT-DiegoNeural', female: 'it-IT-ElsaNeural' },
  ja: { male: 'ja-JP-KeitaNeural', female: 'ja-JP-NanamiNeural' },
  jw: { male: 'jv-ID-DimasNeural', female: 'jv-ID-SitiNeural' },
  jv: { male: 'jv-ID-DimasNeural', female: 'jv-ID-SitiNeural' },
  kk: { male: 'kk-KZ-DauletNeural', female: 'kk-KZ-AigulNeural' },
  km: { male: 'km-KH-PisethNeural', female: 'km-KH-SreymomNeural' },
  ko: { male: 'ko-KR-InJoonNeural', female: 'ko-KR-SunHiNeural' },
  lo: { male: 'lo-LA-ChanthavongNeural', female: 'lo-LA-KeomanyNeural' },
  lv: { male: 'lv-LV-NilsNeural', female: 'lv-LV-EveritaNeural' },
  lt: { male: 'lt-LT-LeonasNeural', female: 'lt-LT-OnaNeural' },
  mk: { male: 'mk-MK-AleksandarNeural', female: 'mk-MK-MarijaNeural' },
  ms: { male: 'ms-MY-OsmanNeural', female: 'ms-MY-YasminNeural' },
  mt: { male: 'mt-MT-JosephNeural', female: 'mt-MT-GraceNeural' },
  mn: { male: 'mn-MN-BataaNeural', female: 'mn-MN-YesuiNeural' },
  no: { male: 'nb-NO-FinnNeural', female: 'nb-NO-PernilleNeural' },
  nb: { male: 'nb-NO-FinnNeural', female: 'nb-NO-PernilleNeural' },
  ps: { male: 'ps-AF-GulNawazNeural', female: 'ps-AF-LatifaNeural' },
  fa: { male: 'fa-IR-FaridNeural', female: 'fa-IR-DilaraNeural' },
  pl: { male: 'pl-PL-MarekNeural', female: 'pl-PL-ZofiaNeural' },
  pt: { male: 'pt-BR-AntonioNeural', female: 'pt-BR-FranciscaNeural' },
  ro: { male: 'ro-RO-EmilNeural', female: 'ro-RO-AlinaNeural' },
  ru: { male: 'ru-RU-DmitryNeural', female: 'ru-RU-SvetlanaNeural' },
  sr: { male: 'sr-RS-NicholasNeural', female: 'sr-RS-SophieNeural' },
  sk: { male: 'sk-SK-LukasNeural', female: 'sk-SK-ViktoriaNeural' },
  sl: { male: 'sl-SI-RokNeural', female: 'sl-SI-PetraNeural' },
  so: { male: 'so-SO-MuuseNeural', female: 'so-SO-UbaxNeural' },
  es: { male: 'es-ES-AlvaroNeural', female: 'es-ES-ElviraNeural' },
  su: { male: 'su-ID-JajangNeural', female: 'su-ID-TutiNeural' },
  sw: { male: 'sw-KE-RafikiNeural', female: 'sw-KE-ZuriNeural' },
  sv: { male: 'sv-SE-MattiasNeural', female: 'sv-SE-SofieNeural' },
  th: { male: 'th-TH-NiwatNeural', female: 'th-TH-PremwadeeNeural' },
  tr: { male: 'tr-TR-AhmetNeural', female: 'tr-TR-EmelNeural' },
  uk: { male: 'uk-UA-OstapNeural', female: 'uk-UA-PolinaNeural' },
  uz: { male: 'uz-UZ-SardorNeural', female: 'uz-UZ-MadinaNeural' },
  vi: { male: 'vi-VN-NamMinhNeural', female: 'vi-VN-HoaiMyNeural' },
  cy: { male: 'cy-GB-AledNeural', female: 'cy-GB-NiaNeural' },
  zu: { male: 'zu-ZA-ThembaNeural', female: 'zu-ZA-ThandoNeural' },
  hy: { male: 'ru-RU-DmitryNeural', female: 'ru-RU-SvetlanaNeural' },
  eu: { male: 'es-ES-AlvaroNeural', female: 'es-ES-ElviraNeural' },
  be: { male: 'ru-RU-DmitryNeural', female: 'ru-RU-SvetlanaNeural' },
  bs: { male: 'hr-HR-SreckoNeural', female: 'hr-HR-GabrijelaNeural' },
  ha: { male: 'en-NG-AbeoNeural', female: 'en-NG-EzinneNeural' },
  ig: { male: 'en-NG-AbeoNeural', female: 'en-NG-EzinneNeural' },
  yo: { male: 'en-NG-AbeoNeural', female: 'en-NG-EzinneNeural' },
  hmn: { male: 'en-US-AndrewNeural', female: 'en-US-AriaNeural' },
  ku: { male: 'tr-TR-AhmetNeural', female: 'tr-TR-EmelNeural' },
  ky: { male: 'ru-RU-DmitryNeural', female: 'ru-RU-SvetlanaNeural' },
  lb: { male: 'de-DE-ConradNeural', female: 'de-DE-KatjaNeural' },
  mi: { male: 'en-NZ-MitchellNeural', female: 'en-NZ-MollyNeural' },
  tg: { male: 'ru-RU-DmitryNeural', female: 'ru-RU-SvetlanaNeural' },
  tk: { male: 'tr-TR-AhmetNeural', female: 'tr-TR-EmelNeural' },
};

const ALLOWED_VOICES = new Set<string>([
  ...Object.values(NEURAL_VOICE_BY_LANG).flatMap((v) => [v.male, v.female]),
  'hi-IN-MadhurNeural',
  'en-US-AvaMultilingualNeural',
  'en-US-EmmaMultilingualNeural',
  'en-IN-NeerjaExpressiveNeural',
  'en-US-AndrewMultilingualNeural',
  'en-US-BrianMultilingualNeural',
  'mr-IN-AarohiNeural',
  'en-IN-PrabhatNeural',
  'en-IN-NeerjaNeural',
  'en-US-AndrewNeural',
  'en-US-AriaNeural',
  'en-US-GuyNeural',
  'en-US-JennyNeural',
  'ko-KR-InJoonNeural',
  'ko-KR-SunHiNeural',
  'ko-KR-HyunsuNeural',
  'ur-PK-AsadNeural',
  'ur-PK-UzmaNeural',
  'ur-IN-SalmanNeural',
  'ur-IN-GulNeural',
  'as-IN-PriyomNeural',
  'as-IN-YashicaNeural',
  'bn-IN-BashkarNeural',
  'bn-IN-TanishaaNeural',
  'bn-BD-PradeepNeural',
  'bn-BD-NabanitaNeural',
  'mr-IN-ManoharNeural',
  'mr-IN-AarohiNeural',
  'ta-IN-ValluvarNeural',
  'ta-IN-PallaviNeural',
  'te-IN-MohanNeural',
  'te-IN-ShrutiNeural',
  'gu-IN-NiranjanNeural',
  'gu-IN-DhwaniNeural',
  'ne-NP-SagarNeural',
  'ne-NP-HemkalaNeural',
  'zh-CN-YunxiNeural',
  'zh-CN-XiaoxiaoNeural',
  'zh-CN-YunjianNeural',
  'zh-CN-XiaoyiNeural',
  'ja-JP-KeitaNeural',
  'ja-JP-NanamiNeural',
]);

// --- Security Helpers ---
function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isPrivateOrBlockedIp(ip: string): boolean {
  const normalized = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some(Number.isNaN)) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    const low = normalized.toLowerCase();
    if (low === '::1' || low === '::') return true;
    if (low.startsWith('fc') || low.startsWith('fd') || low.startsWith('fe80')) return true;
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Invalid protocol');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Blocked internal host');
  }
  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) throw new Error('Blocked IP');
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) throw new Error('Host resolution failed');
  for (const rec of records) {
    if (isPrivateOrBlockedIp(rec.address)) {
      throw new Error('Blocked resolved private IP');
    }
  }
  return parsed;
}

// --- Edge Neural TTS Helpers ---
function generateSecMsGec(): string {
  // Windows file time ticks since 1601-01-01 in 100-ns intervals
  const WIN_EPOCH_DIFF_SEC = 11644473600n;
  const nowSec = BigInt(Math.floor(Date.now() / 1000));
  let ticks = (nowSec + WIN_EPOCH_DIFF_SEC) * 10000000n;
  // Round down to nearest 5 minutes (300 seconds = 3_000_000_000 ticks)
  ticks -= ticks % 3000000000n;
  const toHash = `${ticks.toString()}${TRUSTED_CLIENT_TOKEN}`;
  return crypto.createHash('sha256').update(toHash, 'ascii').digest('hex').toUpperCase();
}

function clampPercentDelta(raw: unknown, fallback = '+0%'): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const pct = Math.max(-40, Math.min(50, Math.round((raw - 1) * 100)));
    return `${pct >= 0 ? '+' : ''}${pct}%`;
  }
  if (typeof raw === 'string') {
    const m = raw.trim().match(/^([+-]?\d{1,2})%$/);
    if (m) {
      const n = Math.max(-40, Math.min(50, parseInt(m[1], 10)));
      return `${n >= 0 ? '+' : ''}${n}%`;
    }
  }
  return fallback;
}

function clampPitchHz(raw: unknown, fallback = '+0Hz'): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const hz = Math.max(-45, Math.min(45, Math.round((raw - 1) * 90)));
    return `${hz >= 0 ? '+' : ''}${hz}Hz`;
  }
  if (typeof raw === 'string') {
    const m = raw.trim().match(/^([+-]?\d{1,2})(Hz|%)$/i);
    if (m) {
      const n = Math.max(-45, Math.min(45, parseInt(m[1], 10)));
      return `${n >= 0 ? '+' : ''}${n}${m[2].toLowerCase() === 'hz' ? 'Hz' : '%'}`;
    }
  }
  return fallback;
}

let edge403CooldownUntil = 0;

function synthesizeEdgeNeuralTts(
  text: string,
  voice: string,
  rate: string,
  pitch: string
): Promise<Buffer> {
  if (Date.now() < edge403CooldownUntil) {
    const err = new Error('Edge TTS 403 cooldown active') as Error & { statusCode?: number };
    err.statusCode = 403;
    return Promise.reject(err);
  }
  return new Promise((resolve, reject) => {
    const requestId = crypto.randomBytes(16).toString('hex');
    const secMsGec = generateSecMsGec();
    const wsUrl = `${EDGE_WS_BASE}?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}&Sec-MS-GEC=${secMsGec}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}&ConnectionId=${requestId}`;

    const ws = new WebSocket(wsUrl, {
      headers: {
        Pragma: 'no-cache',
        'Cache-Control': 'no-cache',
        Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
        'Accept-Encoding': 'gzip, deflate, br',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    const audioChunks: Buffer[] = [];
    let settled = false;
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          ws.terminate();
        } catch {}
        reject(new Error('Edge TTS timeout'));
      }
    }, 6500);

    const finishError = (err: Error) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        try {
          ws.terminate();
        } catch {}
        reject(err);
      }
    };

    ws.on('open', () => {
      const timestamp = new Date().toUTCString();
      const configMsg =
        `X-Timestamp:${timestamp}\r\n` +
        `Content-Type:application/json; charset=utf-8\r\n` +
        `Path:speech.config\r\n\r\n` +
        JSON.stringify({
          context: {
            synthesis: {
              audio: {
                metadataoptions: {
                  sentenceBoundaryEnabled: 'false',
                  wordBoundaryEnabled: 'false',
                },
                outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
              },
            },
          },
        });
      ws.send(configMsg);

      const safeText = escapeXml(text);
      const voiceParts = voice.split('-');
      const lang = voiceParts.length >= 2 ? `${voiceParts[0]}-${voiceParts[1]}` : 'hi-IN';
      const ssml =
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${lang}'>` +
        `<voice name='${voice}'>` +
        `<prosody pitch='${pitch}' rate='${rate}' volume='+0%'>${safeText}</prosody>` +
        `</voice></speak>`;

      const ssmlMsg =
        `X-RequestId:${requestId}\r\n` +
        `Content-Type:application/ssml+xml\r\n` +
        `X-Timestamp:${timestamp}\r\n` +
        `Path:ssml\r\n\r\n` +
        ssml;
      ws.send(ssmlMsg);
    });

    ws.on('message', (data, isBinary) => {
      if (!isBinary) {
        const str = data.toString('utf8');
        if (str.includes('Path:turn.end')) {
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            try {
              ws.close();
            } catch {}
            const combined = Buffer.concat(audioChunks);
            if (combined.length > 0) {
              resolve(combined);
            } else {
              reject(new Error('Edge TTS returned empty audio'));
            }
          }
        }
        return;
      }

      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
      if (buf.length < 2) return;
      const headerLength = buf.readUInt16BE(0);
      const headerEnd = 2 + headerLength;
      if (headerEnd >= buf.length) return;
      const headerText = buf.subarray(2, headerEnd).toString('utf8');
      if (headerText.includes('Path:audio')) {
        audioChunks.push(buf.subarray(headerEnd));
      }
    });

    ws.on('unexpected-response', (_req, res) => {
      const code = res.statusCode || 502;
      if (code === 403) {
        edge403CooldownUntil = Date.now() + 5 * 60 * 1000;
      }
      try {
        res.resume();
      } catch {}
      const err = new Error(`Edge WS unexpected HTTP ${code}`) as Error & { statusCode?: number };
      err.statusCode = code;
      finishError(err);
    });

    ws.on('error', (err) => {
      const msg = err instanceof Error ? err.message : 'Edge WS error';
      if (/\b403\b/.test(msg)) {
        edge403CooldownUntil = Date.now() + 5 * 60 * 1000;
      }
      finishError(err instanceof Error ? err : new Error(msg));
    });

    ws.on('close', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        const combined = Buffer.concat(audioChunks);
        if (combined.length > 0) resolve(combined);
        else reject(new Error('Edge WS closed without audio'));
      }
    });
  });
}

function splitServerTtsChunks(text: string, maxLen = 180): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const chunks: string[] = [];
  const sentences = clean.split(/(?<=[.!?।,;:])\s+/);
  let buf = '';
  for (const s of sentences) {
    if (!s) continue;
    if (s.length > maxLen) {
      if (buf) {
        chunks.push(buf.trim());
        buf = '';
      }
      for (const w of s.split(/\s+/)) {
        if ((buf + ' ' + w).trim().length > maxLen) {
          if (buf) chunks.push(buf.trim());
          buf = w.slice(0, maxLen);
        } else {
          buf = (buf + ' ' + w).trim();
        }
      }
      continue;
    }
    if ((buf + ' ' + s).trim().length > maxLen) {
      if (buf) chunks.push(buf.trim());
      buf = s;
    } else {
      buf = (buf + ' ' + s).trim();
    }
  }
  if (buf) chunks.push(buf.trim());
  return chunks;
}

async function synthesizeGoogleGtxTts(text: string, lang: string): Promise<Buffer> {
  const cleanLang = (lang || 'hi').trim();
  const base = cleanLang.split('-')[0].toLowerCase();
  const tl = cleanLang.toLowerCase().startsWith('zh')
    ? 'zh-CN'
    : base === 'mai' || base === 'bho' || base === 'hinglish'
      ? 'hi'
      : base === 'as' || base === 'trp' || base === 'mni'
        ? 'bn'
        : base || 'hi';
  const chunks = splitServerTtsChunks(text.slice(0, 600), 180);
  const bufs: Buffer[] = [];
  for (const chunk of chunks) {
    let chunkBuf: Buffer | null = null;
    for (let attempt = 0; attempt < 2 && !chunkBuf; attempt++) {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
        tl
      )}&q=${encodeURIComponent(chunk)}`;
      const resp = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
          Referer: 'https://translate.google.com/',
        },
      });
      if (resp.ok) {
        const arr = Buffer.from(await resp.arrayBuffer());
        if (arr.length > 0) chunkBuf = arr;
      }
    }
    if (chunkBuf) bufs.push(chunkBuf);
  }
  if (bufs.length === 0) {
    throw new Error('GTX TTS returned empty chunks');
  }
  return Buffer.concat(bufs);
}

// --- Catalog CSV & Watch OG Metadata Helpers ---
interface WatchMetaItem {
  slug: string;
  title: string;
  description: string;
  image: string;
  audio: string;
  year: string;
  episodes: string;
}

const BUILTIN_WATCH_FALLBACKS: WatchMetaItem[] = [
  {
    slug: 'family-matters-2026',
    title: 'Family Matters (2026)',
    description:
      'Stream Family Matters (2026) in Clean Hindi Audio & 1080p FHD on AsiaFlix Prime.',
    image:
      'https://raw.githubusercontent.com/apr79813-gif/asiaflix-bot/main/logo.png',
    audio: 'Hindi Dubbed',
    year: '2026',
    episodes: '6',
  },
];

function createSlug(title: string): string {
  const cleaned = (title || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'drama';
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(current);
      current = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      row.push(current);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current);
    if (row.some((c) => c.trim().length > 0)) rows.push(row);
  }
  return rows;
}

let cachedCatalogMeta: { fetchedAt: number; items: WatchMetaItem[] } = {
  fetchedAt: 0,
  items: [...BUILTIN_WATCH_FALLBACKS],
};

async function getWatchCatalogMeta(): Promise<WatchMetaItem[]> {
  const now = Date.now();
  if (now - cachedCatalogMeta.fetchedAt < 120_000 && cachedCatalogMeta.items.length > 1) {
    return cachedCatalogMeta.items;
  }
  try {
    const sheetUrl = process.env.VITE_GOOGLE_SHEET_URL || DEFAULT_SHEET_CSV_URL;
    const resp = await fetch(sheetUrl, { headers: { Accept: 'text/csv' } });
    if (!resp.ok) return cachedCatalogMeta.items;
    const csvText = await resp.text();
    const rows = parseCsvRows(csvText);
    if (rows.length < 2) return cachedCatalogMeta.items;

    const headers = rows[0].map((h) => h.trim().toLowerCase());
    const idxTitle = headers.findIndex((h) => h === 'title' || h.includes('title'));
    const idxThumb = headers.findIndex((h) => h.includes('thumb') || h.includes('banner'));
    const idxPoster = headers.findIndex((h) => h.includes('poster') || h.includes('image'));
    const idxAudio = headers.findIndex((h) => h.includes('audio'));
    const idxYear = headers.findIndex((h) => h.includes('year'));
    const idxEps = headers.findIndex((h) => h.includes('episode'));
    const idxDesc = headers.findIndex((h) => h.includes('desc') || h.includes('synop'));

    const items: WatchMetaItem[] = [];
    for (let r = 1; r < rows.length; r++) {
      const cols = rows[r];
      const title = (idxTitle >= 0 ? cols[idxTitle] : cols[0] || '').trim();
      if (!title) continue;
      const thumb = idxThumb >= 0 ? (cols[idxThumb] || '').trim() : '';
      const poster = idxPoster >= 0 ? (cols[idxPoster] || '').trim() : '';
      const audio = idxAudio >= 0 ? (cols[idxAudio] || '').trim() : 'Hindi Dubbed';
      const year = idxYear >= 0 ? (cols[idxYear] || '').trim() : '2026';
      const episodes = idxEps >= 0 ? (cols[idxEps] || '').trim() : '';
      const rawDesc = idxDesc >= 0 ? (cols[idxDesc] || '').trim() : '';

      const image = /^https?:\/\//i.test(thumb)
        ? thumb
        : /^https?:\/\//i.test(poster)
          ? poster
          : DEFAULT_LOGO_URL;

      items.push({
        slug: createSlug(title),
        title,
        description:
          rawDesc.slice(0, 175) ||
          `Watch ${title} in ${audio || 'Clean Hindi Audio'} & 1080p HD on AsiaFlix Prime.`,
        image,
        audio: audio || 'Hindi Dubbed',
        year,
        episodes,
      });
    }
    if (items.length > 0) {
      cachedCatalogMeta = { fetchedAt: now, items: [...items, ...BUILTIN_WATCH_FALLBACKS] };
    }
  } catch {
    // Keep existing cache
  }
  return cachedCatalogMeta.items;
}

function computeServerLiveBuildHash(): string {
  try {
    const hash = crypto.createHash('sha256');
    const candidateFiles = [
      path.resolve(process.cwd(), 'package.json'),
      path.resolve(process.cwd(), 'dist', 'index.html'),
      path.resolve(process.cwd(), 'src', 'App.tsx'),
      path.resolve(process.cwd(), 'public', 'sw.js'),
    ];
    for (const filePath of candidateFiles) {
      if (fs.existsSync(filePath)) {
        const stat = fs.statSync(filePath);
        hash.update(`${path.basename(filePath)}:${stat.size}:${Math.floor(stat.mtimeMs)}|`);
        if (filePath.endsWith('index.html') || filePath.endsWith('package.json')) {
          hash.update(fs.readFileSync(filePath, 'utf8').slice(0, 4096));
        }
      }
    }
    return hash.digest('hex').slice(0, 12);
  } catch {
    return Date.now().toString(36);
  }
}

const LIVE_BUILD_HASH = computeServerLiveBuildHash();

let cachedSheetApkMeta: { fetchedAt: number; url: string | null } = {
  fetchedAt: 0,
  url: null,
};

async function getLiveSheetApkUrl(): Promise<string | null> {
  const envUrl = (process.env.OFFICIAL_APK_URL || '').trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }

  const now = Date.now();
  if (now - cachedSheetApkMeta.fetchedAt < 90_000) {
    return cachedSheetApkMeta.url;
  }

  try {
    const sheetUrl = process.env.VITE_GOOGLE_SHEET_URL || DEFAULT_SHEET_CSV_URL;
    const resp = await fetch(sheetUrl, { headers: { Accept: 'text/csv' } });
    if (!resp.ok) return cachedSheetApkMeta.url;
    const csvText = await resp.text();
    const rows = parseCsvRows(csvText);
    if (rows.length < 2) return cachedSheetApkMeta.url;

    const headers = rows[0].map((h) => h.trim().toLowerCase());
    const idxApk = headers.findIndex(
      (h) =>
        h === 'apk' ||
        h === 'apk link' ||
        h === 'apk url' ||
        h === 'android apk' ||
        h === 'official apk' ||
        h.includes('apk')
    );
    const idxTitle = headers.findIndex((h) => h === 'title' || h.includes('title'));
    const idxCategory = headers.findIndex((h) => h.includes('cat') || h.includes('type'));

    let resolved: string | null = null;
    for (let r = 1; r < rows.length; r++) {
      const cols = rows[r];
      if (idxApk >= 0) {
        const candidate = (cols[idxApk] || '').trim();
        if (/^https?:\/\/.+/i.test(candidate)) {
          resolved = candidate;
          break;
        }
      }
      const rowTitle = idxTitle >= 0 ? (cols[idxTitle] || '').trim() : '';
      const rowCat = idxCategory >= 0 ? (cols[idxCategory] || '').trim() : '';
      const combined = `${rowTitle} ${rowCat}`;
      if (/asiaflix\s*use/i.test(combined)) {
        const apkLineMatch = cols
          .join('\n')
          .match(/^\s*apk(?:\s*link|\s*url)?\s*[:=]\s*(https?:\/\/\S+)/im);
        if (apkLineMatch?.[1]) {
          resolved = apkLineMatch[1].trim();
          break;
        }
      }
    }

    cachedSheetApkMeta = { fetchedAt: now, url: resolved };
    return resolved;
  } catch {
    return cachedSheetApkMeta.url;
  }
}

function findLocalApkFilePath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'dist', 'AsiaFlix-Prime-Latest.apk'),
    path.resolve(process.cwd(), 'public', 'AsiaFlix-Prime-Latest.apk'),
    path.resolve(process.cwd(), 'dist', 'AsiaFlix-Prime-v2.6.apk'),
    path.resolve(process.cwd(), 'public', 'AsiaFlix-Prime-v2.6.apk'),
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      return filePath;
    }
  }
  return null;
}

function injectWatchOgMeta(
  html: string,
  meta: { title: string; description: string; image: string; url: string }
): string {
  const t = escapeHtmlAttr(meta.title);
  const d = escapeHtmlAttr(meta.description);
  const img = escapeHtmlAttr(meta.image);
  const u = escapeHtmlAttr(meta.url);

  let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${t}</title>`);
  const replacements: Array<[RegExp, string]> = [
    [
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${d}" />`,
    ],
    [
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${t}" />`,
    ],
    [
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${d}" />`,
    ],
    [
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${img}" />`,
    ],
    [
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${u}" />`,
    ],
    [
      /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:card" content="summary_large_image" />`,
    ],
    [
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${t}" />`,
    ],
    [
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${d}" />`,
    ],
    [
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${img}" />`,
    ],
  ];
  for (const [regex, tag] of replacements) {
    out = out.replace(regex, tag);
  }
  return out;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);
  const isValidChatIdFormat = (c: string): boolean => /^(@[a-zA-Z0-9_]{4,64}|-?\d{5,20})$/.test(c);
  const collectTelegramTokens = (
    bodyToken: unknown,
    preferSupport = false
  ): string[] => {
    const extraTokens = (process.env.TELEGRAM_BOT_TOKENS || '')
      .split(/[\s,;]+/)
      .map((t) => t.trim());
    const rawList = preferSupport
      ? [
          typeof bodyToken === 'string' ? bodyToken.trim() : '',
          process.env.TELEGRAM_REQUEST_BOT_TOKEN?.trim() || '',
          process.env.TELEGRAM_SUPPORT_BOT_TOKEN?.trim() || '',
          process.env.TELEGRAM_BOT_TOKEN?.trim() || '',
          process.env.TELEGRAM_AGENT_BOT_TOKEN?.trim() || '',
          process.env.TELEGRAM_BACKUP_BOT_TOKEN?.trim() || '',
          ...extraTokens,
        ]
      : [
          typeof bodyToken === 'string' ? bodyToken.trim() : '',
          process.env.TELEGRAM_REQUEST_BOT_TOKEN?.trim() || '',
          process.env.TELEGRAM_BOT_TOKEN?.trim() || '',
          process.env.TELEGRAM_STREAM_BOT_TOKEN?.trim() || '',
          process.env.TELEGRAM_AGENT_BOT_TOKEN?.trim() || '',
          process.env.TELEGRAM_BACKUP_BOT_TOKEN?.trim() || '',
          ...extraTokens,
        ];
    const seen = new Set<string>();
    const valid: string[] = [];
    for (const tk of rawList) {
      if (tk && isValidBotTokenFormat(tk) && !seen.has(tk)) {
        seen.add(tk);
        valid.push(tk);
      }
    }
    return valid;
  };

  const collectReleaseChatIds = (body: Record<string, unknown>): string[] => {
    const rawTargets: string[] = [];
    if (Array.isArray(body.chatIds)) {
      for (const item of body.chatIds) {
        if (typeof item === 'string') {
          item.split(',').forEach((s) => rawTargets.push(s.trim()));
        }
      }
    }
    if (typeof body.chatId === 'string' && body.chatId.trim()) {
      body.chatId.split(',').forEach((s) => rawTargets.push(s.trim()));
    }

    if (rawTargets.length === 0) {
      const envChat = (process.env.TELEGRAM_STREAM_CHAT_ID || '').trim();
      const envMain = (process.env.TELEGRAM_MAIN_CHANNEL_ID || '-1003730319875').trim();
      const defaults = envChat
        ? envChat
            .split(',')
            .map((s) => s.trim())
            .filter((s) => s.toLowerCase() !== '@aisaflixprime')
        : [envMain, '-1005611533450'];
      rawTargets.push(...(defaults.length > 0 ? defaults : [envMain, '-1005611533450']));
    }
    const seen = new Set<string>();
    const valid: string[] = [];
    for (const raw of rawTargets) {
      if (!raw || raw === '9127939787' || raw === '-1004303101631') continue;
      const key = raw.toLowerCase();
      if (isValidChatIdFormat(raw) && !seen.has(key)) {
        seen.add(key);
        valid.push(raw);
      }
    }
    return { targets: valid, blockedPartnerTarget: false };
  };

  const sendWebhookMessage = async (
    tokens: string[],
    chatId: string | number,
    text: string,
    replyToMessageId?: number
  ): Promise<boolean> => {
    for (const token of tokens) {
      try {
        const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: text.slice(0, 4000),
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            ...(replyToMessageId ? { reply_to_message_id: replyToMessageId } : {}),
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as { ok?: boolean };
        if (data.ok) return true;
      } catch {
        // try next token
      }
    }
    return false;
  };

  // Unified Telegram Proxy: Private Support / Drama Request Group (-1004303101631)
  app.post('/api/telegram/support', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
      const rawChat = typeof body.chatId === 'string' ? body.chatId.trim() : '';
      const chatId = rawChat || process.env.TELEGRAM_SUPPORT_CHAT_ID?.trim() || '-1004303101631';
      const candidateTokens = collectTelegramTokens(body.botToken, true);

      const isEmptyRequestSpam =
        !text ||
        /^request\s*:\s*["'""']*\s*$/i.test(text) ||
        /^request\s*sent!?$/i.test(text) ||
        text.replace(/[\s"'`:_-]/g, '').length < 3;
      if (isEmptyRequestSpam) {
        res.status(400).json({ ok: false, error: 'Meaningful message text is required.' });
        return;
      }
      const lowerChat = chatId.toLowerCase();
      if (
        lowerChat === '@aisaflixprime' ||
        lowerChat === '@asiaflixprimeofficial' ||
        lowerChat === 'https://t.me/aisaflixprime' ||
        lowerChat === 'https://t.me/asiaflixprimeofficial' ||
        lowerChat === 'https://t.me/+yjh68lvfrt9hzdvl' ||
        lowerChat === 'https://t.me/+grgdiwbnl6owzwe1' ||
        chatId === '9127939787' ||
        chatId === '-1003730319875' ||
        chatId === '-1005611533450' ||
        chatId === '-1005623977250'
      ) {
        res.status(403).json({ ok: false, error: 'Support messages cannot be posted to public stream channels.' });
        return;
      }
      if (!isValidChatIdFormat(chatId)) {
        res.status(400).json({ ok: false, error: 'Invalid Telegram chatId format.' });
        return;
      }
      if (candidateTokens.length === 0) {
        res.status(500).json({
          ok: false,
          error: 'Telegram bot token not configured on server. Add TELEGRAM_BOT_TOKEN or TELEGRAM_REQUEST_BOT_TOKEN in server environment variables.',
        });
        return;
      }

      let lastError = 'Telegram support send failed.';
      for (const token of candidateTokens) {
        try {
          const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: chatId,
              text,
              parse_mode: 'HTML',
              disable_web_page_preview: true,
            }),
          });
          const data = (await tgResp.json()) as {
            ok?: boolean;
            result?: { message_id?: number };
            description?: string;
          };
          if (data.ok) {
            res.json({ ok: true, messageId: data.result?.message_id });
            return;
          }
          lastError = data.description || lastError;
        } catch {
          // try next failover token
        }
      }
      res.status(502).json({ ok: false, error: lastError });
    } catch {
      res.status(500).json({ ok: false, error: 'Telegram support proxy error.' });
    }
  });

  const extractWebhookMedia = (m: Record<string, unknown>) => {
    const mediaExt = /\.(mp4|mkv|webm|mov|m4v|mp3|m4a|wav|aac|ogg|opus|flac)$/i;
    const video = m.video as Record<string, unknown> | undefined;
    if (video && typeof video.file_id === 'string' && video.file_id.trim()) {
      return {
        kind: 'Video',
        fileId: video.file_id.trim(),
        fileName: typeof video.file_name === 'string' && video.file_name.trim() ? video.file_name.trim() : 'telegram-video.mp4',
        fileSize: typeof video.file_size === 'number' ? video.file_size : 0,
      };
    }
    const audio = m.audio as Record<string, unknown> | undefined;
    if (audio && typeof audio.file_id === 'string' && audio.file_id.trim()) {
      return {
        kind: 'Audio',
        fileId: audio.file_id.trim(),
        fileName: typeof audio.file_name === 'string' && audio.file_name.trim() ? audio.file_name.trim() : 'telegram-audio.mp3',
        fileSize: typeof audio.file_size === 'number' ? audio.file_size : 0,
      };
    }
    const voice = m.voice as Record<string, unknown> | undefined;
    if (voice && typeof voice.file_id === 'string' && voice.file_id.trim()) {
      return {
        kind: 'Voice',
        fileId: voice.file_id.trim(),
        fileName: 'voice-dub.ogg',
        fileSize: typeof voice.file_size === 'number' ? voice.file_size : 0,
      };
    }
    const doc = m.document as Record<string, unknown> | undefined;
    if (doc && typeof doc.file_id === 'string' && doc.file_id.trim()) {
      const fn = typeof doc.file_name === 'string' ? doc.file_name.trim() : '';
      const mt = typeof doc.mime_type === 'string' ? doc.mime_type.toLowerCase() : '';
      if (mt.startsWith('video/') || mt.startsWith('audio/') || mediaExt.test(fn)) {
        return {
          kind: 'Document',
          fileId: doc.file_id.trim(),
          fileName: fn || (mt.startsWith('audio/') ? 'telegram-audio.mp3' : 'telegram-video.mp4'),
          fileSize: typeof doc.file_size === 'number' ? doc.file_size : 0,
        };
      }
    }
    return null;
  };

  // Self-Contained Telegram Bot Webhook Guard & Bidirectional Request/Reply Router
  app.post('/api/telegram/webhook', async (req: Request, res: Response) => {
    try {
      const update = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      if (
        update.channel_post ||
        update.edited_channel_post ||
        update.my_chat_member ||
        update.chat_member ||
        update.chat_join_request ||
        update.callback_query ||
        update.inline_query
      ) {
        res.status(200).json({ ok: true, ignored: true });
        return;
      }

      const msg = (update.message || update.edited_message) as Record<string, unknown> | undefined;

      if (
        !msg ||
        msg.new_chat_members ||
        msg.left_chat_member ||
        msg.group_chat_created ||
        msg.supergroup_chat_created ||
        msg.channel_chat_created ||
        msg.pinned_message
      ) {
        res.status(200).json({ ok: true, ignored: true });
        return;
      }

      const fromObj = (msg.from || {}) as Record<string, unknown>;
      if (fromObj.is_bot === true) {
        res.status(200).json({ ok: true, ignored: true });
        return;
      }

      const chatObj = (msg.chat || {}) as Record<string, unknown>;
      const chatType = typeof chatObj.type === 'string' ? chatObj.type : '';
      const chatIdStr = chatObj.id !== undefined ? String(chatObj.id) : '';
      const supportGroupId = (process.env.TELEGRAM_SUPPORT_CHAT_ID || '-1004303101631').trim();
      const tokens = collectTelegramTokens(undefined, true);
      const msgText = typeof msg.text === 'string' ? msg.text.trim() : '';

      if (chatType !== 'private' && chatIdStr !== supportGroupId) {
        res.status(200).json({ ok: true, ignored: true });
        return;
      }

      if (chatIdStr === supportGroupId) {
        const replied = msg.reply_to_message as Record<string, unknown> | undefined;
        const repliedText =
          (typeof replied?.text === 'string' ? replied.text : '') ||
          (typeof replied?.caption === 'string' ? replied.caption : '');
        const userIdMatch = repliedText.match(/User ID:\s*(\d{5,20})/i);
        if (userIdMatch && msgText && tokens.length > 0) {
          const delivered = await sendWebhookMessage(
            tokens,
            userIdMatch[1],
            `💬 <b>AsiaFlix Prime Support Reply:</b>\n\n${escapeXml(msgText)}`
          );
          res.status(200).json({ ok: true, forwardedReply: delivered });
          return;
        }
        res.status(200).json({ ok: true, ignored: true });
        return;
      }

      if (chatType !== 'private') {
        res.status(200).json({ ok: true, ignored: true });
        return;
      }

      const fromId = fromObj.id !== undefined ? String(fromObj.id) : '';
    const fromName =
      [fromObj.first_name, fromObj.last_name]
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .join(' ') || 'Viewer';
    const username = typeof fromObj.username === 'string' && fromObj.username ? `@${fromObj.username}` : '';

    const extractedMedia = extractWebhookMedia(msg);
    if (extractedMedia && tokens.length > 0 && fromId) {
      const proxyStreamUrl = `${SITE_BASE_URL}/api/okru-proxy?tg_file_id=${encodeURIComponent(extractedMedia.fileId)}`;
      const sizeMb = extractedMedia.fileSize > 0 ? `${(extractedMedia.fileSize / (1024 * 1024)).toFixed(2)} MB` : 'Unknown size';
      const sizeWarning =
        extractedMedia.fileSize > 20 * 1024 * 1024
          ? `\n\n⚠️ <b>20MB Telegram Bot API Notice:</b> File size is <b>${escapeXml(sizeMb)}</b>. Telegram Bot API <code>getFile</code> allows up to 20 MB per file.`
          : '';
      const replyHtml = [
        `🎬 <b>AsiaFlix Prime Stream Link Ready (${escapeXml(extractedMedia.kind)})</b>`,
        `📁 <b>File:</b> ${escapeXml(extractedMedia.fileName)} (${escapeXml(sizeMb)})`,
        '',
        `<b>Copy &amp; Paste into Google Sheet:</b>`,
        `<code>Ep 1 = ${escapeXml(proxyStreamUrl)}</code>`,
        '',
        `<b>For AsiaFlix Voice-Only Dub (preserves BGM):</b>`,
        `<code>AD1 = ${escapeXml(proxyStreamUrl)}</code>`,
        '',
        `<b>For Full Fan Dub Audio (replaces video audio):</b>`,
        `<code>FD1 = ${escapeXml(proxyStreamUrl)}</code>${sizeWarning}`,
      ].join('\n');
      await sendWebhookMessage(
        tokens,
        fromId,
        replyHtml,
        typeof msg.message_id === 'number' ? msg.message_id : undefined
      );
      res.status(200).json({ ok: true, mediaLinkGenerated: true });
      return;
    }

    const isEmptyOrSpam =
      !msgText ||
      /^request\s*:\s*["'""']*\s*$/i.test(msgText) ||
      /^request\s*sent!?$/i.test(msgText);

    if (isEmptyOrSpam) {
      res.status(200).json({ ok: true, ignored: true });
      return;
    }

    if (/^\/start(\s|$)/i.test(msgText)) {
      if (tokens.length > 0 && fromId) {
        await sendWebhookMessage(
          tokens,
          fromId,
          `🎬 <b>Welcome to AsiaFlix Prime Support!</b>\n\nSend any Asian Drama, Movie, Episode, or Support question below — or forward any audio/video file to generate a direct stream link (<code>Ep 1</code> / <code>AD1</code> / <code>FD1</code>).`
        );
      }
      res.status(200).json({ ok: true, started: true });
      return;
    }

    if (tokens.length > 0 && fromId) {
      const forwardBody = [
        `📩 <b>New Viewer Message / Drama Request</b>`,
        `👤 <b>From:</b> ${escapeXml(fromName)} ${username ? `(${escapeXml(username)})` : ''}`,
        `🆔 <b>User ID:</b> <code>${escapeXml(fromId)}</code>`,
        '',
        `💬 ${escapeXml(msgText)}`,
      ].join('\n');
      await sendWebhookMessage(tokens, supportGroupId, forwardBody);
      await sendWebhookMessage(
        tokens,
        fromId,
        `✅ Received! Your request has been sent to the AsiaFlix Prime team.`,
        typeof msg.message_id === 'number' ? msg.message_id : undefined
      );
    }

      res.status(200).json({ ok: true, received: true });
    } catch {
      res.status(200).json({ ok: true, ignored: true });
    }
  });

  app.post('/api/telegram/setup-webhook', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as { botToken?: string };
      const tokens = collectTelegramTokens(body.botToken, true);
      if (tokens.length === 0) {
        res.status(400).json({ ok: false, error: 'Telegram bot tokens are not configured on server.' });
        return;
      }
      const protoHeader = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
      const hostHeader = (req.headers['x-forwarded-host'] as string) || req.get('host') || '';
      const isLiveHttps = protoHeader === 'https' && hostHeader && !/localhost|127\.0\.0\.1/i.test(hostHeader);
      const webhookUrl = isLiveHttps
        ? `https://${hostHeader}/api/telegram/webhook`
        : `${SITE_BASE_URL}/api/telegram/webhook`;

      const outcomes: Array<{ ok: boolean; description?: string }> = [];
      for (const tk of tokens) {
        try {
          const tgResp = await fetch(
            `https://api.telegram.org/bot${tk}/setWebhook?url=${encodeURIComponent(webhookUrl)}&drop_pending_updates=true`,
            { method: 'POST' }
          );
          const json = (await tgResp.json().catch(() => ({}))) as { ok?: boolean; description?: string };
          outcomes.push({ ok: Boolean(json.ok), description: json.description });
        } catch {
          outcomes.push({ ok: false, description: 'Network error contacting Telegram.' });
        }
      }
      const anyOk = outcomes.some((o) => o.ok);
      res.status(anyOk ? 200 : 502).json({
        ok: anyOk,
        webhookUrl,
        boundCount: outcomes.filter((o) => o.ok).length,
        outcomes,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Webhook setup failed.' });
    }
  });

  const releaseDedupMap = new Map<string, number>();

  // Multi-Target & Multi-Token Failover Telegram Proxy: Public Stream Releases
  app.post('/api/telegram/release', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawCaption =
        typeof body.caption === 'string' && body.caption.trim()
          ? body.caption.trim()
          : typeof body.text === 'string'
          ? body.text.trim()
          : '';
      const caption = rawCaption.slice(0, 4096);
      const targetChatIds = collectReleaseChatIds(body);
      const candidateTokens = collectTelegramTokens(body.botToken, false);

      if (!caption) {
        res.status(400).json({ ok: false, error: 'Release caption or text is required.' });
        return;
      }
      if (targetChatIds.length === 0) {
        res.status(400).json({ ok: false, error: 'No valid Telegram release channel/chat ID provided.' });
        return;
      }

      const replyMarkup = body.replyMarkup && typeof body.replyMarkup === 'object' ? body.replyMarkup : undefined;
      const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
      const imageUrl =
        typeof body.imageUrl === 'string' && body.imageUrl.trim()
          ? body.imageUrl.trim()
          : typeof body.photoUrl === 'string'
          ? body.photoUrl.trim()
          : '';

      if (candidateTokens.length === 0) {
        res.status(500).json({
          ok: false,
          error:
            'Telegram bot token not configured on server. Add TELEGRAM_BOT_TOKEN or TELEGRAM_REQUEST_BOT_TOKEN in server environment variables.',
        });
        return;
      }

      const structuredTitle = typeof body.title === 'string' ? body.title.trim() : '';
      const dedupKey = `${targetChatIds.slice().sort().join(',')}|${(structuredTitle || caption.slice(0, 120)).toLowerCase()}|${caption.length}`;
      const nowMs = Date.now();
      for (const [k, ts] of releaseDedupMap.entries()) {
        if (nowMs - ts > 30_000) releaseDedupMap.delete(k);
      }
      const prevTs = releaseDedupMap.get(dedupKey);
      if (prevTs && nowMs - prevTs < 30_000) {
        res.json({ ok: true, deduplicated: true, skippedDuplicate: true });
        return;
      }
      releaseDedupMap.set(dedupKey, nowMs);

      let imageBin: Buffer | null = null;
      let imageMime = 'image/png';
      let imageExt = 'png';
      const dataUrlMatch = imageBase64.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
      if (dataUrlMatch) {
        imageMime = dataUrlMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataUrlMatch[1].toLowerCase();
        imageExt = imageMime === 'image/jpeg' ? 'jpg' : imageMime === 'image/webp' ? 'webp' : 'png';
        imageBin = Buffer.from(dataUrlMatch[2], 'base64');
      }

      let safeImageUrl = '';
      if (imageUrl && /^https:\/\//i.test(imageUrl)) {
        try {
          await assertSafePublicUrl(imageUrl);
          safeImageUrl = imageUrl;
        } catch {
          safeImageUrl = '';
        }
      }

      const isPermanentTelegramError = (desc?: string): boolean =>
        /chat not found|not enough rights|need administrator rights|bot was kicked|forbidden|unauthorized/i.test(
          desc || ''
        );

      const postSingleTarget = async (
        token: string,
        chatId: string
      ): Promise<{ ok: boolean; messageId?: number; error?: string }> => {
        if (imageBin && imageBin.length > 0) {
          try {
            const form = new FormData();
            form.append('chat_id', chatId);
            form.append(
              'photo',
              new Blob([Uint8Array.from(imageBin)], { type: imageMime }),
              `asiaflix-stream-poster.${imageExt}`
            );
            form.append('caption', caption.slice(0, 1024));
            form.append('parse_mode', 'HTML');
            if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));

            const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
              method: 'POST',
              body: form,
            });
            const data = (await tgResp.json()) as {
              ok?: boolean;
              result?: { message_id?: number };
              description?: string;
            };
            if (data.ok) {
              return { ok: true, messageId: data.result?.message_id };
            }
            if (isPermanentTelegramError(data.description)) {
              return { ok: false, error: data.description || 'Telegram permission/chat error.' };
            }
          } catch {
            // fall through to URL / text fallbacks
          }
        }

        if (safeImageUrl) {
          try {
            const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: chatId,
                photo: safeImageUrl,
                caption: caption.slice(0, 1024),
                parse_mode: 'HTML',
                ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
              }),
            });
            const data = (await tgResp.json()) as {
              ok?: boolean;
              result?: { message_id?: number };
              description?: string;
            };
            if (data.ok) {
              return { ok: true, messageId: data.result?.message_id };
            }
            if (isPermanentTelegramError(data.description)) {
              return { ok: false, error: data.description || 'Telegram permission/chat error.' };
            }
          } catch {
            // fall through to sendMessage fallback
          }
        }

        const msgResp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: caption.slice(0, 4096),
            parse_mode: 'HTML',
            disable_web_page_preview: false,
            ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
          }),
        });
        const msgData = (await msgResp.json()) as {
          ok?: boolean;
          result?: { message_id?: number };
          description?: string;
        };
        if (msgData.ok) {
          return { ok: true, messageId: msgData.result?.message_id };
        }
        return { ok: false, error: msgData.description || 'Telegram release post failed.' };
      };

      const results = await Promise.all(
        targetChatIds.map(async (chatId) => {
          let outcome: { ok: boolean; messageId?: number; error?: string } = {
            ok: false,
            error: 'All configured bot tokens failed for target.',
          };
          for (const token of candidateTokens) {
            const attempt = await postSingleTarget(token, chatId);
            outcome = attempt;
            if (attempt.ok) break;
          }
          return { chatId, ...outcome };
        })
      );

      const succeeded = results.filter((r) => r.ok);
      if (succeeded.length > 0) {
        res.json({
          ok: true,
          messageId: succeeded[0].messageId,
          messageIds: succeeded.map((s) => ({ chatId: s.chatId, messageId: s.messageId })),
          results,
        });
        return;
      }

      res.status(502).json({
        ok: false,
        error: results[0]?.error || 'Telegram release post failed across all targets.',
        results,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Telegram release proxy error.' });
    }
  });

  // Admin Dubbed Audio Upload to Telegram Bot (returns streamable /api/okru-proxy?tg_file_id=... URL)
  app.post(
    '/api/telegram/upload-audio',
    express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '45mb' }),
    async (req: Request, res: Response) => {
      try {
        const ct = (req.headers['content-type'] || '').toLowerCase();
        let audioBuffer: Buffer | null = null;
        let fileName = 'dubbed-audio.wav';
        let title = 'AsiaFlix Prime Dubbed Track';
        let performer = 'AsiaFlix Prime Studio';
        let epNum = 1;
        let requestedChatId: unknown = '';
        let requestedBotToken: unknown = '';

        if (Buffer.isBuffer(req.body) && req.body.length > 0) {
          audioBuffer = req.body;
          fileName = typeof req.query.fileName === 'string' && req.query.fileName.trim() ? req.query.fileName.trim() : fileName;
          title = typeof req.query.title === 'string' && req.query.title.trim() ? req.query.title.trim() : title;
          performer = typeof req.query.performer === 'string' && req.query.performer.trim() ? req.query.performer.trim() : performer;
          epNum = Math.max(1, parseInt(String(req.query.epNum || '1'), 10) || 1);
          requestedChatId = req.query.chatId || '';
        } else if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
          const body = req.body as Record<string, unknown>;
          const rawB64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
          if (rawB64) {
            const b64Part = rawB64.includes(',') ? rawB64.split(',')[1] || '' : rawB64;
            audioBuffer = Buffer.from(b64Part, 'base64');
          }
          if (typeof body.fileName === 'string' && body.fileName.trim()) fileName = body.fileName.trim();
          if (typeof body.title === 'string' && body.title.trim()) title = body.title.trim();
          if (typeof body.performer === 'string' && body.performer.trim()) performer = body.performer.trim();
          if (typeof body.epNum === 'number' || typeof body.epNum === 'string') {
            epNum = Math.max(1, parseInt(String(body.epNum), 10) || 1);
          }
          requestedChatId = body.chatId;
          requestedBotToken = body.botToken;
        }

        if (!audioBuffer || audioBuffer.length === 0) {
          res.status(400).json({ ok: false, error: ct.includes('multipart/form-data') ? 'Use JSON audioBase64 or binary audio/* body.' : 'Missing audio payload.' });
          return;
        }

        const tokens = collectTelegramTokens(requestedBotToken, false);
        if (tokens.length === 0) {
          res.status(500).json({
            ok: false,
            error: 'Telegram bot token not configured on server. Add TELEGRAM_BOT_TOKEN or TELEGRAM_REQUEST_BOT_TOKEN in environment variables.',
          });
          return;
        }

        const rawChat = typeof requestedChatId === 'string' && isValidChatIdFormat(requestedChatId.trim()) ? requestedChatId.trim() : '';
        const envArchive = (process.env.TELEGRAM_AUDIO_CHAT_ID || '').trim();
        const envStream = (process.env.TELEGRAM_STREAM_CHAT_ID || '')
          .split(',')
          .map((s) => s.trim())
          .find((s) => isValidChatIdFormat(s) && s.toLowerCase() !== '@aisaflixprime');
        const targetChatId = rawChat || (envArchive && isValidChatIdFormat(envArchive) ? envArchive : '') || envStream || '-1005611533450';

        const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_') || `episode-AD${epNum}.wav`;
        const mimeType = safeFileName.toLowerCase().endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav';
        const caption = `🎙️ ${title} — Ep ${epNum} Dubbed Track (${(audioBuffer.length / (1024 * 1024)).toFixed(2)} MB)`;
        let lastError = 'Telegram upload failed.';

        for (const token of tokens) {
          for (const method of ['sendAudio', 'sendDocument'] as const) {
            try {
              const tgForm = new FormData();
              tgForm.append('chat_id', targetChatId);
              tgForm.append(
                method === 'sendAudio' ? 'audio' : 'document',
                new Blob([Uint8Array.from(audioBuffer)], { type: mimeType }),
                safeFileName
              );
              if (method === 'sendAudio') {
                tgForm.append('title', title.slice(0, 120));
                tgForm.append('performer', performer.slice(0, 80));
              }
              tgForm.append('caption', caption.slice(0, 1024));
              tgForm.append('disable_notification', 'true');

              const tgResp = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
                method: 'POST',
                body: tgForm,
              });
              const data = (await tgResp.json().catch(() => ({}))) as {
                ok?: boolean;
                result?: {
                  audio?: { file_id?: string; file_size?: number };
                  document?: { file_id?: string; file_size?: number };
                  voice?: { file_id?: string; file_size?: number };
                };
                description?: string;
              };
              const mediaMeta = data.result?.audio || data.result?.document || data.result?.voice;
              if (data.ok && mediaMeta?.file_id) {
                const finalSize = Number(mediaMeta.file_size || audioBuffer.length);
                const streamUrl = `${SITE_BASE_URL}/api/okru-proxy?tg_file_id=${encodeURIComponent(mediaMeta.file_id)}`;
                res.json({
                  ok: true,
                  fileId: mediaMeta.file_id,
                  fileSize: finalSize,
                  sizeMb: Number((finalSize / (1024 * 1024)).toFixed(2)),
                  exceedsGetFile20Mb: finalSize > 20 * 1024 * 1024,
                  streamUrl,
                  chatId: targetChatId,
                });
                return;
              }
              if (data.description) lastError = data.description;
            } catch (err) {
              lastError = err instanceof Error ? err.message : 'Network error uploading audio.';
            }
          }
        }

        res.status(502).json({ ok: false, error: lastError });
      } catch (err) {
        res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Telegram audio upload error.' });
      }
    }
  );

  // 0. Server-side Subtitle / Caption Translation Proxy (/api/translate — supports GET & POST + optional Gemini dialect)
  const translateDialectWithGemini = async (
    text: string,
    dialectName: string
  ): Promise<string | null> => {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
    const safeDialect = dialectName.replace(/[\r\n\t\u0000-\u001F]/g, ' ').trim().slice(0, 60);
    if (!safeDialect) return null;
    const expectedParts = text.includes('@@AFP@@')
      ? text.split(/\s*@@\s*AFP\s*@@\s*/i).length
      : 1;
    const dialectModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
    const prompt =
      `Translate the following drama subtitle text into natural, authentic, conversational ${safeDialect} ` +
      `(using genuine ${safeDialect} vocabulary, grammar, and idiomatic expressions rather than generic standard language).\n` +
      `CRITICAL RULES:\n` +
      `1. Preserve every "@@AFP@@" separator verbatim in the exact same positions so the output has exactly ${expectedParts} segment(s).\n` +
      `2. Return ONLY the translated subtitle text with no notes, labels, quotes, or markdown.\n\n` +
      text.slice(0, 4500);

    for (const model of dialectModels) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'User-Agent': 'aistudio-build' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 4096 },
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) continue;
        const json = (await resp.json().catch(() => ({}))) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const out = (json?.candidates?.[0]?.content?.parts || [])
          .map((p) => (typeof p?.text === 'string' ? p.text : ''))
          .join('')
          .trim();
        if (!out) continue;
        if (expectedParts > 1) {
          const outParts = out.split(/\s*@@\s*AFP\s*@@\s*/i);
          if (outParts.length !== expectedParts) continue;
        }
        return out;
      } catch {
        clearTimeout(timer);
      }
    }
    return null;
  };

  const handleTranslate = async (
    text: string,
    targetLang: string,
    dialectName: string,
    res: Response
  ) => {
    try {
      if (!text || !targetLang) {
        res.status(400).json({ error: 'Missing text or targetLang' });
        return;
      }
      if (dialectName) {
        const geminiOut = await translateDialectWithGemini(text, dialectName);
        if (geminiOut) {
          res.json({ ok: true, translatedText: geminiOut, provider: 'gemini', dialect: dialectName });
          return;
        }
      }
      const endpoint = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
        targetLang
      )}&dt=t&q=${encodeURIComponent(text.slice(0, 4500))}`;
      const resp = await fetch(endpoint, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        },
      });
      if (!resp.ok) {
        res.status(502).json({ error: `Translate upstream ${resp.status}` });
        return;
      }
      const data = (await resp.json()) as unknown[];
      const sentences = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : [];
      const translatedText = sentences.map((s) => (typeof s?.[0] === 'string' ? s[0] : '')).join('');
      res.json({ ok: true, translatedText, provider: 'gtx' });
    } catch {
      res.status(500).json({ error: 'Translate proxy failed' });
    }
  };

  app.get('/api/translate', async (req: Request, res: Response) => {
    const text = typeof req.query.text === 'string' ? req.query.text : '';
    const targetLang = typeof req.query.targetLang === 'string' ? req.query.targetLang.trim() : '';
    const dialectName = typeof req.query.dialectName === 'string' ? req.query.dialectName.trim() : '';
    await handleTranslate(text, targetLang, dialectName, res);
  });

  app.post('/api/translate', async (req: Request, res: Response) => {
    const body = req.body || {};
    const text = typeof body.text === 'string' ? body.text : '';
    const targetLang = typeof body.targetLang === 'string' ? body.targetLang.trim() : '';
    const dialectName = typeof body.dialectName === 'string' ? body.dialectName.trim() : '';
    await handleTranslate(text, targetLang, dialectName, res);
  });

  // 0B. Telegram Group Message Controller Proxy (/api/telegram/manage — edit, pin, delete with multi-token failover)
  app.post('/api/telegram/manage', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        action?: 'edit' | 'editCaption' | 'pin' | 'delete';
        chatId?: string;
        chatIds?: string[];
        messageId?: number | string;
        text?: string;
        replyMarkup?: unknown;
        disableNotification?: boolean;
        botToken?: string;
      };

      const candidateTokens = collectTelegramTokens(body.botToken, false);

      const rawTargets: string[] = [];
      if (Array.isArray(body.chatIds)) {
        body.chatIds.forEach((c) => typeof c === 'string' && c.split(',').forEach((s) => rawTargets.push(s.trim())));
      }
      if (typeof body.chatId === 'string' && body.chatId.trim()) {
        body.chatId.split(',').forEach((s) => rawTargets.push(s.trim()));
      }
      if (rawTargets.length === 0) {
        rawTargets.push(process.env.TELEGRAM_MAIN_CHANNEL_ID?.trim() || '-1003730319875');
      }
      const targetChats = Array.from(new Set(rawTargets.filter((c) => isValidChatIdFormat(c))));
      if (targetChats.length === 0) {
        res.status(400).json({ ok: false, error: 'Valid Telegram chatId is required.' });
        return;
      }

      const messageId = Number(body.messageId);
      if (!Number.isFinite(messageId) || messageId <= 0) {
        res.status(400).json({ ok: false, error: 'Valid numeric messageId is required.' });
        return;
      }

      const action = body.action || 'edit';
      const cleanText = String(body.text || '').trim();
      if (candidateTokens.length === 0) {
        res.status(500).json({
          ok: false,
          error:
            'Telegram bot token not configured on server. Add TELEGRAM_BOT_TOKEN or TELEGRAM_REQUEST_BOT_TOKEN in server environment variables.',
        });
        return;
      }
      let lastError = 'Telegram manage action failed.';

      for (const chatId of targetChats) {
        for (const token of candidateTokens) {
          let tgMethod = 'editMessageText';
          const payload: Record<string, unknown> = {
            chat_id: chatId,
            message_id: messageId,
          };

          if (action === 'editCaption') {
            tgMethod = 'editMessageCaption';
            payload.caption = cleanText;
            payload.parse_mode = 'HTML';
            if (body.replyMarkup) payload.reply_markup = body.replyMarkup;
          } else if (action === 'pin') {
            tgMethod = 'pinChatMessage';
            payload.disable_notification = Boolean(body.disableNotification ?? true);
          } else if (action === 'delete') {
            tgMethod = 'deleteMessage';
          } else {
            tgMethod = 'editMessageText';
            payload.text = cleanText;
            payload.parse_mode = 'HTML';
            payload.disable_web_page_preview = false;
            if (body.replyMarkup) payload.reply_markup = body.replyMarkup;
          }

          try {
            const tgResp = await fetch(`https://api.telegram.org/bot${token}/${tgMethod}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
            const tgJson = (await tgResp.json()) as { ok?: boolean; description?: string };

            if (!tgJson.ok && action === 'edit' && /message has no text|there is no text/i.test(tgJson.description || '')) {
              const capResp = await fetch(`https://api.telegram.org/bot${token}/editMessageCaption`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  chat_id: chatId,
                  message_id: messageId,
                  caption: cleanText,
                  parse_mode: 'HTML',
                  ...(body.replyMarkup ? { reply_markup: body.replyMarkup } : {}),
                }),
              });
              const capJson = (await capResp.json()) as { ok?: boolean; description?: string };
              if (capJson.ok) {
                res.json({ ok: true, method: 'editMessageCaption', chatId });
                return;
              }
              lastError = capJson.description || lastError;
              continue;
            }

            if (tgJson.ok) {
              res.json({ ok: true, method: tgMethod, chatId });
              return;
            }
            lastError = tgJson.description || lastError;
          } catch {
            // try next token
          }
        }
      }

      res.status(502).json({ ok: false, error: lastError });
    } catch {
      res.status(500).json({ ok: false, error: 'Telegram manage proxy error.' });
    }
  });

  // 1. Keyless Neural TTS endpoint (Microsoft Edge Neural TTS + Google GTX fallback)
  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const rawText = typeof body.text === 'string' ? body.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'Missing text' });
        return;
      }
      const cleanText = rawText
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 500);

      const requestedVoice =
        typeof body.voice === 'string' && ALLOWED_VOICES.has(body.voice)
          ? body.voice
          : 'en-US-AvaMultilingualNeural';
      const requestedLang =
        typeof body.lang === 'string' && body.lang.trim()
          ? body.lang.trim()
          : requestedVoice.split('-').slice(0, 2).join('-');
      const rate = clampPercentDelta(body.rate, '+0%');
      const pitch = clampPitchHz(body.pitch, '+0Hz');

      const forceGtx =
        typeof body.provider === 'string' && body.provider.trim().toLowerCase() === 'gtx';

      let audioBuffer: Buffer | null = null;
      let ttsProvider: 'edge' | 'gtx' = 'edge';
      let usedVoice = requestedVoice;
      let edgeStatus = 0;
      if (!forceGtx && Date.now() >= edge403CooldownUntil) {
        try {
          audioBuffer = await synthesizeEdgeNeuralTts(cleanText, requestedVoice, rate, pitch);
          ttsProvider = 'edge';
          edgeStatus = 200;
        } catch (err) {
          const code = (err as { statusCode?: number })?.statusCode || 0;
          const msg = err instanceof Error ? err.message : '';
          edgeStatus = code || (/\b403\b/.test(msg) ? 403 : 502);
          if (edgeStatus === 403) {
            edge403CooldownUntil = Date.now() + 5 * 60 * 1000;
          } else if (requestedVoice.startsWith('as-IN-')) {
            const backupVoice = requestedVoice.includes('Priyom')
              ? 'bn-IN-BashkarNeural'
              : 'bn-IN-TanishaaNeural';
            try {
              audioBuffer = await synthesizeEdgeNeuralTts(cleanText, backupVoice, rate, pitch);
              usedVoice = backupVoice;
              ttsProvider = 'edge';
              edgeStatus = 200;
            } catch {
              audioBuffer = null;
            }
          } else {
            audioBuffer = null;
          }
        }
      } else if (!forceGtx) {
        edgeStatus = 403;
      }
      if (!audioBuffer || audioBuffer.length === 0) {
        try {
          audioBuffer = await synthesizeGoogleGtxTts(cleanText, requestedLang);
          ttsProvider = 'gtx';
        } catch {
          audioBuffer = null;
        }
      }

      if (!audioBuffer || audioBuffer.length === 0) {
        res.status(502).json({ error: 'TTS providers unavailable' });
        return;
      }

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('X-TTS-Provider', ttsProvider);
      res.setHeader('X-TTS-Voice', usedVoice);
      if (edgeStatus) res.setHeader('X-TTS-Edge-Status', String(edgeStatus));
      res.setHeader('Access-Control-Expose-Headers', 'X-TTS-Provider, X-TTS-Voice, X-TTS-Edge-Status');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(audioBuffer);
    } catch {
      res.status(500).json({ error: 'Internal TTS error' });
    }
  });

  // 1B. Direct GET & POST Neural TTS Endpoint (hi-IN-MadhurNeural / en-US-AvaMultilingualNeural + X-TTS-Provider header)
  const handleNeuralTts = async (params: Record<string, unknown>, res: Response) => {
    try {
      const rawText = typeof params.text === 'string' ? params.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'Missing text' });
        return;
      }
      const cleanText = rawText
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 600);
      const gender = typeof params.gender === 'string' && params.gender.toLowerCase() === 'male' ? 'male' : 'female';
      const lang = typeof params.lang === 'string' && params.lang.trim() ? params.lang.trim() : 'hi';
      const baseLang = lang.split('-')[0].toLowerCase();
      const requestedVoice = typeof params.voice === 'string' ? params.voice.trim() : '';
      const forceGtx =
        typeof params.provider === 'string' && params.provider.trim().toLowerCase() === 'gtx';

      let voice =
        requestedVoice && ALLOWED_VOICES.has(requestedVoice)
          ? requestedVoice
          : gender === 'male'
            ? 'hi-IN-MadhurNeural'
            : 'en-US-AvaMultilingualNeural';
      if (!requestedVoice || !ALLOWED_VOICES.has(requestedVoice)) {
        const fullLower = lang.toLowerCase();
        const hit = NEURAL_VOICE_BY_LANG[fullLower] || NEURAL_VOICE_BY_LANG[baseLang];
        if (hit) {
          voice = gender === 'male' ? hit.male : hit.female;
        }
      }

      const rate = clampPercentDelta(params.rate, '+0%');
      const pitch = clampPitchHz(params.pitch, gender === 'male' ? '-8Hz' : '+6Hz');

      let audioBuffer: Buffer | null = null;
      let ttsProvider: 'edge' | 'gtx' = 'edge';
      let usedVoice = voice;
      let edgeStatus = 0;
      if (!forceGtx && Date.now() >= edge403CooldownUntil) {
        try {
          audioBuffer = await synthesizeEdgeNeuralTts(cleanText, voice, rate, pitch);
          ttsProvider = 'edge';
          edgeStatus = 200;
        } catch (err) {
          const code = (err as { statusCode?: number })?.statusCode || 0;
          const msg = err instanceof Error ? err.message : '';
          edgeStatus = code || (/\b403\b/.test(msg) ? 403 : 502);
          if (edgeStatus === 403) {
            edge403CooldownUntil = Date.now() + 5 * 60 * 1000;
          } else if (voice.startsWith('as-IN-')) {
            const backupVoice = gender === 'male' ? 'bn-IN-BashkarNeural' : 'bn-IN-TanishaaNeural';
            try {
              audioBuffer = await synthesizeEdgeNeuralTts(cleanText, backupVoice, rate, pitch);
              usedVoice = backupVoice;
              ttsProvider = 'edge';
              edgeStatus = 200;
            } catch {
              audioBuffer = null;
            }
          } else {
            audioBuffer = null;
          }
        }
      } else if (!forceGtx) {
        edgeStatus = 403;
      }
      if (!audioBuffer || audioBuffer.length === 0) {
        try {
          audioBuffer = await synthesizeGoogleGtxTts(cleanText, lang);
          ttsProvider = 'gtx';
        } catch {
          audioBuffer = null;
        }
      }

      if (!audioBuffer || audioBuffer.length === 0) {
        res.status(502).json({ error: 'TTS providers unavailable' });
        return;
      }

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('X-TTS-Provider', ttsProvider);
      res.setHeader('X-TTS-Voice', usedVoice);
      if (edgeStatus) res.setHeader('X-TTS-Edge-Status', String(edgeStatus));
      res.setHeader('Access-Control-Expose-Headers', 'X-TTS-Provider, X-TTS-Voice, X-TTS-Edge-Status');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(audioBuffer);
    } catch {
      res.status(500).json({ error: 'Internal TTS error' });
    }
  };

  app.get('/api/neural-tts', async (req: Request, res: Response) => {
    await handleNeuralTts(req.query as Record<string, unknown>, res);
  });

  app.post('/api/neural-tts', async (req: Request, res: Response) => {
    await handleNeuralTts((req.body || {}) as Record<string, unknown>, res);
  });

  // (/api/image-proxy handled below in Section 2C-ter with 10 MB limit, Referer retry & magic-byte MIME detection)

  // 2B. OK.ru & VK Native Video Extractor (/api/okru-stream)
  const OKRU_DESKTOP_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  const ALLOWED_VIDEO_PROXY_HOSTS = [
    'ok.ru',
    'okcdn.ru',
    'mycdn.me',
    'mail.ru',
    'vk.com',
    'vkvideo.ru',
    'vkuser.net',
    'vkuservideo.net',
    'vk-cdn.net',
    'userapi.com',
    'vk.me',
    'archive.org',
    'catbox.moe',
    'huggingface.co',
    'hf.co',
    'cdn-lfs.huggingface.co',
    'cdn-lfs-us-1.huggingface.co',
    'raw.githubusercontent.com',
    'github.com',
    'objects.githubusercontent.com',
    'drive.google.com',
    'googleusercontent.com',
    'ibb.co',
    'i.ibb.co',
    'upload.wikimedia.org',
    'wsrv.nl',
    'images.unsplash.com',
    'image.tmdb.org',
    'imgur.com',
    'i.imgur.com',
    'postimg.cc',
    'i.postimg.cc',
  ];

  const isAllowedMediaProxyHost = (hostname: string): boolean => {
    const h = hostname.toLowerCase();
    return ALLOWED_VIDEO_PROXY_HOSTS.some((suffix) => h === suffix || h.endsWith(`.${suffix}`));
  };

  const decodeEntities = (str: string): string =>
    str
      .replace(/&quot;/g, '"')
      .replace(/&#34;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');

  const collectCookiePairsFromHeaders = (headers: Headers): string => {
    const anyH = headers as unknown as { getSetCookie?: () => string[] };
    const list: string[] =
      typeof anyH.getSetCookie === 'function'
        ? anyH.getSetCookie()
        : headers.get('set-cookie')
          ? [headers.get('set-cookie') as string]
          : [];
    const pairs: string[] = [];
    for (const raw of list) {
      const segments = raw.split(/,(?=\s*[A-Za-z0-9_.-]+=)/g);
      for (const seg of segments) {
        const nv = seg.split(';')[0]?.trim();
        if (nv && nv.includes('=')) pairs.push(nv);
      }
    }
    return pairs.join('; ');
  };

  const rawSigningSecret = (process.env.STREAM_SIGNING_SECRET || '').trim();
  if (!rawSigningSecret && process.env.NODE_ENV === 'production') {
    console.warn('[AsiaFlix Security] STREAM_SIGNING_SECRET is missing in production environment. Set STREAM_SIGNING_SECRET in server environment variables.');
  }
  const STREAM_SIGNING_SECRET = rawSigningSecret || 'afp-local-dev-only-key';
  const VIDEO_AUDIO_BYPASS_RE = /\.(mp4|m4v|m3u8|m3u|ts|m4s|mpd|webm|mkv|mov|mp3|m4a|aac|wav|ogg|oga|opus|flac)(?:$|[?#&])|\/audio\//i;
  const SUBTITLE_EXT_RE = /\.(srt|vtt|ass|ssa|sub|txt)(?:$|[?#&])/i;
  const STREAM_TOKEN_TTL_MS = 45 * 60 * 1000;
  const SCRAPER_UA_RE =
    /\b(idm|internet download manager|1dm|adm|yt-dlp|youtube-dl|ffmpeg|curl|wget|aria2|python|scrapy|postman|insomnia|axel|fdm|jdownloader|httrack|shortcuts|backgroundshortcutrunner|apple-shortcuts|scriptable)\b/i;

  const getAllowedRequestHosts = (req: Request): Set<string> => {
    const hosts = new Set<string>();
    const rawHost = String(req.headers.host || '').split(',')[0]?.trim().toLowerCase();
    const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0]?.trim().toLowerCase();
    if (rawHost) hosts.add(rawHost);
    if (fwdHost) hosts.add(fwdHost);
    return hosts;
  };

  const isSameOriginHostServer = (candidateHost: string, allowedHosts: Set<string>): boolean => {
    const h = candidateHost.toLowerCase();
    if (!h) return false;
    if (allowedHosts.has(h)) return true;
    const hostNoPort = h.split(':')[0];
    if (hostNoPort === 'localhost' || hostNoPort === '127.0.0.1') return true;
    for (const allowed of allowedHosts) {
      if (allowed.split(':')[0] === hostNoPort) return true;
    }
    return false;
  };

  const applySameOriginCorsServer = (req: Request, res: Response, isMedia = false): void => {
    res.setHeader('Vary', 'Origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (isMedia) {
      res.setHeader('Content-Disposition', 'inline');
    }
    const origin = String(req.headers.origin || '').trim();
    if (origin && origin !== 'null') {
      try {
        if (isSameOriginHostServer(new URL(origin).host, getAllowedRequestHosts(req))) {
          res.setHeader('Access-Control-Allow-Origin', origin);
        }
      } catch {
        // ignore malformed origin
      }
    }
  };

  const checkAntiTheftServer = (req: Request, kind: 'media' | 'api' = 'media'): string | null => {
    const secDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
    const secMode = String(req.headers['sec-fetch-mode'] || '').toLowerCase();
    if (secDest === 'document' || secMode === 'navigate') {
      return 'Direct navigation blocked';
    }
    const ua = String(req.headers['user-agent'] || '').trim();
    if (!ua || SCRAPER_UA_RE.test(ua)) {
      return 'Client blocked';
    }
    const accept = String(req.headers.accept || '').toLowerCase();
    if (
      accept.includes('text/html') &&
      !accept.includes('*/*') &&
      !accept.includes('application/json') &&
      !(kind === 'media' && (accept.includes('video/') || accept.includes('audio/'))) &&
      !(kind === 'api' && accept.includes('text/csv'))
    ) {
      return 'Direct browser request blocked';
    }
    const allowedHosts = getAllowedRequestHosts(req);
    const origin = String(req.headers.origin || '').trim();
    if (origin && origin !== 'null') {
      try {
        if (!isSameOriginHostServer(new URL(origin).host, allowedHosts)) {
          return 'Cross-origin request blocked';
        }
      } catch {
        return 'Invalid origin';
      }
    }
    const referer = String(req.headers.referer || '').trim();
    if (referer) {
      try {
        if (!isSameOriginHostServer(new URL(referer).host, allowedHosts)) {
          return 'External referer blocked';
        }
      } catch {
        return 'Invalid referer';
      }
    }
    return null;
  };

  const signStreamTokenServer = (payload: { u: string; ck?: string; r?: string; exp?: number }): string => {
    const keyBytes = crypto.createHash('sha256').update(STREAM_SIGNING_SECRET, 'utf8').digest();
    const rawPayload = Buffer.from(
      JSON.stringify({
        u: payload.u,
        ck: payload.ck || '',
        r: payload.r || '',
        exp: payload.exp || Date.now() + STREAM_TOKEN_TTL_MS,
      }),
      'utf8'
    );
    const xored = Buffer.alloc(rawPayload.length);
    for (let i = 0; i < rawPayload.length; i++) {
      xored[i] = rawPayload[i] ^ keyBytes[i % keyBytes.length];
    }
    const encPayload = xored.toString('base64url');
    const sig = crypto
      .createHmac('sha256', STREAM_SIGNING_SECRET)
      .update(encPayload, 'utf8')
      .digest('base64url');
    return `${encPayload}.${sig}`;
  };

  const verifyStreamTokenServer = (token: string): { u: string; ck: string; r: string; exp: number } | null => {
    if (!token || token.length > 4096) return null;
    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) return null;
    const encPayload = token.slice(0, dotIdx);
    const providedSig = token.slice(dotIdx + 1);
    if (!encPayload || !providedSig) return null;
    try {
      const expectedSig = crypto
        .createHmac('sha256', STREAM_SIGNING_SECRET)
        .update(encPayload, 'utf8')
        .digest('base64url');
      const a = Buffer.from(providedSig, 'utf8');
      const b = Buffer.from(expectedSig, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
      const xored = Buffer.from(encPayload, 'base64url');
      const keyBytes = crypto.createHash('sha256').update(STREAM_SIGNING_SECRET, 'utf8').digest();
      const plain = Buffer.alloc(xored.length);
      for (let i = 0; i < xored.length; i++) {
        plain[i] = xored[i] ^ keyBytes[i % keyBytes.length];
      }
      const parsed = JSON.parse(plain.toString('utf8')) as {
        u?: unknown;
        ck?: unknown;
        r?: unknown;
        exp?: unknown;
      };
      const u = typeof parsed.u === 'string' ? parsed.u.trim() : '';
      const ck = typeof parsed.ck === 'string' ? parsed.ck.trim() : '';
      const r = typeof parsed.r === 'string' ? parsed.r.trim() : '';
      const exp = typeof parsed.exp === 'number' ? parsed.exp : 0;
      if (!u || !Number.isFinite(exp) || Date.now() > exp) return null;
      return { u, ck, r, exp };
    } catch {
      return null;
    }
  };

  app.get('/download-apk', (_req: Request, res: Response) => {
    const raw = (process.env.ASIAFLIX_APK_DOWNLOAD_URL || '').trim();
    let target = 'https://github.com/apr79813-gif/asiaflix-bot/releases/latest/download/AsiaFlixPrime.apk';
    if (raw) {
      try {
        const parsed = new URL(raw);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          target = parsed.toString();
        }
      } catch {}
    }
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.redirect(302, target);
  });

  // Server-side Google Sheet CSV proxy (keeps raw sheet URL out of browser network requests)
  app.options('/api/catalog-sheet', (req: Request, res: Response) => {
    applySameOriginCorsServer(req, res, false);
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
  });

  app.get('/api/catalog-sheet', async (req: Request, res: Response) => {
    applySameOriginCorsServer(req, res, false);
    const blocked = checkAntiTheftServer(req, 'api');
    if (blocked) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).send(blocked);
      return;
    }
    const parseCoAdminSheetSource = (rawUrl: string): { kind: 'sheet'; sheetId: string; gid: string } | { kind: 'script'; url: string } | null => {
      const trimmed = rawUrl.trim();
      if (!trimmed) return null;
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
        const h = parsed.hostname.toLowerCase();
        if (h === 'docs.google.com') {
          const idM = trimmed.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,80})/);
          const gidM = trimmed.match(/[?&#]gid=(\d{1,12})/);
          if (idM?.[1]) return { kind: 'sheet', sheetId: idM[1], gid: gidM?.[1] || '0' };
          return null;
        }
        if (h === 'script.google.com' && /^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/i.test(parsed.pathname)) {
          return { kind: 'script', url: parsed.toString() };
        }
        return null;
      } catch {
        return null;
      }
    };

    const slot = typeof req.query.slot === 'string' ? req.query.slot.trim().toLowerCase() : '';
    if (slot === 'coadmin') {
      const rawCoAdminEnv = (process.env.ASIAFLIX_COADMIN_SHEET_URLS || '').trim();
      const entries = rawCoAdminEnv
        .split(',')
        .map((s) => parseCoAdminSheetSource(s))
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 12);
      const idRaw = typeof req.query.id === 'string' ? req.query.id.trim() : '';
      const reqIdx = /^\d+$/.test(idRaw) ? parseInt(idRaw, 10) : -1;
      const targets = reqIdx >= 0 && reqIdx < entries.length ? [entries[reqIdx]] : entries;
      const results: Array<{ slot: number; kind: 'csv' | 'json'; data: string | unknown }> = [];
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        const slotIndex = reqIdx >= 0 ? reqIdx : i;
        if (target.kind === 'sheet') {
          const tNow = Date.now();
          const sheetUrls = [
            `https://docs.google.com/spreadsheets/d/${target.sheetId}/gviz/tq?tqx=out:csv&gid=${target.gid}&t=${tNow}`,
            `https://docs.google.com/spreadsheets/d/${target.sheetId}/export?format=csv&gid=${target.gid}&t=${tNow}`,
          ];
          for (const u of sheetUrls) {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 9000);
            try {
              const upstream = await fetch(u, {
                headers: { 'User-Agent': OKRU_DESKTOP_UA, Accept: 'text/csv,text/plain,*/*' },
                redirect: 'follow',
                signal: ctrl.signal,
              });
              if (!upstream.ok) continue;
              const body = await upstream.text();
              if (!body || body.length < 50) continue;
              const trimmed = body.trim();
              if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) continue;
              results.push({ slot: slotIndex, kind: 'csv', data: body.replace(/^\uFEFF/, '') });
              break;
            } catch {
              // try next endpoint
            } finally {
              clearTimeout(timer);
            }
          }
        } else {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 9000);
          try {
            const upstream = await fetch(target.url, {
              headers: { 'User-Agent': OKRU_DESKTOP_UA, Accept: 'application/json,text/csv,text/plain,*/*' },
              redirect: 'follow',
              signal: ctrl.signal,
            });
            if (!upstream.ok) continue;
            const text = await upstream.text();
            if (!text || text.length < 2) continue;
            const trimmed = text.trim();
            if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) continue;
            if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
              try {
                results.push({ slot: slotIndex, kind: 'json', data: JSON.parse(trimmed) });
                continue;
              } catch {
                // fall back to csv
              }
            }
            if (trimmed.length >= 20) {
              results.push({ slot: slotIndex, kind: 'csv', data: trimmed.replace(/^\uFEFF/, '') });
            }
          } catch {
            // skip unavailable script endpoint
          } finally {
            clearTimeout(timer);
          }
        }
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, private');
      res.status(200).json({ ok: true, sheets: results });
      return;
    }

    const envRaw = (process.env.ASIAFLIX_SHEET_URL || DEFAULT_SHEET_CSV_URL).trim();
    const envIdMatch = envRaw.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,80})/);
    const envGidMatch = envRaw.match(/[?&#]gid=(\d{1,12})/);

    // Permanently locked strictly to server environment ASIAFLIX_SHEET_URL (zero client query overrides)
    const sheetId = envIdMatch?.[1] || '1uz-4QI_K5VGhWeqgx32jZnZffaB0oTGCpbS9hmxEN8U';
    const gid = envGidMatch?.[1] || '0';
    const ts = Date.now();
    const candidates = [
      `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${gid}&t=${ts}`,
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}&t=${ts}`,
    ];
    for (const candidate of candidates) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      try {
        const upstream = await fetch(candidate, {
          headers: {
            'User-Agent': OKRU_DESKTOP_UA,
            Accept: 'text/csv,text/plain,*/*',
          },
          redirect: 'follow',
          signal: ctrl.signal,
        });
        if (!upstream.ok) continue;
        const body = await upstream.text();
        if (!body || body.length < 50) continue;
        const trimmed = body.trim();
        if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) continue;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, private');
        res.setHeader('Content-Disposition', 'inline');
        res.status(200).send(body.replace(/^\uFEFF/, ''));
        return;
      } catch {
        // try next endpoint
      } finally {
        clearTimeout(timer);
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).send('Catalog temporarily unavailable');
  });

  const buildVideoProxyUrl = (targetUrl: string, ckToken: string, ref?: string): string => {
    const token = signStreamTokenServer({
      u: targetUrl,
      ck: ckToken || '',
      r: ref || '',
      exp: Date.now() + STREAM_TOKEN_TTL_MS,
    });
    return `/api/okru-proxy?st=${encodeURIComponent(token)}`;
  };

  const okruExtractionCache = new Map<string, { expiresAt: number; payload: Record<string, unknown> }>();

  const mapOkStreamQuality = (name: string): { quality: string; label: string; height: number; mbPerMin: number } => {
    const n = (name || '').toLowerCase();
    if (n === 'ultra') return { quality: 'ultra', label: '2160p 4K (Ultra)', height: 2160, mbPerMin: 35 };
    if (n === 'quad') return { quality: 'quad', label: '1440p QHD', height: 1440, mbPerMin: 22 };
    if (n === 'full' || n === '1080') return { quality: 'full', label: '1080p FHD', height: 1080, mbPerMin: 15 };
    if (n === 'hd' || n === '720') return { quality: 'hd', label: '720p HD', height: 720, mbPerMin: 8 };
    if (n === 'sd' || n === '480') return { quality: 'sd', label: '480p Saver', height: 480, mbPerMin: 3.5 };
    if (n === 'low' || n === '360') return { quality: 'low', label: '360p Saver', height: 360, mbPerMin: 2.2 };
    if (n === 'lowest' || n === 'mobile' || n === '240' || n === '144') {
      return { quality: 'lowest', label: '240p Mobile', height: 240, mbPerMin: 1.4 };
    }
    return { quality: n || 'sd', label: n.toUpperCase() || 'HD', height: 480, mbPerMin: 3.5 };
  };

  const OKRU_MOBILE_UA =
    'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

  const fetchWithExtractTimeout = async (url: string, init: RequestInit = {}, timeoutMs = 10000): Promise<globalThis.Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  const parseJsonMetaCandidateServer = (raw: string): Record<string, unknown> | null => {
    if (!raw || !raw.trim()) return null;
    try {
      const parsed = JSON.parse(decodeEntities(raw.trim())) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') return null;
      const flashvars = (parsed.flashvars as Record<string, unknown> | undefined) || undefined;
      if (flashvars) {
        if (typeof flashvars.metadata === 'string' && flashvars.metadata.trim()) {
          return JSON.parse(flashvars.metadata) as Record<string, unknown>;
        }
        if (flashvars.metadata && typeof flashvars.metadata === 'object') {
          return flashvars.metadata as Record<string, unknown>;
        }
      }
      if (typeof parsed.metadata === 'string' && parsed.metadata.trim()) {
        return JSON.parse(parsed.metadata) as Record<string, unknown>;
      }
      if (parsed.metadata && typeof parsed.metadata === 'object') {
        return parsed.metadata as Record<string, unknown>;
      }
      if (
        Array.isArray(parsed.videos) ||
        typeof parsed.hlsManifestUrl === 'string' ||
        typeof parsed.ondemandHls === 'string' ||
        typeof parsed.hlsMasterPlaylistUrl === 'string'
      ) {
        return parsed;
      }
    } catch {
      return null;
    }
    return null;
  };

  const unescapeOkHtmlServer = (str: string): string =>
    decodeEntities(str)
      .replace(/\\"/g, '"')
      .replace(/\\\//g, '/')
      .replace(/\\u0026/gi, '&')
      .replace(/\\u003d/gi, '=')
      .replace(/\\u002f/gi, '/');

  const parseOkMetaFromAnyHtmlServer = (html: string): Record<string, unknown> | null => {
    if (!html) return null;

    const attrPatterns = [
      /data-options="([^"]+)"/gi,
      /data-options='([^']+)'/gi,
      /data-video="([^"]+)"/gi,
      /data-video='([^']+)'/gi,
      /data-module=["']OKVideo["'][^>]*\sdata-params="([^"]+)"/gi,
      /data-module=["']OKVideo["'][^>]*\sdata-params='([^']+)'/gi,
    ];
    for (const pat of attrPatterns) {
      for (const m of html.matchAll(pat)) {
        if (m[1]) {
          const meta = parseJsonMetaCandidateServer(m[1]);
          if (meta) return meta;
        }
      }
    }

    const decoded = unescapeOkHtmlServer(html);
    const hlsMatch =
      decoded.match(/"hlsManifestUrl"\s*:\s*"(https?:[^"]+)"/i) ||
      decoded.match(/"ondemandHls"\s*:\s*"(https?:[^"]+)"/i) ||
      decoded.match(/"hlsMasterPlaylistUrl"\s*:\s*"(https?:[^"]+)"/i);
    const hlsUrl = hlsMatch?.[1]?.trim() || '';

    let videos: Array<Record<string, unknown>> = [];
    const videosMatch = decoded.match(/"videos"\s*:\s*(\[[\s\S]*?\])/i);
    if (videosMatch?.[1]) {
      try {
        const parsedVideos = JSON.parse(videosMatch[1]);
        if (Array.isArray(parsedVideos)) {
          videos = parsedVideos.filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'));
        }
      } catch {
        // Ignore partial match and check mobile attributes below
      }
    }

    if (videos.length === 0) {
      const mp4Matches = [...decoded.matchAll(/data-mp4src=["'](https?:[^"']+)["']/gi)];
      for (const m of mp4Matches) {
        const u = (m[1] || '').trim();
        if (u && /^https?:\/\//i.test(u)) {
          const qHint =
            /type=5|1080/i.test(u) ? 'full' : /type=3|720/i.test(u) ? 'hd' : /type=1|360/i.test(u) ? 'low' : 'sd';
          videos.push({ name: qHint, url: u });
        }
      }
    }

    if (hlsUrl || videos.length > 0) {
      return {
        ...(hlsUrl ? { hlsManifestUrl: hlsUrl } : {}),
        videos,
      };
    }

    return null;
  };

  const parseOkMetaUrlFromHtmlServer = (html: string): string => {
    const attrPatterns = [/data-options="([^"]+)"/i, /data-options='([^']+)'/i, /data-video="([^"]+)"/i, /data-video='([^']+)'/i];
    for (const pat of attrPatterns) {
      const optMatch = html.match(pat);
      if (!optMatch?.[1]) continue;
      try {
        const optionsObj = JSON.parse(decodeEntities(optMatch[1])) as Record<string, unknown>;
        const flashvars = (optionsObj.flashvars as Record<string, unknown> | undefined) || {};
        const candidate =
          (typeof flashvars.metadataUrl === 'string' && flashvars.metadataUrl) ||
          (typeof optionsObj.metadataUrl === 'string' && optionsObj.metadataUrl) ||
          '';
        if (candidate.startsWith('http')) return candidate;
      } catch {
        // Try next pattern
      }
    }
    return '';
  };

  const parseOkPlaybackRedirectFromHtmlServer = (html: string): string => {
    const decoded = decodeEntities(html);
    const m =
      decoded.match(/href=["']([^"']*moviePlaybackRedirect[^"']*)["']/i) ||
      unescapeOkHtmlServer(html).match(/["'](https?:\/\/[^"']*moviePlaybackRedirect[^"']*)["']/i);
    if (!m?.[1]) return '';
    const raw = m[1].trim();
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    if (raw.startsWith('//')) return `https:${raw}`;
    if (raw.startsWith('/')) return `https://m.ok.ru${raw}`;
    return '';
  };

  const resolveOkPlaybackRedirectServer = async (
    redirectUrl: string,
    cookieStr: string,
    referer: string
  ): Promise<{ finalUrl: string; extraCookies: string }> => {
    try {
      const manualResp = await fetchWithExtractTimeout(redirectUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': OKRU_MOBILE_UA,
          Accept: '*/*',
          Referer: referer,
          ...(cookieStr ? { Cookie: cookieStr } : {}),
        },
      });
      const extraCookies = collectCookiePairsFromHeaders(manualResp.headers);
      const loc = manualResp.headers.get('location') || '';
      try {
        await manualResp.body?.cancel();
      } catch {}
      if (loc) {
        const resolvedLoc = loc.startsWith('//')
          ? `https:${loc}`
          : loc.startsWith('/')
            ? `https://m.ok.ru${loc}`
            : loc;
        if (/^https?:\/\//i.test(resolvedLoc) && !/moviePlaybackRedirect/i.test(resolvedLoc)) {
          return { finalUrl: resolvedLoc, extraCookies };
        }
      }

      const followResp = await fetchWithExtractTimeout(redirectUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': OKRU_MOBILE_UA,
          Range: 'bytes=0-1',
          Accept: '*/*',
          Referer: referer,
          ...(cookieStr ? { Cookie: cookieStr } : {}),
        },
      });
      const followCookies = collectCookiePairsFromHeaders(followResp.headers);
      const finalUrl = followResp.url || '';
      try {
        await followResp.body?.cancel();
      } catch {}
      if (finalUrl && /^https?:\/\//i.test(finalUrl) && !/moviePlaybackRedirect/i.test(finalUrl)) {
        return { finalUrl, extraCookies: [extraCookies, followCookies].filter(Boolean).join('; ') };
      }
    } catch {
      // Ignore redirect resolution failure
    }
    return { finalUrl: '', extraCookies: '' };
  };

  const buildOkPayloadServer = (okId: string, metadata: Record<string, unknown>, ckToken: string): Record<string, unknown> | null => {
    const hlsManifestUrl =
      (typeof metadata.hlsManifestUrl === 'string' && metadata.hlsManifestUrl) ||
      (typeof metadata.ondemandHls === 'string' && metadata.ondemandHls) ||
      (typeof metadata.hlsMasterPlaylistUrl === 'string' && metadata.hlsMasterPlaylistUrl) ||
      '';

    const rawVideos = Array.isArray(metadata.videos) ? metadata.videos : [];
    const streams: Array<{ quality: string; label: string; height: number; mbPerMin: number; url: string; proxiedUrl: string }> = [];
    const seenQ = new Set<string>();
    for (const item of rawVideos) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const u = typeof rec.url === 'string' ? rec.url.trim() : '';
      const nm = typeof rec.name === 'string' ? rec.name.trim() : '';
      if (!u || !/^https?:\/\//i.test(u)) continue;
      const mapped = mapOkStreamQuality(nm);
      if (seenQ.has(mapped.quality)) continue;
      seenQ.add(mapped.quality);
      const signedProxy = buildVideoProxyUrl(u, ckToken, 'https://ok.ru/');
      streams.push({
        quality: mapped.quality,
        label: mapped.label,
        height: mapped.height,
        mbPerMin: mapped.mbPerMin,
        url: signedProxy,
        proxiedUrl: signedProxy,
      });
    }
    streams.sort((a, b) => b.height - a.height);

    if (streams.length === 0 && !hlsManifestUrl) {
      return null;
    }

    const signedHls = hlsManifestUrl ? buildVideoProxyUrl(hlsManifestUrl, ckToken, 'https://ok.ru/') : undefined;
    const movieObj = (metadata.movie as Record<string, unknown> | undefined) || {};
    return {
      ok: true,
      provider: 'okru',
      id: okId,
      title: typeof movieObj.title === 'string' ? movieObj.title : '',
      hlsUrl: signedHls,
      proxiedHlsUrl: signedHls,
      streams,
    };
  };

  app.options('/api/okru-stream', (req: Request, res: Response) => {
    applySameOriginCorsServer(req, res, false);
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
  });

  app.get('/api/okru-stream', async (req: Request, res: Response) => {
    applySameOriginCorsServer(req, res, false);
    const blocked = checkAntiTheftServer(req, 'api');
    if (blocked) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).json({ ok: false, error: blocked });
      return;
    }
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      const rawId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
      const signOnly = req.query.sign === '1';

      if (signOnly && rawUrl) {
        const parsed = await assertSafePublicUrl(rawUrl);
        if (!isAllowedMediaProxyHost(parsed.hostname)) {
          res.status(403).json({ ok: false, error: 'Forbidden media host' });
          return;
        }
        const refHint = parsed.hostname.includes('ok.') || parsed.hostname.includes('okcdn')
          ? 'https://ok.ru/'
          : parsed.hostname.includes('vk')
            ? 'https://vk.com/'
            : '';
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.json({ ok: true, proxiedUrl: buildVideoProxyUrl(parsed.toString(), '', refHint) });
        return;
      }

      const cacheKey = rawId || rawUrl;
      if (cacheKey) {
        const hit = okruExtractionCache.get(cacheKey);
        if (hit && hit.expiresAt > Date.now()) {
          res.setHeader('Cache-Control', 'private, max-age=300');
          res.json(hit.payload);
          return;
        }
      }

      let okId = rawId && /^\d+$/.test(rawId) ? rawId : '';
      if (!okId && rawUrl) {
        const okMatch = rawUrl.match(/(?:ok\.ru|odnoklassniki\.ru)\/(?:video|videoembed|live)\/(\d+)/i);
        if (okMatch) okId = okMatch[1];
      }

      if (okId) {
        const watchUrl = `https://ok.ru/video/${okId}`;
        const embedUrl = `https://ok.ru/videoembed/${okId}`;
        const mobWatchUrl = `https://m.ok.ru/video/${okId}`;
        let cookieStr = '';
        let ckToken = '';
        let payload: Record<string, unknown> | null = null;

        const mergeCookies = (incoming: string) => {
          const merged = [cookieStr, incoming].filter(Boolean).join('; ');
          if (merged) {
            cookieStr = merged;
            ckToken = Buffer.from(cookieStr, 'utf8').toString('base64url');
          }
        };

        // Tier 1: Desktop Watch Page (works even when embedding is disabled)
        try {
          const upstream = await fetchWithExtractTimeout(watchUrl, {
            headers: {
              'User-Agent': OKRU_DESKTOP_UA,
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              'Accept-Language': 'en-US,en;q=0.9',
              Referer: 'https://ok.ru/',
            },
          });
          if (upstream.ok) {
            mergeCookies(collectCookiePairsFromHeaders(upstream.headers));
            const html = await upstream.text();
            let metadata = parseOkMetaFromAnyHtmlServer(html);
            if (metadata) {
              payload = buildOkPayloadServer(okId, metadata, ckToken);
            }
            if (!payload) {
              const metaUrl = parseOkMetaUrlFromHtmlServer(html);
              if (metaUrl) {
                const metaResp = await fetchWithExtractTimeout(metaUrl, {
                  method: 'POST',
                  headers: {
                    'User-Agent': OKRU_DESKTOP_UA,
                    Referer: watchUrl,
                    ...(cookieStr ? { Cookie: cookieStr } : {}),
                  },
                });
                if (metaResp.ok) {
                  mergeCookies(collectCookiePairsFromHeaders(metaResp.headers));
                  metadata = (await metaResp.json()) as Record<string, unknown>;
                  payload = buildOkPayloadServer(okId, metadata, ckToken);
                }
              }
            }
          }
        } catch {
          // Fall through to Tier 2
        }

        // Tier 2: Desktop Embed Page
        if (!payload) {
          try {
            const upstream = await fetchWithExtractTimeout(embedUrl, {
              headers: {
                'User-Agent': OKRU_DESKTOP_UA,
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
                Referer: 'https://ok.ru/',
                ...(cookieStr ? { Cookie: cookieStr } : {}),
              },
            });
            if (upstream.ok) {
              mergeCookies(collectCookiePairsFromHeaders(upstream.headers));
              const html = await upstream.text();
              let metadata = parseOkMetaFromAnyHtmlServer(html);
              if (metadata) {
                payload = buildOkPayloadServer(okId, metadata, ckToken);
              }
              if (!payload) {
                const metaUrl = parseOkMetaUrlFromHtmlServer(html);
                if (metaUrl) {
                  const metaResp = await fetchWithExtractTimeout(metaUrl, {
                    method: 'POST',
                    headers: {
                      'User-Agent': OKRU_DESKTOP_UA,
                      Referer: embedUrl,
                      ...(cookieStr ? { Cookie: cookieStr } : {}),
                    },
                  });
                  if (metaResp.ok) {
                    mergeCookies(collectCookiePairsFromHeaders(metaResp.headers));
                    metadata = (await metaResp.json()) as Record<string, unknown>;
                    payload = buildOkPayloadServer(okId, metadata, ckToken);
                  }
                }
              }
            }
          } catch {
            // Fall through to Tier 3
          }
        }

        // Tier 3: Watch-Page Metadata API with proper form body & watch Referer
        if (!payload) {
          try {
            const apiResp = await fetchWithExtractTimeout(`https://ok.ru/dk?cmd=videoPlayerMetadata&mid=${okId}`, {
              method: 'POST',
              headers: {
                'User-Agent': OKRU_DESKTOP_UA,
                Referer: watchUrl,
                Origin: 'https://ok.ru',
                'Content-Type': 'application/x-www-form-urlencoded',
                'X-Requested-With': 'XMLHttpRequest',
                Accept: 'application/json, text/plain, */*',
                ...(cookieStr ? { Cookie: cookieStr } : {}),
              },
              body: `st.cmd=videoPlayerMetadata&mid=${okId}`,
            });
            if (apiResp.ok) {
              mergeCookies(collectCookiePairsFromHeaders(apiResp.headers));
              const apiMeta = (await apiResp.json()) as Record<string, unknown>;
              payload = buildOkPayloadServer(okId, apiMeta, ckToken);
            }
          } catch {
            // Fall through to Tier 4
          }
        }

        // Tier 4: Mobile Watch Page + moviePlaybackRedirect resolution
        if (!payload) {
          try {
            const mobResp = await fetchWithExtractTimeout(mobWatchUrl, {
              headers: {
                'User-Agent': OKRU_MOBILE_UA,
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
                Referer: 'https://m.ok.ru/',
              },
            });
            if (mobResp.ok) {
              mergeCookies(collectCookiePairsFromHeaders(mobResp.headers));
              const mobHtml = await mobResp.text();
              const mobMeta = parseOkMetaFromAnyHtmlServer(mobHtml);
              if (mobMeta) {
                payload = buildOkPayloadServer(okId, mobMeta, ckToken);
              }
              if (!payload) {
                const mobMetaUrl = parseOkMetaUrlFromHtmlServer(mobHtml);
                if (mobMetaUrl) {
                  const mobMetaResp = await fetchWithExtractTimeout(mobMetaUrl, {
                    method: 'POST',
                    headers: {
                      'User-Agent': OKRU_MOBILE_UA,
                      Referer: mobWatchUrl,
                      ...(cookieStr ? { Cookie: cookieStr } : {}),
                    },
                  });
                  if (mobMetaResp.ok) {
                    mergeCookies(collectCookiePairsFromHeaders(mobMetaResp.headers));
                    const parsedMobMeta = (await mobMetaResp.json()) as Record<string, unknown>;
                    payload = buildOkPayloadServer(okId, parsedMobMeta, ckToken);
                  }
                }
              }
              if (!payload) {
                const redirectCandidate = parseOkPlaybackRedirectFromHtmlServer(mobHtml);
                if (redirectCandidate) {
                  const { finalUrl, extraCookies } = await resolveOkPlaybackRedirectServer(
                    redirectCandidate,
                    cookieStr,
                    mobWatchUrl
                  );
                  if (finalUrl) {
                    mergeCookies(extraCookies);
                    const qHint = /type=5|1080/i.test(finalUrl) ? 'full' : /type=3|720/i.test(finalUrl) ? 'hd' : 'sd';
                    const mapped = mapOkStreamQuality(qHint);
                    const signedProxy = buildVideoProxyUrl(finalUrl, ckToken, 'https://m.ok.ru/');
                    payload = {
                      ok: true,
                      provider: 'okru',
                      id: okId,
                      title: '',
                      streams: [
                        {
                          quality: mapped.quality,
                          label: mapped.label,
                          height: mapped.height,
                          mbPerMin: mapped.mbPerMin,
                          url: signedProxy,
                          proxiedUrl: signedProxy,
                        },
                      ],
                    };
                  }
                }
              }
            }
          } catch {
            // Fall through to Tier 5
          }
        }

        // Tier 5: Mobile Metadata API
        if (!payload) {
          try {
            const mobApiResp = await fetchWithExtractTimeout(`https://m.ok.ru/dk?cmd=videoPlayerMetadata&mid=${okId}`, {
              method: 'POST',
              headers: {
                'User-Agent': OKRU_MOBILE_UA,
                Referer: mobWatchUrl,
                Origin: 'https://m.ok.ru',
                'Content-Type': 'application/x-www-form-urlencoded',
                'X-Requested-With': 'XMLHttpRequest',
                Accept: 'application/json, text/plain, */*',
                ...(cookieStr ? { Cookie: cookieStr } : {}),
              },
              body: `st.cmd=videoPlayerMetadata&mid=${okId}`,
            });
            if (mobApiResp.ok) {
              mergeCookies(collectCookiePairsFromHeaders(mobApiResp.headers));
              const mobApiMeta = (await mobApiResp.json()) as Record<string, unknown>;
              payload = buildOkPayloadServer(okId, mobApiMeta, ckToken);
            }
          } catch {
            // All 5 tiers exhausted
          }
        }

        if (!payload) {
          res.status(502).json({ ok: false, error: 'Stream node temporarily busy. Please retry.' });
          return;
        }

        if (cacheKey) {
          okruExtractionCache.set(cacheKey, { expiresAt: Date.now() + 300_000, payload });
        }
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.json(payload);
        return;
      }

      const vkMatch = rawUrl.match(/(?:vk\.com|vkvideo\.ru)\/video(-?\d+)_(\d+)/i);
      if (vkMatch) {
        const embedUrl = `https://vk.com/video_ext.php?oid=${vkMatch[1]}&id=${vkMatch[2]}&hd=2`;
        let upstream: globalThis.Response;
        try {
          upstream = await fetchWithExtractTimeout(embedUrl, {
            headers: {
              'User-Agent': OKRU_DESKTOP_UA,
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              'Accept-Language': 'en-US,en;q=0.9',
              Referer: 'https://vk.com/',
            },
          });
        } catch {
          res.status(502).json({ ok: false, error: 'Stream node temporarily busy. Please retry.' });
          return;
        }
        if (!upstream.ok) {
          res.status(502).json({ ok: false, error: 'Stream node temporarily busy. Please retry.' });
          return;
        }
        const cookieStr = collectCookiePairsFromHeaders(upstream.headers);
        const ckToken = cookieStr ? Buffer.from(cookieStr, 'utf8').toString('base64url') : '';
        const html = await upstream.text();

        const qpList = [
          { key: 'url2160', quality: 'full', label: '2160p 4K', height: 2160 },
          { key: 'url1440', quality: 'full', label: '1440p QHD', height: 1440 },
          { key: 'url1080', quality: 'full', label: '1080p FHD', height: 1080 },
          { key: 'url720', quality: 'hd', label: '720p HD', height: 720 },
          { key: 'url480', quality: 'sd', label: '480p Saver', height: 480 },
          { key: 'url360', quality: 'low', label: '360p', height: 360 },
          { key: 'url240', quality: 'lowest', label: '240p', height: 240 },
        ];
        const streams: Array<{ quality: string; label: string; height: number; url: string; proxiedUrl: string }> = [];
        const seenQ = new Set<string>();
        for (const qp of qpList) {
          const m = html.match(new RegExp(`"${qp.key}"\\s*:\\s*"([^"]+)"`, 'i'));
          if (m?.[1]) {
            const cleanUrl = m[1].replace(/\\\//g, '/').replace(/\\u0026/g, '&');
            if (/^https?:\/\//i.test(cleanUrl) && !seenQ.has(qp.quality)) {
              seenQ.add(qp.quality);
              const signedProxy = buildVideoProxyUrl(cleanUrl, ckToken, 'https://vk.com/');
              streams.push({
                quality: qp.quality,
                label: qp.label,
                height: qp.height,
                url: signedProxy,
                proxiedUrl: signedProxy,
              });
            }
          }
        }
        const hlsMatch =
          html.match(/"hls(?:_ondemand)?"\s*:\s*"([^"]+\.m3u8[^"]*)"/i) ||
          html.match(/"hls_live"\s*:\s*"([^"]+\.m3u8[^"]*)"/i);
        const hlsUrl = hlsMatch?.[1] ? hlsMatch[1].replace(/\\\//g, '/').replace(/\\u0026/g, '&') : '';

        if (streams.length === 0 && !hlsUrl) {
          res.status(404).json({ ok: false, error: 'Stream node temporarily busy. Please retry.' });
          return;
        }
        const signedHls = hlsUrl ? buildVideoProxyUrl(hlsUrl, ckToken, 'https://vk.com/') : undefined;
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.json({
          ok: true,
          provider: 'vk',
          id: `${vkMatch[1]}_${vkMatch[2]}`,
          hlsUrl: signedHls,
          proxiedHlsUrl: signedHls,
          streams,
        });
        return;
      }

      res.status(400).json({ ok: false, error: rawUrl ? 'Unsupported stream source' : 'Missing stream parameters' });
    } catch {
      res.status(500).json({ ok: false, error: 'Stream node temporarily busy. Please retry.' });
    }
  });

  // 2C. FFprobe / FFmpeg Multi-Audio Isolator & OK.ru / VK CORS Proxy
  const FFPROBE_BIN = fs.existsSync('/usr/bin/ffprobe') ? '/usr/bin/ffprobe' : 'ffprobe';
  const FFMPEG_BIN = fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg';
  const ALLOWED_REMUX_EXTS = new Set([
    '.mp4',
    '.mkv',
    '.webm',
    '.mov',
    '.m4v',
    '.m4a',
    '.mp3',
    '.aac',
    '.wav',
    '.ogg',
    '.opus',
    '.flac',
  ]);

  const SERVER_AUDIO_LANG_NAMES: Record<string, string> = {
    hi: 'Hindi',
    hin: 'Hindi',
    ind: 'Hindi',
    hindi: 'Hindi',
    en: 'English',
    eng: 'English',
    ko: 'Korean',
    kor: 'Korean',
    ja: 'Japanese',
    jpn: 'Japanese',
    zh: 'Chinese',
    chi: 'Chinese',
    zho: 'Chinese',
    cmn: 'Chinese',
    ta: 'Tamil',
    tam: 'Tamil',
    te: 'Telugu',
    tel: 'Telugu',
    th: 'Thai',
    tha: 'Thai',
    ml: 'Malayalam',
    mal: 'Malayalam',
    kn: 'Kannada',
    kan: 'Kannada',
    mr: 'Marathi',
    mar: 'Marathi',
    bn: 'Bengali',
    ben: 'Bengali',
    es: 'Spanish',
    spa: 'Spanish',
  };

  const SERVER_AUDIO_SHORT_CODES: Record<string, string> = {
    hi: 'HIN',
    hin: 'HIN',
    ind: 'HIN',
    hindi: 'HIN',
    en: 'ENG',
    eng: 'ENG',
    ko: 'KOR',
    kor: 'KOR',
    ja: 'JPN',
    jpn: 'JPN',
    zh: 'CHI',
    chi: 'CHI',
    zho: 'CHI',
    cmn: 'CHI',
    ta: 'TAM',
    tam: 'TAM',
    te: 'TEL',
    tel: 'TEL',
    th: 'THA',
    tha: 'THA',
    ml: 'MAL',
    mal: 'MAL',
    kn: 'KAN',
    kan: 'KAN',
    mr: 'MAR',
    mar: 'MAR',
    bn: 'BEN',
    ben: 'BEN',
    es: 'SPA',
    spa: 'SPA',
  };

  interface ServerProbedAudioTrack {
    index: number;
    trackNumber: number;
    codec: string;
    channels: number;
    channelLabel: string;
    language: string;
    shortCode: string;
    label: string;
    isHindi: boolean;
  }

  const getServerShortCode = (lang: string, label: string): string => {
    const clean = (lang || '').trim().toLowerCase();
    if (SERVER_AUDIO_SHORT_CODES[clean]) return SERVER_AUDIO_SHORT_CODES[clean];
    const l = (label || '').toLowerCase();
    if (/hindi|hinglish|हिंदी|हिन्दी/.test(l)) return 'HIN';
    if (/english/.test(l)) return 'ENG';
    if (/korean/.test(l)) return 'KOR';
    if (/japanese/.test(l)) return 'JPN';
    if (/chinese|mandarin/.test(l)) return 'CHI';
    if (/tamil/.test(l)) return 'TAM';
    if (/telugu/.test(l)) return 'TEL';
    if (/thai/.test(l)) return 'THA';
    if (clean && clean !== 'und') return clean.slice(0, 3).toUpperCase();
    return 'AUD';
  };

  const formatServerChannelLabel = (channels: number, layout = ''): string => {
    const low = layout.toLowerCase();
    if (channels >= 8 || low.includes('7.1')) return '7.1';
    if (channels >= 6 || low.includes('5.1')) return '5.1';
    if (channels === 1 || low === 'mono') return 'Mono';
    return 'Stereo';
  };

  const isServerHindiTrack = (lang: string, label: string): boolean =>
    /^(hi|hin|hindi|ind)$/i.test(lang.trim()) ||
    /(hindi|hin|हिंदी|हिन्दी|hinglish)/i.test(label);

  const sanitizeHeaderValue = (v: string): string => v.replace(/[\r\n\0]+/g, ' ').trim();

  const buildFfmpegHeadersOption = (headers?: Record<string, string>): string => {
    if (!headers) return '';
    const entries = Object.entries(headers)
      .filter(([k, v]) => /^[A-Za-z0-9-]+$/.test(k) && Boolean(v))
      .map(([k, v]) => `${k}: ${sanitizeHeaderValue(v)}`);
    return entries.length > 0 ? `${entries.join('\r\n')}\r\n` : '';
  };

  const runFfprobeAudioStreams = (
    inputSource: string,
    headers?: Record<string, string>
  ): Promise<ServerProbedAudioTrack[]> =>
    new Promise((resolve) => {
      const args: string[] = [
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_streams',
        '-select_streams',
        'a',
      ];
      if (/^https?:\/\//i.test(inputSource)) {
        const hdrOpt = buildFfmpegHeadersOption(headers);
        if (hdrOpt) args.push('-headers', hdrOpt);
        args.push('-user_agent', OKRU_DESKTOP_UA);
      }
      args.push('-i', inputSource);

      const child = spawn(FFPROBE_BIN, args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          try {
            child.kill('SIGKILL');
          } catch {}
          resolve([]);
        }
      }, 15_000);

      child.stdout.on('data', (d: Buffer) => {
        if (totalBytes < 512 * 1024) {
          chunks.push(d);
          totalBytes += d.length;
        }
      });

      child.on('error', () => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve([]);
        }
      });

      child.on('close', () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
            streams?: Array<{
              index?: number;
              codec_name?: string;
              channels?: number;
              channel_layout?: string;
              tags?: Record<string, string>;
            }>;
          };
          const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
          const mapped: ServerProbedAudioTrack[] = streams.map((s, idx) => {
            const tags = s.tags || {};
            const rawLang = (tags.language || tags.LANGUAGE || '').trim().toLowerCase() || 'und';
            const rawTitle = (tags.title || tags.TITLE || tags.handler_name || '').trim();
            const cleanedTitle = rawTitle
              .replace(/^(SoundHandler|AudioHandler|ISO Media.*|GPAC.*|Bento4.*)$/i, '')
              .trim();
            const friendlyLang = SERVER_AUDIO_LANG_NAMES[rawLang] || '';
            const label =
              cleanedTitle && !/^track\s*\d+$/i.test(cleanedTitle)
                ? friendlyLang && !cleanedTitle.toLowerCase().includes(friendlyLang.toLowerCase())
                  ? `${friendlyLang} (${cleanedTitle})`
                  : cleanedTitle
                : friendlyLang || (rawLang !== 'und' ? rawLang.toUpperCase() : `Audio Track ${idx + 1}`);
            const channels = typeof s.channels === 'number' && s.channels > 0 ? s.channels : 2;
            const channelLabel = formatServerChannelLabel(channels, s.channel_layout || '');
            const isHindi = isServerHindiTrack(rawLang, `${rawTitle} ${label}`);
            return {
              index: idx,
              trackNumber: typeof s.index === 'number' ? s.index : idx + 1,
              codec: (s.codec_name || 'aac').toLowerCase(),
              channels,
              channelLabel,
              language: rawLang,
              shortCode: getServerShortCode(rawLang, label),
              label,
              isHindi,
            };
          });
          resolve(mapped);
        } catch {
          resolve([]);
        }
      });
    });

  const pickTargetAudioTrackIndex = (tracks: ServerProbedAudioTrack[], rawTrackParam: string): number => {
    const clean = (rawTrackParam || '').trim().toLowerCase();
    if (/^\d+$/.test(clean)) {
      const parsed = parseInt(clean, 10);
      if (tracks.length === 0) return Math.max(0, parsed);
      return Math.max(0, Math.min(tracks.length - 1, parsed));
    }
    if (tracks.length === 0) return 0;
    const explicitHindi = tracks.find((t) => t.isHindi);
    if (explicitHindi) return explicitHindi.index;
    if (tracks.length >= 2) {
      const firstIsForeign = /^(ko|kor|en|eng|ja|jpn|zh|chi|zho|cmn|th|tha)$/i.test(tracks[0].language);
      if (firstIsForeign) return 1;
    }
    return 0;
  };

  const resolveTelegramDirectFileUrl = async (
    tgFileId: string
  ): Promise<{ ok: true; fileUrl: string; filePath: string } | { ok: false; status: number; error: string }> => {
    if (!/^[A-Za-z0-9_-]{10,220}$/.test(tgFileId)) {
      return { ok: false, status: 400, error: 'Invalid tg_file_id' };
    }
    const tokens = collectTelegramTokens(undefined, false);
    if (tokens.length === 0) {
      return { ok: false, status: 500, error: 'Telegram bot token not configured on server' };
    }
    let resolvedToken = '';
    let resolvedPath = '';
    let errMsg = 'Telegram getFile failed';
    for (const tk of tokens) {
      try {
        const gf = await fetch(`https://api.telegram.org/bot${tk}/getFile?file_id=${encodeURIComponent(tgFileId)}`);
        const gj = (await gf.json().catch(() => ({}))) as {
          ok?: boolean;
          result?: { file_path?: string };
          description?: string;
        };
        if (gj.ok && gj.result?.file_path) {
          resolvedToken = tk;
          resolvedPath = gj.result.file_path;
          break;
        }
        if (gj.description) errMsg = gj.description;
      } catch {
        // try next token
      }
    }
    if (!resolvedToken || !resolvedPath) {
      return { ok: false, status: 404, error: errMsg };
    }
    return {
      ok: true,
      fileUrl: `https://api.telegram.org/file/bot${resolvedToken}/${resolvedPath.replace(/^\/+/, '')}`,
      filePath: resolvedPath,
    };
  };

  const resolveExtractMediaTarget = async (
    rawInputUrl: string,
    directTgFileId = '',
    ckToken = '',
    refParam = ''
  ): Promise<{ inputUrl: string; headers: Record<string, string> }> => {
    const cleanInput = (rawInputUrl || '').trim();
    if (directTgFileId) {
      const tg = await resolveTelegramDirectFileUrl(directTgFileId);
      if (!tg.ok) throw new Error(tg.error);
      return { inputUrl: tg.fileUrl, headers: {} };
    }

    if (cleanInput.startsWith('/api/okru-proxy')) {
      const localUrl = new URL(`https://local.invalid${cleanInput}`);
      const innerTgId = (localUrl.searchParams.get('tg_file_id') || '').trim();
      const innerUrl = (localUrl.searchParams.get('url') || '').trim();
      const innerCk = (localUrl.searchParams.get('ck') || ckToken).trim();
      const innerRef = (localUrl.searchParams.get('ref') || refParam).trim();
      if (innerTgId) {
        const tg = await resolveTelegramDirectFileUrl(innerTgId);
        if (!tg.ok) throw new Error(tg.error);
        return { inputUrl: tg.fileUrl, headers: {} };
      }
      if (innerUrl) {
        const parsed = await assertSafePublicUrl(innerUrl);
        const hdrs: Record<string, string> = {};
        if (innerRef) hdrs.Referer = innerRef;
        else if (parsed.hostname.includes('ok.ru') || parsed.hostname.includes('okcdn') || parsed.hostname.includes('vk')) {
          hdrs.Referer = 'https://ok.ru/';
        }
        if (innerCk) {
          try {
            const decodedCk = Buffer.from(innerCk, 'base64url').toString('utf8');
            if (decodedCk) hdrs.Cookie = decodedCk;
          } catch {}
        }
        return { inputUrl: parsed.toString(), headers: hdrs };
      }
      throw new Error('Missing inner media target');
    }

    const parsed = await assertSafePublicUrl(cleanInput);
    const hdrs: Record<string, string> = {};
    if (refParam) hdrs.Referer = refParam;
    else if (parsed.hostname.includes('ok.ru') || parsed.hostname.includes('okcdn') || parsed.hostname.includes('vk')) {
      hdrs.Referer = 'https://ok.ru/';
    }
    if (ckToken) {
      try {
        const decodedCk = Buffer.from(ckToken, 'base64url').toString('utf8');
        if (decodedCk) hdrs.Cookie = decodedCk;
      } catch {}
    }
    return { inputUrl: parsed.toString(), headers: hdrs };
  };

  const streamIsolatedTrackViaFfmpeg = (
    inputUrl: string,
    headers: Record<string, string>,
    targetTrackIdx: number,
    codecName: string,
    mode: 'audio' | 'video',
    req: Request,
    res: Response
  ) => {
    const safeTrackIdx = Math.max(0, Math.min(32, Math.floor(targetTrackIdx)));
    const args: string[] = ['-hide_banner', '-loglevel', 'error'];
    if (/^https?:\/\//i.test(inputUrl)) {
      const hdrOpt = buildFfmpegHeadersOption(headers);
      if (hdrOpt) args.push('-headers', hdrOpt);
      args.push('-user_agent', OKRU_DESKTOP_UA);
    }
    args.push('-i', inputUrl);

    if (mode === 'video') {
      args.push(
        '-map',
        '0:v:0?',
        '-map',
        `0:a:${safeTrackIdx}`,
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-ac',
        '2',
        '-movflags',
        'frag_keyframe+empty_moov+default_base_moof',
        '-f',
        'mp4',
        'pipe:1'
      );
      res.status(200);
      res.setHeader('Content-Type', 'video/mp4');
    } else {
      const useMp3Copy = codecName === 'mp3';
      args.push('-vn', '-map', `0:a:${safeTrackIdx}`);
      if (useMp3Copy) {
        args.push('-c:a', 'copy');
      } else {
        args.push('-c:a', 'libmp3lame', '-b:a', '192k', '-ac', '2');
      }
      args.push('-f', 'mp3', 'pipe:1');
      res.status(200);
      res.setHeader('Content-Type', 'audio/mpeg');
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Accept-Ranges', 'none');
    res.setHeader('Cache-Control', 'private, max-age=180');
    res.flushHeaders?.();

    const ff = spawn(FFMPEG_BIN, args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    let closedByReq = false;
    req.on('close', () => {
      closedByReq = true;
      try {
        ff.kill('SIGKILL');
      } catch {}
    });

    ff.stdout.pipe(res);
    ff.on('error', () => {
      if (!res.headersSent) res.status(500).send('FFmpeg failed to start');
      else if (!closedByReq) res.end();
    });
    ff.on('close', () => {
      if (!res.writableEnded) res.end();
    });
  };

  // Endpoint 1: Probe or isolate a single Hindi/target audio track from any MP4/MKV/Telegram URL
  app.get('/api/extract-audio-track', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      const tgFileId = typeof req.query.tg_file_id === 'string' ? req.query.tg_file_id.trim() : '';
      const ckToken = typeof req.query.ck === 'string' ? req.query.ck.trim() : '';
      const refParam = typeof req.query.ref === 'string' ? req.query.ref.trim() : '';
      const probeOnly = req.query.probe === '1' || req.query.probe_tracks === '1';
      const trackParam = typeof req.query.track === 'string' ? req.query.track.trim() : 'auto';
      const mode: 'audio' | 'video' = req.query.mode === 'video' ? 'video' : 'audio';

      if (!rawUrl && !tgFileId) {
        res.status(400).json({ ok: false, error: 'Missing url or tg_file_id' });
        return;
      }

      const resolved = await resolveExtractMediaTarget(rawUrl, tgFileId, ckToken, refParam);
      const tracks = await runFfprobeAudioStreams(resolved.inputUrl, resolved.headers);

      if (probeOnly) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'private, max-age=180');
        res.json({ ok: true, detectedAudioTracks: tracks });
        return;
      }

      if (tracks.length === 0) {
        res.status(404).json({ ok: false, error: 'No audio tracks found in media stream' });
        return;
      }

      const targetIdx = pickTargetAudioTrackIndex(tracks, trackParam);
      const targetMeta = tracks[targetIdx] || tracks[0];
      streamIsolatedTrackViaFfmpeg(
        resolved.inputUrl,
        resolved.headers,
        targetIdx,
        targetMeta?.codec || 'aac',
        mode,
        req,
        res
      );
    } catch (err) {
      if (!res.headersSent) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.status(400).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Blocked or unreachable media target',
        });
      }
    }
  });

  // Endpoint 2: Admin Studio 1-Click Multi-Audio File Remuxer -> Pure Hindi Track (Local file upload + optional Telegram upload)
  app.post(
    '/api/remux-hindi-only',
    express.raw({
      type: ['video/*', 'audio/*', 'application/octet-stream'],
      limit: '150mb',
    }),
    async (req: Request, res: Response) => {
      const tmpBase = fs.realpathSync(os.tmpdir());
      const tmpPrefix = path.join(tmpBase, `afp-remux-${crypto.randomUUID()}`);
      let inputPath = '';
      let outputPath = '';

      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ ok: false, error: 'Missing video/audio file binary body.' });
          return;
        }

        const rawFileName =
          typeof req.query.fileName === 'string' && req.query.fileName.trim()
            ? req.query.fileName.trim()
            : 'multi-audio-media.mp4';
        const baseName = path.basename(rawFileName).replace(/[^a-zA-Z0-9._-]/g, '_');
        const ext = path.extname(baseName).toLowerCase();
        const safeExt = ALLOWED_REMUX_EXTS.has(ext) ? ext : '.mp4';

        inputPath = path.resolve(`${tmpPrefix}-in${safeExt}`);
        outputPath = path.resolve(`${tmpPrefix}-hindi.mp3`);
        if (!inputPath.startsWith(tmpBase + path.sep) || !outputPath.startsWith(tmpBase + path.sep)) {
          res.status(400).json({ ok: false, error: 'Invalid file path.' });
          return;
        }

        await fs.promises.writeFile(inputPath, req.body);
        const tracks = await runFfprobeAudioStreams(inputPath);

        if (req.query.probe === '1') {
          res.json({ ok: true, detectedAudioTracks: tracks });
          return;
        }

        if (tracks.length === 0) {
          res.status(422).json({ ok: false, error: 'No audio tracks detected inside uploaded file.' });
          return;
        }

        const rawTrack = typeof req.query.track === 'string' ? req.query.track.trim() : 'auto';
        const targetIdx = pickTargetAudioTrackIndex(tracks, rawTrack);
        const chosenTrack = tracks[targetIdx] || tracks[0];

        await new Promise<void>((resolve, reject) => {
          const args = [
            '-hide_banner',
            '-loglevel',
            'error',
            '-y',
            '-i',
            inputPath,
            '-vn',
            '-map',
            `0:a:${targetIdx}`,
            ...(chosenTrack?.codec === 'mp3'
              ? ['-c:a', 'copy']
              : ['-c:a', 'libmp3lame', '-b:a', '192k', '-ac', '2']),
            outputPath,
          ];
          const ff = spawn(FFMPEG_BIN, args, { shell: false, stdio: ['ignore', 'ignore', 'pipe'] });
          const errChunks: Buffer[] = [];
          const timer = setTimeout(() => {
            try {
              ff.kill('SIGKILL');
            } catch {}
            reject(new Error('Audio extraction timed out.'));
          }, 90_000);
          ff.stderr.on('data', (d: Buffer) => {
            if (errChunks.length < 20) errChunks.push(d);
          });
          ff.on('error', (err) => {
            clearTimeout(timer);
            reject(err);
          });
          ff.on('close', (code) => {
            clearTimeout(timer);
            if (code === 0) resolve();
            else {
              const msg = Buffer.concat(errChunks).toString('utf8').trim();
              reject(new Error(msg || `FFmpeg exited with code ${code}`));
            }
          });
        });

        const pureHindiBuffer = await fs.promises.readFile(outputPath);
        const epNum = Math.max(1, parseInt(String(req.query.epNum || '1'), 10) || 1);
        const outBase = baseName.replace(/\.[^.]+$/, '') || `episode-${epNum}`;
        const outFileName = `${outBase}-HINDI-ONLY.mp3`;

        if (req.query.uploadTelegram !== '1') {
          res.status(200);
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Content-Disposition', `attachment; filename="${outFileName}"`);
          res.setHeader('X-Detected-Track-Index', String(targetIdx));
          res.setHeader('X-Detected-Track-Label', sanitizeHeaderValue(chosenTrack?.label || 'Hindi'));
          res.send(pureHindiBuffer);
          return;
        }

        const headerToken = typeof req.headers['x-telegram-bot-token'] === 'string'
          ? req.headers['x-telegram-bot-token'].trim()
          : '';
        const headerChat = typeof req.headers['x-telegram-chat-id'] === 'string'
          ? req.headers['x-telegram-chat-id'].trim()
          : '';
        const tokens = collectTelegramTokens(headerToken, false);
        if (tokens.length === 0) {
          res.status(500).json({
            ok: false,
            error: 'Telegram bot token not configured on server.',
          });
          return;
        }

        const rawChat =
          headerChat && isValidChatIdFormat(headerChat)
            ? headerChat
            : typeof req.query.chatId === 'string' && isValidChatIdFormat(req.query.chatId.trim())
            ? req.query.chatId.trim()
            : '';
        const envArchive = (process.env.TELEGRAM_AUDIO_CHAT_ID || '').trim();
        const envStream = (process.env.TELEGRAM_STREAM_CHAT_ID || '')
          .split(',')
          .map((s) => s.trim())
          .find((s) => isValidChatIdFormat(s) && s.toLowerCase() !== '@aisaflixprime');
        const targetChatId =
          rawChat || (envArchive && isValidChatIdFormat(envArchive) ? envArchive : '') || envStream || '-1005611533450';

        const seriesTitle =
          typeof req.query.title === 'string' && req.query.title.trim()
            ? req.query.title.trim().slice(0, 100)
            : 'AsiaFlix Prime';
        const caption = `🇮🇳 ${seriesTitle} — Ep ${epNum} Pure Hindi Track (${chosenTrack?.label || 'Hindi'} • ${(
          pureHindiBuffer.length /
          (1024 * 1024)
        ).toFixed(2)} MB)`;
        let lastError = 'Telegram upload failed.';

        for (const token of tokens) {
          for (const method of ['sendAudio', 'sendDocument'] as const) {
            try {
              const tgForm = new FormData();
              tgForm.append('chat_id', targetChatId);
              tgForm.append(
                method === 'sendAudio' ? 'audio' : 'document',
                new Blob([Uint8Array.from(pureHindiBuffer)], { type: 'audio/mpeg' }),
                outFileName
              );
              if (method === 'sendAudio') {
                tgForm.append('title', `${seriesTitle} Ep ${epNum} (Hindi Only)`.slice(0, 120));
                tgForm.append('performer', 'AsiaFlix Prime Hindi Extractor');
              }
              tgForm.append('caption', caption.slice(0, 1024));
              tgForm.append('disable_notification', 'true');

              const tgResp = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
                method: 'POST',
                body: tgForm,
              });
              const data = (await tgResp.json().catch(() => ({}))) as {
                ok?: boolean;
                result?: {
                  audio?: { file_id?: string; file_size?: number };
                  document?: { file_id?: string; file_size?: number };
                };
                description?: string;
              };
              const mediaMeta = data.result?.audio || data.result?.document;
              if (data.ok && mediaMeta?.file_id) {
                const finalSize = Number(mediaMeta.file_size || pureHindiBuffer.length);
                const streamUrl = `${SITE_BASE_URL}/api/okru-proxy?tg_file_id=${encodeURIComponent(mediaMeta.file_id)}`;
                res.json({
                  ok: true,
                  fileId: mediaMeta.file_id,
                  streamUrl,
                  sizeMb: Number((finalSize / (1024 * 1024)).toFixed(2)),
                  exceedsGetFile20Mb: finalSize > 20 * 1024 * 1024,
                  selectedTrackIndex: targetIdx,
                  selectedTrackLabel: chosenTrack?.label || 'Hindi',
                  detectedAudioTracks: tracks,
                  audioBase64: `data:audio/mpeg;base64,${pureHindiBuffer.toString('base64')}`,
                  fileName: outFileName,
                });
                return;
              }
              if (data.description) lastError = data.description;
            } catch (err) {
              lastError = err instanceof Error ? err.message : 'Network error uploading extracted audio.';
            }
          }
        }
        res.status(502).json({ ok: false, error: lastError });
      } catch (err) {
        res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed extracting pure Hindi audio track.',
        });
      } finally {
        if (inputPath) fs.promises.unlink(inputPath).catch(() => {});
        if (outputPath) fs.promises.unlink(outputPath).catch(() => {});
      }
    }
  );

  // 2D-Proxy: OK.ru / VK CORS + Byte-Range + HLS + Multi-Track Audio Video Proxy (/api/okru-proxy)
  app.options('/api/okru-proxy', (req: Request, res: Response) => {
    applySameOriginCorsServer(req, res, true);
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
    res.status(204).end();
  });

  const handleOkruProxy = async (req: Request, res: Response) => {
    applySameOriginCorsServer(req, res, true);
    const blocked = checkAntiTheftServer(req, 'media');
    if (blocked) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).send(blocked);
      return;
    }

    const tgFileId = typeof req.query.tg_file_id === 'string' ? req.query.tg_file_id.trim() : '';
    const probeTracks = req.query.probe_tracks === '1';
    const audioTrackParam = typeof req.query.audio_track === 'string' ? req.query.audio_track.trim() : '';

    if (tgFileId) {
      const tg = await resolveTelegramDirectFileUrl(tgFileId);
      if (!tg.ok) {
        res.status(tg.status).send(tg.error);
        return;
      }

      if (probeTracks) {
        const tracks = await runFfprobeAudioStreams(tg.fileUrl);
        res.setHeader('Cache-Control', 'private, max-age=180');
        res.json({ ok: true, detectedAudioTracks: tracks });
        return;
      }

      if (
        audioTrackParam &&
        /^\d+$/.test(audioTrackParam) &&
        req.method !== 'HEAD' &&
        (!req.headers.range || /^bytes=0-/i.test(req.headers.range))
      ) {
        const tracks = await runFfprobeAudioStreams(tg.fileUrl);
        if (tracks.length >= 2) {
          const targetIdx = pickTargetAudioTrackIndex(tracks, audioTrackParam);
          const streamMode = req.query.mode === 'audio' ? 'audio' : 'video';
          streamIsolatedTrackViaFfmpeg(
            tg.fileUrl,
            {},
            targetIdx,
            tracks[targetIdx]?.codec || 'aac',
            streamMode,
            req,
            res
          );
          return;
        }
      }

      const tgHeaders: Record<string, string> = { 'User-Agent': OKRU_DESKTOP_UA, Accept: '*/*' };
      if (req.headers.range) tgHeaders.Range = req.headers.range;
      try {
        const upstream = await fetch(tg.fileUrl, {
          method: req.method === 'HEAD' ? 'HEAD' : 'GET',
          headers: tgHeaders,
          redirect: 'follow',
        });
        if (!upstream.ok && upstream.status !== 206) {
          res.status(upstream.status).send(`Telegram stream error (${upstream.status})`);
          return;
        }
        const lowerPath = tg.filePath.toLowerCase();
        const inferredCt = lowerPath.endsWith('.mp4') || lowerPath.endsWith('.m4v')
          ? 'video/mp4'
          : lowerPath.endsWith('.webm')
          ? 'video/webm'
          : lowerPath.endsWith('.mkv')
          ? 'video/x-matroska'
          : lowerPath.endsWith('.mov')
          ? 'video/quicktime'
          : lowerPath.endsWith('.mp3')
          ? 'audio/mpeg'
          : lowerPath.endsWith('.m4a') || lowerPath.endsWith('.aac')
          ? 'audio/mp4'
          : lowerPath.endsWith('.wav')
          ? 'audio/wav'
          : lowerPath.endsWith('.ogg') || lowerPath.endsWith('.oga') || lowerPath.endsWith('.opus')
          ? 'audio/ogg'
          : lowerPath.endsWith('.flac')
          ? 'audio/flac'
          : upstream.headers.get('content-type') || 'application/octet-stream';
        res.status(upstream.status);
        res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
        res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
        res.setHeader('Content-Type', inferredCt);
        res.setHeader('Cache-Control', 'private, max-age=300');
        const contentRange = upstream.headers.get('content-range');
        if (contentRange) res.setHeader('Content-Range', contentRange);
        const contentLength = upstream.headers.get('content-length');
        if (contentLength) res.setHeader('Content-Length', contentLength);
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        res.flushHeaders?.();
        if (upstream.body) {
          const nodeStream = Readable.fromWeb(upstream.body as unknown as WebReadableStream<Uint8Array>);
          req.on('close', () => nodeStream.destroy());
          nodeStream.pipe(res);
        } else {
          res.end();
        }
      } catch {
        res.status(502).send('Telegram stream proxy error');
      }
      return;
    }

    const signedToken = typeof req.query.st === 'string' ? req.query.st.trim() : '';
    const isDownloadMode = req.query.mode === 'download';
    let rawTarget = '';
    let ckToken = '';
    let refParam = 'https://ok.ru/';

    if (signedToken) {
      const verified = verifyStreamTokenServer(signedToken);
      if (!verified) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(403).send('Invalid or expired stream token');
        return;
      }
      rawTarget = verified.u;
      ckToken = verified.ck;
      refParam = verified.r || 'https://ok.ru/';
    } else {
      const legacyUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      const allowedHosts = getAllowedRequestHosts(req);
      const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
      let hasSameOriginProof = secFetchSite === 'same-origin';

      if (!hasSameOriginProof) {
        const originHeader = String(req.headers.origin || '').trim();
        if (originHeader && originHeader !== 'null') {
          try {
            hasSameOriginProof = isSameOriginHostServer(new URL(originHeader).host, allowedHosts);
          } catch {
            hasSameOriginProof = false;
          }
        }
      }
      if (!hasSameOriginProof) {
        const refererHeader = String(req.headers.referer || '').trim();
        if (refererHeader) {
          try {
            hasSameOriginProof = isSameOriginHostServer(new URL(refererHeader).host, allowedHosts);
          } catch {
            hasSameOriginProof = false;
          }
        }
      }

      if (!legacyUrl || !hasSameOriginProof) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(403).send('Signed stream token required');
        return;
      }

      // Strictly require HMAC signed token (?st=) for ALL video/audio proxy requests; allow lightweight subtitles via same-origin
      const isVideoOrAudio = VIDEO_AUDIO_BYPASS_RE.test(legacyUrl);
      const isSubtitle = SUBTITLE_EXT_RE.test(legacyUrl);
      if (isVideoOrAudio || !isSubtitle) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(403).send('Signed stream token required for media streams');
        return;
      }

      rawTarget = legacyUrl;
      ckToken = typeof req.query.ck === 'string' ? req.query.ck.trim() : '';
      refParam = typeof req.query.ref === 'string' && req.query.ref.trim() ? req.query.ref.trim() : 'https://ok.ru/';
    }

    if (!rawTarget || rawTarget.length > 2500) {
      res.status(400).send('Invalid url');
      return;
    }

    try {
      const parsed = await assertSafePublicUrl(rawTarget);
      if ((!signedToken || !isDownloadMode) && !isAllowedMediaProxyHost(parsed.hostname)) {
        res.status(403).send('Forbidden media host');
        return;
      }

      const headers: Record<string, string> = {
        'User-Agent': OKRU_DESKTOP_UA,
        Accept: '*/*',
        ...(parsed.hostname.includes('ok.ru') || parsed.hostname.includes('okcdn') || parsed.hostname.includes('vk')
          ? { Referer: refParam }
          : {}),
      };
      const rangeHeader = req.headers.range;
      if (rangeHeader) headers.Range = rangeHeader;
      if (ckToken) {
        try {
          const decodedCk = Buffer.from(ckToken, 'base64url').toString('utf8');
          if (decodedCk) headers.Cookie = decodedCk;
        } catch {
          // ignore invalid cookie token
        }
      }

      if (probeTracks) {
        const probeHdrs: Record<string, string> = {};
        if (headers.Referer) probeHdrs.Referer = headers.Referer;
        if (headers.Cookie) probeHdrs.Cookie = headers.Cookie;
        const tracks = await runFfprobeAudioStreams(parsed.toString(), probeHdrs);
        res.setHeader('Cache-Control', 'private, max-age=180');
        res.json({ ok: true, detectedAudioTracks: tracks });
        return;
      }

      if (
        audioTrackParam &&
        /^\d+$/.test(audioTrackParam) &&
        req.method !== 'HEAD' &&
        (!rangeHeader || /^bytes=0-/i.test(rangeHeader))
      ) {
        const probeHdrs: Record<string, string> = {};
        if (headers.Referer) probeHdrs.Referer = headers.Referer;
        if (headers.Cookie) probeHdrs.Cookie = headers.Cookie;
        const tracks = await runFfprobeAudioStreams(parsed.toString(), probeHdrs);
        if (tracks.length >= 2) {
          const targetIdx = pickTargetAudioTrackIndex(tracks, audioTrackParam);
          const streamMode = req.query.mode === 'audio' ? 'audio' : 'video';
          streamIsolatedTrackViaFfmpeg(
            parsed.toString(),
            probeHdrs,
            targetIdx,
            tracks[targetIdx]?.codec || 'aac',
            streamMode,
            req,
            res
          );
          return;
        }
      }

      const upstreamController = new AbortController();
      const upstreamTimer = setTimeout(() => upstreamController.abort(), 15000);
      let upstream: globalThis.Response;
      try {
        upstream = await fetch(parsed.toString(), {
          method: req.method === 'HEAD' ? 'HEAD' : 'GET',
          headers,
          redirect: 'follow',
          signal: upstreamController.signal,
        });
      } finally {
        clearTimeout(upstreamTimer);
      }
      if (!upstream.ok && upstream.status !== 206) {
        res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
        const errCr = upstream.headers.get('content-range');
        if (errCr) res.setHeader('Content-Range', errCr);
        res.status(upstream.status).send(
          upstream.status === 404
            ? 'Media link unavailable'
            : upstream.status === 403 || upstream.status === 401
              ? 'Media source access restricted'
              : `Upstream media error (${upstream.status})`
        );
        return;
      }

      const rawCt = upstream.headers.get('content-type') || 'application/octet-stream';
      const rawCtLower = rawCt.toLowerCase();
      const isHlsPlaylist =
        rawCtLower.includes('mpegurl') || parsed.pathname.toLowerCase().endsWith('.m3u8');

      if (!isHlsPlaylist && (rawCtLower.includes('text/html') || rawCtLower.includes('application/json'))) {
        res.status(502).send('Upstream returned non-media response');
        return;
      }

      let ct = rawCt;
      if (rawCtLower.startsWith('application/octet-stream') || rawCtLower.startsWith('binary/octet-stream')) {
        const disp = upstream.headers.get('content-disposition') || '';
        const fnMatch = disp.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
        const hint = (fnMatch?.[1] || parsed.pathname).toLowerCase();
        if (hint.endsWith('.mp4') || hint.endsWith('.m4v')) ct = 'video/mp4';
        else if (hint.endsWith('.webm')) ct = 'video/webm';
        else if (hint.endsWith('.mkv')) ct = 'video/x-matroska';
        else if (hint.endsWith('.mov')) ct = 'video/quicktime';
      }

      res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');

      if (isHlsPlaylist) {
        const text = await upstream.text();
        const wrapUrl = (target: string): string => {
          const resolved = new URL(target, parsed).toString();
          return buildVideoProxyUrl(resolved, ckToken, refParam);
        };
        const rewritten = text
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return line;
            if (trimmed.startsWith('#')) {
              return line.replace(/URI="([^"]+)"/gi, (_m, uri) => {
                try {
                  return `URI="${wrapUrl(uri)}"`;
                } catch {
                  return `URI="${uri}"`;
                }
              });
            }
            try {
              return wrapUrl(trimmed);
            } catch {
              return line;
            }
          })
          .join('\n');
        res.status(200);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(rewritten);
        return;
      }

      const isCacheableHlsChunk =
        !rangeHeader &&
        !isHlsPlaylist &&
        !audioTrackParam &&
        /\.(ts|m4s|aac|vtt|key)(\?|$)/i.test(parsed.pathname);
      const isRangeOrMp4Response =
        Boolean(rangeHeader) ||
        upstream.status === 206 ||
        ct.toLowerCase().includes('mp4') ||
        parsed.pathname.toLowerCase().endsWith('.mp4');
      res.status(upstream.status);
      res.setHeader('Content-Type', ct);
      res.setHeader('X-Accel-Buffering', 'no');
      res.setHeader(
        'Cache-Control',
        isCacheableHlsChunk
          ? 'private, max-age=3600'
          : isRangeOrMp4Response
            ? 'private, no-transform'
            : 'private, max-age=300'
      );
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      res.flushHeaders?.();
      if (upstream.body) {
        const nodeStream = Readable.fromWeb(upstream.body as unknown as WebReadableStream<Uint8Array>);
        req.on('close', () => {
          nodeStream.destroy();
        });
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch {
      res.status(502).send('Blocked or unreachable media stream');
    }
  };

  app.get('/api/okru-proxy', handleOkruProxy);
  app.head('/api/okru-proxy', handleOkruProxy);

  // 2C-bis. Permanent Image & Poster Auto-Mirror Vault Into Supabase Storage (/api/mirror-image)
  app.post('/api/mirror-image', async (req: Request, res: Response) => {
    const body = (req.body || {}) as { sourceUrl?: unknown };
    const sourceUrl = typeof body.sourceUrl === 'string' ? body.sourceUrl.trim() : '';
    if (!sourceUrl || sourceUrl.length > 2500) {
      res.status(400).json({ ok: false, error: 'Invalid sourceUrl' });
      return;
    }

    if (
      sourceUrl.startsWith('/') ||
      sourceUrl.startsWith('data:') ||
      sourceUrl.startsWith('blob:') ||
      sourceUrl.includes('.supabase.co/storage/v1/object/public/media-posters/')
    ) {
      res.json({ ok: true, permanentUrl: sourceUrl, skipped: true });
      return;
    }

    let parsed: URL;
    try {
      parsed = await assertSafePublicUrl(sourceUrl);
    } catch {
      res.json({ ok: true, permanentUrl: sourceUrl, fallback: true });
      return;
    }

    const supabaseUrl = (
      process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      'https://wzkipjjgbszldkvwkydv.supabase.co'
    ).replace(/\/+$/, '');
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      'sb_publishable_JndNcOb-db3xo84Me6FEXA_QqUn2ocY';

    const sbHeaders = {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
    };

    try {
      const lookupUrl = `${supabaseUrl}/rest/v1/poster_mirror_cache?source_url=eq.${encodeURIComponent(
        sourceUrl
      )}&select=permanent_url&limit=1`;
      const lookupResp = await fetch(lookupUrl, {
        headers: { ...sbHeaders, Accept: 'application/json' },
      });
      if (lookupResp.ok) {
        const rows = (await lookupResp.json().catch(() => [])) as Array<{ permanent_url?: string }>;
        const cached = rows?.[0]?.permanent_url;
        if (cached && cached.startsWith('http')) {
          res.json({ ok: true, permanentUrl: cached, cached: true });
          return;
        }
      }
    } catch {
      // Proceed to fetch & upload
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const imgResp = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8,*/*;q=0.1',
          'User-Agent': 'Mozilla/5.0 (compatible; AsiaFlixImageVault/1.0)',
        },
        signal: controller.signal,
      });
      if (!imgResp.ok) {
        res.json({ ok: true, permanentUrl: sourceUrl, fallback: true });
        return;
      }

      const contentType = (imgResp.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
      if (!contentType.startsWith('image/') || contentType.includes('svg')) {
        res.json({ ok: true, permanentUrl: sourceUrl, fallback: true });
        return;
      }

      const maxBytes = 8 * 1024 * 1024;
      const contentLen = Number(imgResp.headers.get('content-length') || 0);
      if (contentLen > maxBytes) {
        res.json({ ok: true, permanentUrl: sourceUrl, fallback: true });
        return;
      }

      const buf = Buffer.from(await imgResp.arrayBuffer());
      if (buf.length < 64 || buf.length > maxBytes) {
        res.json({ ok: true, permanentUrl: sourceUrl, fallback: true });
        return;
      }

      const hash = crypto.createHash('sha256').update(sourceUrl).digest('hex');
      const cleanPath = sourceUrl.split('?')[0].split('#')[0].toLowerCase();
      const ext = contentType.includes('png') || cleanPath.endsWith('.png')
        ? 'png'
        : contentType.includes('webp') || cleanPath.endsWith('.webp')
          ? 'webp'
          : contentType.includes('gif') || cleanPath.endsWith('.gif')
            ? 'gif'
            : contentType.includes('avif') || cleanPath.endsWith('.avif')
              ? 'avif'
              : 'jpg';
      const objectPath = `posters/${hash}.${ext}`;

      const uploadResp = await fetch(`${supabaseUrl}/storage/v1/object/media-posters/${objectPath}`, {
        method: 'POST',
        headers: {
          ...sbHeaders,
          'Content-Type': contentType,
          'x-upsert': 'true',
          'Cache-Control': '31536000',
        },
        body: buf,
      });

      if (!uploadResp.ok) {
        res.json({ ok: true, permanentUrl: sourceUrl, fallback: true });
        return;
      }

      const permanentUrl = `${supabaseUrl}/storage/v1/object/public/media-posters/${objectPath}`;
      await fetch(`${supabaseUrl}/rest/v1/poster_mirror_cache?on_conflict=source_url`, {
        method: 'POST',
        headers: {
          ...sbHeaders,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          source_url: sourceUrl,
          permanent_url: permanentUrl,
          content_type: contentType,
          byte_size: buf.length,
          updated_at: new Date().toISOString(),
        }),
      }).catch(() => undefined);

      res.json({ ok: true, permanentUrl, mirrored: true });
    } catch {
      res.json({ ok: true, permanentUrl: sourceUrl, fallback: true });
    } finally {
      clearTimeout(timer);
    }
  });

  // 2C-ter. CORS-Safe Image Proxy (GET /api/image-proxy?url=...) for Telegram Canvas Banner Rendering
  app.options('/api/image-proxy', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.status(204).end();
  });

  app.get('/api/image-proxy', async (req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 3000) {
      res.status(400).json({ ok: false, error: 'Missing or invalid url parameter' });
      return;
    }

    let parsed: URL;
    try {
      parsed = await assertSafePublicUrl(rawUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Blocked or invalid image URL';
      const status = /blocked|private|loopback|local/i.test(msg) ? 403 : 400;
      res.status(status).json({ ok: false, error: msg });
      return;
    }

    const browserUa =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
    const detectImageMimeFromMagicBytes = (bytes: Uint8Array): string | null => {
      if (bytes.length < 4) return null;
      if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
      if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
      if (
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        (bytes.length < 12 ||
          (bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50))
      ) {
        return 'image/webp';
      }
      if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
      return null;
    };

    const maxBytes = 10 * 1024 * 1024;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      let upstream = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Referer: `${parsed.origin}/`,
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          'User-Agent': browserUa,
        },
        signal: controller.signal,
      });

      if (upstream.status === 403 || upstream.status === 401) {
        try {
          await upstream.body?.cancel();
        } catch {
          // ignore cancel error
        }
        upstream = await fetch(parsed.toString(), {
          method: 'GET',
          redirect: 'follow',
          headers: {
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            'User-Agent': browserUa,
          },
          signal: controller.signal,
        });
      }

      if (upstream.status !== 200) {
        res.status(upstream.status >= 400 ? upstream.status : 502).json({
          ok: false,
          error: `Upstream returned ${upstream.status}`,
        });
        return;
      }

      if (upstream.url) {
        await assertSafePublicUrl(upstream.url);
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
      if (contentType.includes('svg')) {
        res.status(415).json({ ok: false, error: 'SVG images are not allowed' });
        return;
      }
      if (contentType.includes('text/html') || contentType.includes('application/json') || contentType.includes('text/plain')) {
        res.status(415).json({ ok: false, error: 'Upstream returned non-image document' });
        return;
      }

      const contentLength = Number(upstream.headers.get('content-length') || 0);
      if (contentLength > maxBytes) {
        res.status(413).json({ ok: false, error: 'Image exceeds 10 MB limit' });
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length === 0 || buf.length > maxBytes) {
        res.status(buf.length > maxBytes ? 413 : 502).json({
          ok: false,
          error: 'Invalid or oversized image payload',
        });
        return;
      }

      const magicMime = detectImageMimeFromMagicBytes(buf);
      const resolvedContentType =
        magicMime || (contentType.startsWith('image/') && !contentType.includes('svg') ? contentType : '');

      if (!resolvedContentType) {
        res.status(415).json({ ok: false, error: 'Target URL did not return a valid image' });
        return;
      }

      res.setHeader('Content-Type', resolvedContentType);
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(200).send(buf);
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Image proxy fetch failed',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // 2C-quater-pd. Zero-Hotlink PixelDrain Stream Proxy (GET /api/pd-stream?url=...) — Same-Origin Inline Only
  app.options('/api/pd-stream', (req: Request, res: Response) => {
    applySameOriginCorsServer(req, res, true);
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
    res.status(204).end();
  });

  app.get('/api/pd-stream', async (req: Request, res: Response) => {
    applySameOriginCorsServer(req, res, true);
    const blockedPd = checkAntiTheftServer(req, 'media');
    if (blockedPd) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).json({ ok: false, error: blockedPd });
      return;
    }
    const allowedHostsPd = getAllowedRequestHosts(req);
    const secFetchSitePd = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    let hasPdSameOriginProof = secFetchSitePd === 'same-origin';
    if (!hasPdSameOriginProof) {
      const origPd = String(req.headers.origin || '').trim();
      if (origPd && origPd !== 'null') {
        try {
          hasPdSameOriginProof = isSameOriginHostServer(new URL(origPd).host, allowedHostsPd);
        } catch {
          hasPdSameOriginProof = false;
        }
      }
    }
    if (!hasPdSameOriginProof) {
      const refPd = String(req.headers.referer || '').trim();
      if (refPd) {
        try {
          hasPdSameOriginProof = isSameOriginHostServer(new URL(refPd).host, allowedHostsPd);
        } catch {
          hasPdSameOriginProof = false;
        }
      }
    }
    if (!hasPdSameOriginProof) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).json({ ok: false, error: 'Same-origin verification required' });
      return;
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    // Direct public ?dl=1 attachment downloads are permanently disabled on the proxy endpoint
    const forceDownload = false;
    if (!rawUrl || rawUrl.length > 3000) {
      res.status(400).json({ ok: false, error: 'Missing or invalid url parameter' });
      return;
    }

    const allowedPdDomains = ['pixeldrain.com', 'pixeldrain.net', 'pixeldrain.dev', 'pixeldrain.eu.cc'];
    let parsed: URL;
    try {
      parsed = await assertSafePublicUrl(rawUrl);
      const h = parsed.hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
      const allowed = allowedPdDomains.some((d) => h === d || h.endsWith(`.${d}`));
      if (!allowed) {
        res.status(403).json({ ok: false, error: 'Only PixelDrain hosts are allowed' });
        return;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid PixelDrain URL';
      res.status(/blocked|private|loopback|local/i.test(msg) ? 403 : 400).json({ ok: false, error: msg });
      return;
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    let fileId: string | null = null;
    if (segments[0] === 'api' && segments[1] === 'file' && segments[2]) {
      fileId = /^[a-zA-Z0-9_-]{4,64}$/.test(segments[2]) ? segments[2] : null;
    } else if ((segments[0] === 'u' || segments[0] === 'd' || segments[0] === 'file') && segments[1]) {
      fileId = /^[a-zA-Z0-9_-]{4,64}$/.test(segments[1]) ? segments[1] : null;
    } else if (segments.length > 0) {
      const cand = segments[segments.length - 1].replace(/\.[a-z0-9]{2,5}$/i, '').trim();
      fileId = /^[a-zA-Z0-9_-]{4,64}$/.test(cand) ? cand : null;
    }

    if (!fileId) {
      res.status(400).json({ ok: false, error: 'Unable to extract PixelDrain file ID' });
      return;
    }

    const escapeHtmlAttr = (value: string): string =>
      value
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    const sendMirrorFallbackPage = () => {
      if (res.headersSent) return;
      const safeId = encodeURIComponent(fileId!);
      const netMirrorUrl = `https://pixeldrain.net/u/${safeId}`;
      const cdnMirrorUrl = `https://cdn.pixeldrain.eu.cc/api/file/${safeId}${forceDownload ? '?download' : ''}`;
      const devMirrorUrl = `https://pixeldrain.dev/u/${safeId}`;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>AsiaFlix Prime — Mirror Backup (${escapeHtmlAttr(fileId!)})</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at top,#2b0812,#07070c 60%);color:#fff;font-family:system-ui,-apple-system,sans-serif;}
    .card{max-width:460px;width:100%;background:rgba(16,17,26,.94);border:1px solid rgba(255,255,255,.14);border-radius:20px;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,.6);}
    .badge{display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(229,9,20,.2);border:1px solid rgba(229,9,20,.5);color:#fca5a5;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;}
    h1{margin:12px 0 8px;font-size:20px;font-weight:900;}
    p{margin:0 0 18px;font-size:13px;line-height:1.5;color:#cbd5e1;}
    .btn{display:flex;align-items:center;justify-content:center;width:100%;box-sizing:border-box;padding:12px 16px;border-radius:12px;font-size:13px;font-weight:800;text-decoration:none;cursor:pointer;border:none;margin-bottom:10px;}
    .primary{background:linear-gradient(90deg,#e50914,#ff1e56);color:#fff;}
    .secondary{background:rgba(255,255,255,.08);color:#f8fafc;border:1px solid rgba(255,255,255,.15);}
    .code{background:#0b0c12;border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:10px 12px;font-size:11px;word-break:break-all;color:#93c5fd;margin-bottom:14px;}
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">AsiaFlix Prime Shield</span>
    <h1>Direct India-Safe Mirror Ready</h1>
    <p>Upstream direct streaming is temporarily rate-limited on this node. Open the verified PixelDrain .net mirror or copy the direct link below.</p>
    <div class="code" id="mirrorUrl">${escapeHtmlAttr(netMirrorUrl)}</div>
    <a class="btn primary" href="${escapeHtmlAttr(netMirrorUrl)}" rel="noopener noreferrer">Open India-Safe Mirror (.net)</a>
    <a class="btn secondary" href="${escapeHtmlAttr(cdnMirrorUrl)}" rel="noopener noreferrer">Try CDN Mirror (.eu.cc)</a>
    <a class="btn secondary" href="${escapeHtmlAttr(devMirrorUrl)}" rel="noopener noreferrer">Try Backup Mirror (.dev)</a>
    <button class="btn secondary" type="button" id="copyBtn">Copy Mirror Link</button>
  </div>
  <script>
    (function(){
      var btn = document.getElementById('copyBtn');
      var txt = document.getElementById('mirrorUrl') ? document.getElementById('mirrorUrl').textContent : '';
      if(btn && txt){
        btn.addEventListener('click', function(){
          if(navigator.clipboard && navigator.clipboard.writeText){
            navigator.clipboard.writeText(txt).then(function(){ btn.textContent = 'Copied!'; }).catch(function(){});
          }
        });
      }
    })();
  </script>
</body>
</html>`);
    };

    const rawHost = parsed.hostname.toLowerCase();
    const isCanonicalPageUrl =
      /^\/(u|d|file)\//i.test(parsed.pathname) && !parsed.pathname.includes('/api/file/');
    const dlSuffix = forceDownload ? '?download' : '';
    const encodedId = encodeURIComponent(fileId);
    const primaryFetchUrl = isCanonicalPageUrl
      ? `https://${rawHost}/api/file/${encodedId}${dlSuffix}`
      : parsed.toString();

    const candidateUrls = Array.from(
      new Set([
        primaryFetchUrl,
        `https://cdn.pixeldrain.eu.cc/api/file/${encodedId}${dlSuffix}`,
        `https://pixeldrain.net/api/file/${encodedId}${dlSuffix}`,
        `https://pixeldrain.dev/api/file/${encodedId}${dlSuffix}`,
        `https://pixeldrain.com/api/file/${encodedId}${dlSuffix}`,
      ])
    );

    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
    const safeRangeHeader = /^bytes=\d*-\d*(,\s*\d*-\d*)*$/i.test(rangeHeader) ? rangeHeader : '';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      for (const candidateUrl of candidateUrls) {
        try {
          const fetchHeaders: Record<string, string> = {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: '*/*',
            'Sec-Fetch-Site': 'none',
            'Sec-Fetch-Mode': 'navigate',
            'Sec-Fetch-Dest': 'document',
          };
          if (safeRangeHeader) {
            fetchHeaders.Range = safeRangeHeader;
          }

          const upstream = await fetch(candidateUrl, {
            method: 'GET',
            redirect: 'follow',
            headers: fetchHeaders,
            signal: controller.signal,
          });

          if (upstream.url) {
            try {
              await assertSafePublicUrl(upstream.url);
            } catch {
              try {
                await upstream.body?.cancel();
              } catch {}
              continue;
            }
          }

          const cType = (upstream.headers.get('content-type') || 'application/octet-stream').toLowerCase();
          if (
            (upstream.status === 200 || upstream.status === 206) &&
            !cType.includes('text/html') &&
            !cType.includes('application/json') &&
            upstream.body
          ) {
            res.status(upstream.status);
            res.setHeader('Content-Type', upstream.headers.get('content-type') || 'video/mp4');
            res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
            res.setHeader('Content-Disposition', 'inline');
            res.setHeader('Cache-Control', 'private, max-age=1800');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            const len = upstream.headers.get('content-length');
            if (len) res.setHeader('Content-Length', len);
            const cRange = upstream.headers.get('content-range');
            if (cRange) res.setHeader('Content-Range', cRange);

            clearTimeout(timer);
            const nodeStream = Readable.fromWeb(upstream.body as unknown as WebReadableStream<Uint8Array>);
            nodeStream.on('error', () => {
              if (!res.headersSent) sendMirrorFallbackPage();
              else res.end();
            });
            req.on('close', () => {
              nodeStream.destroy();
            });
            nodeStream.pipe(res);
            return;
          }

          try {
            await upstream.body?.cancel();
          } catch {}
        } catch {
          // try next mirror
        }
      }

      sendMirrorFallbackPage();
    } catch {
      sendMirrorFallbackPage();
    } finally {
      clearTimeout(timer);
    }
  });

  // 2C-quater-epmeta. Episode Synopsis, Runtime, Live Ratings & Stills Metadata Endpoint (GET /api/episode-meta?title=...&year=...&season=1&type=tv|movie)
  app.options('/api/episode-meta', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
  });

  app.get('/api/episode-meta', async (req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

    const rawTitle = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const rawYear =
      typeof req.query.year === 'string' ? req.query.year.trim().replace(/[^0-9]/g, '').slice(0, 4) : '';
    const rawSeason = Math.max(
      1,
      Math.min(30, parseInt(typeof req.query.season === 'string' ? req.query.season : '1', 10) || 1)
    );
    const mediaType =
      typeof req.query.type === 'string' && req.query.type.trim().toLowerCase() === 'movie' ? 'movie' : 'tv';

    if (!rawTitle || rawTitle.length > 200) {
      res.status(400).json({ ok: false, error: 'Missing title parameter', episodes: {} });
      return;
    }

    const queryTitle =
      rawTitle
        .replace(/\(\s*\d{4}\s*\)/g, ' ')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\b(season|part|vol\.?|volume)\s*\d+\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim() || rawTitle;

    const stripHtmlPlainText = (html: string) =>
      html
        .replace(/<[^>]*>/g, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#039;|&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&nbsp;/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const normalizeStatusLabel = (rawStatus?: string, isMovie = false): string | undefined => {
      const s = (rawStatus || '').trim().toLowerCase();
      if (!s) return undefined;
      if (isMovie && (s === 'released' || s === 'ended')) return 'Completed (Full Movie)';
      if (s.includes('returning') || s.includes('running') || s.includes('in production')) {
        return 'Now Streaming (Ongoing)';
      }
      if (s === 'ended' || s === 'canceled' || s === 'cancelled') return 'Completed (Full Series)';
      if (s.includes('planned') || s.includes('announced') || s.includes('development')) {
        return 'Coming Soon';
      }
      return rawStatus?.trim();
    };

    const episodes: Record<number, { title?: string; summary?: string; runtimeMin?: number; stillUrl?: string; rating?: number }> = {};
    let seriesMeta:
      | {
          officialTitle?: string;
          posterUrl?: string;
          backdropUrl?: string;
          rating?: number;
          voteCount?: number;
          status?: string;
          totalEpisodes?: number;
          runtimeMin?: number;
          genres?: string[];
          synopsis?: string;
          releaseYear?: number;
          director?: string;
          cast?: string[];
          castProfiles?: Array<{ name: string; photoUrl?: string; character?: string }>;
          source: 'tmdb' | 'tvmaze' | 'fallback';
          updatedAt: number;
        }
      | undefined;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    try {
      const tmdbKey = (process.env.TMDB_API_KEY || '').trim();
      const tmdbToken = (process.env.TMDB_ACCESS_TOKEN || '').trim();

      const tmdbFetch = async (apiPath: string, extraParams: Record<string, string> = {}) => {
        const sp = new URLSearchParams(extraParams);
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (tmdbToken) {
          headers.Authorization = `Bearer ${tmdbToken}`;
        } else if (tmdbKey) {
          sp.set('api_key', tmdbKey);
        }
        const qs = sp.toString();
        return fetch(`https://api.themoviedb.org${apiPath}${qs ? `?${qs}` : ''}`, {
          headers,
          signal: controller.signal,
        });
      };

      if (tmdbKey || tmdbToken) {
        try {
          if (mediaType === 'movie') {
            let sRes = await tmdbFetch('/3/search/movie', {
              query: queryTitle,
              ...(rawYear ? { year: rawYear } : {}),
            });
            let sJson = sRes.ok ? ((await sRes.json()) as { results?: Array<{ id?: number }> }) : undefined;
            let movieId = sJson?.results?.[0]?.id;
            if (!movieId && rawYear) {
              sRes = await tmdbFetch('/3/search/movie', { query: queryTitle });
              sJson = sRes.ok ? ((await sRes.json()) as { results?: Array<{ id?: number }> }) : undefined;
              movieId = sJson?.results?.[0]?.id;
            }
            if (movieId) {
              const dRes = await tmdbFetch(`/3/movie/${movieId}`, { append_to_response: 'credits' });
              if (dRes.ok) {
                const mJson = (await dRes.json()) as {
                  title?: string;
                  overview?: string;
                  vote_average?: number;
                  vote_count?: number;
                  status?: string;
                  runtime?: number;
                  release_date?: string;
                  poster_path?: string;
                  backdrop_path?: string;
                  genres?: Array<{ name?: string }>;
                  credits?: {
                    cast?: Array<{ name?: string; profile_path?: string; character?: string }>;
                    crew?: Array<{ name?: string; job?: string }>;
                  };
                };
                const cleanSynopsis = mJson.overview ? stripHtmlPlainText(mJson.overview) : undefined;
                const directorName = mJson.credits?.crew?.find(
                  (c) => (c.job || '').toLowerCase() === 'director' && c.name
                )?.name;
                const rawCast = (mJson.credits?.cast || []).filter((c) => Boolean(c.name?.trim())).slice(0, 8);
                const castList = rawCast.map((c) => c.name!.trim());
                const castProfiles = rawCast.map((c) => ({
                  name: c.name!.trim(),
                  photoUrl: c.profile_path ? `https://image.tmdb.org/t/p/w300${c.profile_path}` : undefined,
                  character: c.character?.trim() || undefined,
                }));
                const parsedYear = mJson.release_date ? parseInt(mJson.release_date.slice(0, 4), 10) : undefined;
                seriesMeta = {
                  officialTitle: mJson.title?.trim() || undefined,
                  posterUrl: mJson.poster_path ? `https://image.tmdb.org/t/p/w500${mJson.poster_path}` : undefined,
                  backdropUrl: mJson.backdrop_path
                    ? `https://image.tmdb.org/t/p/w1280${mJson.backdrop_path}`
                    : undefined,
                  rating:
                    typeof mJson.vote_average === 'number' && mJson.vote_average > 0
                      ? Math.round(mJson.vote_average * 10) / 10
                      : undefined,
                  voteCount:
                    typeof mJson.vote_count === 'number' && mJson.vote_count > 0
                      ? Math.round(mJson.vote_count)
                      : undefined,
                  status: normalizeStatusLabel(mJson.status, true),
                  totalEpisodes: 1,
                  runtimeMin:
                    typeof mJson.runtime === 'number' && mJson.runtime > 0 ? Math.round(mJson.runtime) : undefined,
                  genres: (mJson.genres || []).map((g) => g.name?.trim()).filter((n): n is string => Boolean(n)),
                  synopsis: cleanSynopsis,
                  releaseYear: parsedYear && !Number.isNaN(parsedYear) ? parsedYear : undefined,
                  director: directorName?.trim() || undefined,
                  cast: castList.length > 0 ? castList : undefined,
                  castProfiles: castProfiles.length > 0 ? castProfiles : undefined,
                  source: 'tmdb',
                  updatedAt: Date.now(),
                };
                episodes[1] = {
                  title: mJson.title?.trim() || queryTitle,
                  summary: cleanSynopsis,
                  runtimeMin: seriesMeta.runtimeMin,
                  stillUrl: mJson.backdrop_path
                    ? `https://image.tmdb.org/t/p/w780${mJson.backdrop_path}`
                    : undefined,
                  rating: seriesMeta.rating,
                };
                res.setHeader('Cache-Control', 'public, max-age=43200');
                res.status(200).json({ ok: true, source: 'tmdb', seriesMeta, episodes });
                return;
              }
            }
          } else {
            let sRes = await tmdbFetch('/3/search/tv', {
              query: queryTitle,
              ...(rawYear ? { first_air_date_year: rawYear } : {}),
            });
            let sJson = sRes.ok ? ((await sRes.json()) as { results?: Array<{ id?: number }> }) : undefined;
            let tvId = sJson?.results?.[0]?.id;
            if (!tvId && rawYear) {
              sRes = await tmdbFetch('/3/search/tv', { query: queryTitle });
              sJson = sRes.ok ? ((await sRes.json()) as { results?: Array<{ id?: number }> }) : undefined;
              tvId = sJson?.results?.[0]?.id;
            }
            if (tvId) {
              const [dRes, epRes] = await Promise.all([
                tmdbFetch(`/3/tv/${tvId}`, { append_to_response: 'credits' }),
                tmdbFetch(`/3/tv/${tvId}/season/${rawSeason}`),
              ]);
              if (dRes.ok) {
                const tvJson = (await dRes.json()) as {
                  name?: string;
                  overview?: string;
                  vote_average?: number;
                  vote_count?: number;
                  status?: string;
                  number_of_episodes?: number;
                  episode_run_time?: number[];
                  first_air_date?: string;
                  poster_path?: string;
                  backdrop_path?: string;
                  genres?: Array<{ name?: string }>;
                  created_by?: Array<{ name?: string }>;
                  credits?: {
                    cast?: Array<{ name?: string; profile_path?: string; character?: string }>;
                    crew?: Array<{ name?: string; job?: string; department?: string }>;
                  };
                };
                const creatorName =
                  tvJson.created_by?.find((c) => c.name)?.name ||
                  tvJson.credits?.crew?.find(
                    (c) =>
                      ((c.job || '').toLowerCase() === 'director' ||
                        (c.department || '').toLowerCase() === 'directing') &&
                      c.name
                  )?.name;
                const rawCast = (tvJson.credits?.cast || []).filter((c) => Boolean(c.name?.trim())).slice(0, 8);
                const castList = rawCast.map((c) => c.name!.trim());
                const castProfiles = rawCast.map((c) => ({
                  name: c.name!.trim(),
                  photoUrl: c.profile_path ? `https://image.tmdb.org/t/p/w300${c.profile_path}` : undefined,
                  character: c.character?.trim() || undefined,
                }));
                const parsedYear = tvJson.first_air_date ? parseInt(tvJson.first_air_date.slice(0, 4), 10) : undefined;
                seriesMeta = {
                  officialTitle: tvJson.name?.trim() || undefined,
                  posterUrl: tvJson.poster_path ? `https://image.tmdb.org/t/p/w500${tvJson.poster_path}` : undefined,
                  backdropUrl: tvJson.backdrop_path
                    ? `https://image.tmdb.org/t/p/w1280${tvJson.backdrop_path}`
                    : undefined,
                  rating:
                    typeof tvJson.vote_average === 'number' && tvJson.vote_average > 0
                      ? Math.round(tvJson.vote_average * 10) / 10
                      : undefined,
                  voteCount:
                    typeof tvJson.vote_count === 'number' && tvJson.vote_count > 0
                      ? Math.round(tvJson.vote_count)
                      : undefined,
                  status: normalizeStatusLabel(tvJson.status, false),
                  totalEpisodes:
                    typeof tvJson.number_of_episodes === 'number' && tvJson.number_of_episodes > 0
                      ? Math.round(tvJson.number_of_episodes)
                      : undefined,
                  runtimeMin:
                    typeof tvJson.episode_run_time?.[0] === 'number' && tvJson.episode_run_time[0] > 0
                      ? Math.round(tvJson.episode_run_time[0])
                      : undefined,
                  genres: (tvJson.genres || []).map((g) => g.name?.trim()).filter((n): n is string => Boolean(n)),
                  synopsis: tvJson.overview ? stripHtmlPlainText(tvJson.overview) : undefined,
                  releaseYear: parsedYear && !Number.isNaN(parsedYear) ? parsedYear : undefined,
                  director: creatorName?.trim() || undefined,
                  cast: castList.length > 0 ? castList : undefined,
                  castProfiles: castProfiles.length > 0 ? castProfiles : undefined,
                  source: 'tmdb',
                  updatedAt: Date.now(),
                };
              }
              if (epRes.ok) {
                const epJson = (await epRes.json()) as {
                  episodes?: Array<{
                    episode_number?: number;
                    name?: string;
                    overview?: string;
                    runtime?: number;
                    still_path?: string;
                    vote_average?: number;
                  }>;
                };
                for (const ep of epJson.episodes || []) {
                  const num = Number(ep.episode_number);
                  if (!Number.isFinite(num) || num <= 0) continue;
                  episodes[num] = {
                    title: ep.name ? ep.name.trim() : undefined,
                    summary: ep.overview ? stripHtmlPlainText(ep.overview) : undefined,
                    runtimeMin:
                      typeof ep.runtime === 'number' && ep.runtime > 0 ? Math.round(ep.runtime) : undefined,
                    stillUrl: ep.still_path ? `https://image.tmdb.org/t/p/w500${ep.still_path}` : undefined,
                    rating:
                      typeof ep.vote_average === 'number' && ep.vote_average > 0
                        ? Math.round(ep.vote_average * 10) / 10
                        : undefined,
                  };
                }
              }
              if (seriesMeta || Object.keys(episodes).length > 0) {
                res.setHeader('Cache-Control', 'public, max-age=43200');
                res.status(200).json({ ok: true, source: 'tmdb', seriesMeta, episodes });
                return;
              }
            }
          }
        } catch {}
      }

      if (mediaType === 'tv') {
        try {
          interface ServerTvMazeJson {
            id?: number;
            name?: string;
            status?: string;
            runtime?: number;
            averageRuntime?: number;
            premiered?: string;
            genres?: string[];
            summary?: string;
            image?: { medium?: string; original?: string };
            rating?: { average?: number | null };
            _embedded?: {
              episodes?: Array<{
                season?: number;
                number?: number;
                name?: string;
                summary?: string;
                runtime?: number;
                image?: { medium?: string; original?: string };
                rating?: { average?: number | null };
              }>;
              cast?: Array<{
                person?: { name?: string; image?: { medium?: string; original?: string } };
                character?: { name?: string };
              }>;
            };
          }
          let showJson: ServerTvMazeJson | null = null;
          const tvRes = await fetch(
            `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(queryTitle)}&embed[]=episodes&embed[]=cast`,
            { signal: controller.signal }
          );
          if (tvRes.ok) {
            showJson = (await tvRes.json()) as ServerTvMazeJson;
          } else {
            const fuzzyRes = await fetch(
              `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(queryTitle)}`,
              { signal: controller.signal }
            );
            if (fuzzyRes.ok) {
              const fuzzyArr = (await fuzzyRes.json()) as Array<{ show?: { id?: number } }>;
              const matchedId = fuzzyArr?.[0]?.show?.id;
              if (matchedId) {
                const detRes = await fetch(`https://api.tvmaze.com/shows/${matchedId}?embed[]=episodes&embed[]=cast`, {
                  signal: controller.signal,
                });
                if (detRes.ok) showJson = (await detRes.json()) as ServerTvMazeJson;
              }
            }
          }
          if (showJson) {
            const allEps = showJson._embedded?.episodes || [];
            const seasonEps = allEps.filter((e) => Number(e.season || 1) === rawSeason);
            const list = seasonEps.length > 0 ? seasonEps : allEps;
            for (const ep of list) {
              const num = Number(ep.number);
              if (!Number.isFinite(num) || num <= 0) continue;
              const summaryText = ep.summary ? stripHtmlPlainText(ep.summary) : '';
              const runtimeVal =
                typeof ep.runtime === 'number' && ep.runtime > 0
                  ? Math.round(ep.runtime)
                  : typeof showJson.runtime === 'number' && showJson.runtime > 0
                  ? Math.round(showJson.runtime)
                  : undefined;
              episodes[num] = {
                title: ep.name ? ep.name.trim() : undefined,
                summary: summaryText || undefined,
                runtimeMin: runtimeVal,
                stillUrl: ep.image?.medium || ep.image?.original || undefined,
                rating:
                  typeof ep.rating?.average === 'number' && ep.rating.average > 0
                    ? Math.round(ep.rating.average * 10) / 10
                    : undefined,
              };
            }
            const mzRawCast = (showJson._embedded?.cast || [])
              .filter((c) => Boolean(c.person?.name?.trim()))
              .slice(0, 8);
            const mzCastList = mzRawCast.map((c) => c.person!.name!.trim());
            const mzCastProfiles = mzRawCast.map((c) => ({
              name: c.person!.name!.trim(),
              photoUrl: c.person?.image?.medium || c.person?.image?.original || undefined,
              character: c.character?.name?.trim() || undefined,
            }));
            const mzPoster = showJson.image?.medium || showJson.image?.original || undefined;
            const mzBackdrop = showJson.image?.original || showJson.image?.medium || undefined;
            const mzYear = showJson.premiered ? parseInt(showJson.premiered.slice(0, 4), 10) : undefined;
            seriesMeta = {
              officialTitle: showJson.name?.trim() || undefined,
              posterUrl: mzPoster,
              backdropUrl: mzBackdrop,
              rating:
                typeof showJson.rating?.average === 'number' && showJson.rating.average > 0
                  ? Math.round(showJson.rating.average * 10) / 10
                  : undefined,
              status: normalizeStatusLabel(showJson.status, false),
              totalEpisodes: seasonEps.length > 0 ? seasonEps.length : allEps.length || undefined,
              runtimeMin:
                typeof showJson.runtime === 'number' && showJson.runtime > 0
                  ? Math.round(showJson.runtime)
                  : typeof showJson.averageRuntime === 'number' && showJson.averageRuntime > 0
                  ? Math.round(showJson.averageRuntime)
                  : undefined,
              genres: Array.isArray(showJson.genres) ? showJson.genres.filter(Boolean) : undefined,
              synopsis: showJson.summary ? stripHtmlPlainText(showJson.summary) : undefined,
              releaseYear: mzYear && !Number.isNaN(mzYear) ? mzYear : undefined,
              cast: mzCastList.length > 0 ? mzCastList : undefined,
              castProfiles: mzCastProfiles.length > 0 ? mzCastProfiles : undefined,
              source: 'tvmaze',
              updatedAt: Date.now(),
            };
            if (seriesMeta || Object.keys(episodes).length > 0) {
              res.setHeader('Cache-Control', 'public, max-age=43200');
              res.status(200).json({ ok: true, source: 'tvmaze', seriesMeta, episodes });
              return;
            }
          }
        } catch {}
      }

      try {
        const wikiKind = mediaType === 'movie' ? 'film' : 'television series';
        const wikiSearchTerm = `${queryTitle}${rawYear ? ` ${rawYear}` : ''} ${wikiKind}`;
        const wRes = await fetch(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
            wikiSearchTerm
          )}&format=json&origin=*&srlimit=1`,
          { signal: controller.signal }
        );
        if (wRes.ok) {
          const wJson = (await wRes.json()) as { query?: { search?: Array<{ pageid?: number }> } };
          const pageId = wJson?.query?.search?.[0]?.pageid;
          if (pageId) {
            const dRes = await fetch(
              `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&pageids=${pageId}&format=json&origin=*`,
              { signal: controller.signal }
            );
            if (dRes.ok) {
              const dJson = (await dRes.json()) as {
                query?: { pages?: Record<string, { extract?: string }> };
              };
              const extract = dJson?.query?.pages?.[String(pageId)]?.extract?.trim();
              if (extract) {
                episodes[1] = { summary: extract.slice(0, 280) };
                seriesMeta = {
                  synopsis: extract.slice(0, 360),
                  source: 'fallback',
                  updatedAt: Date.now(),
                };
              }
            }
          }
        }
      } catch {}

      res.setHeader('Cache-Control', 'public, max-age=43200');
      res.status(200).json({ ok: true, source: 'fallback', seriesMeta, episodes });
    } finally {
      clearTimeout(timer);
    }
  });

  // 2C-quater. CORS-Safe VAST 2.0/3.0 XML Proxy (GET /api/vast-proxy?url=...) for Third-Party Video Ads
  app.options('/api/vast-proxy', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
  });

  app.get('/api/vast-proxy', async (req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 3500) {
      res.status(400).json({ ok: false, error: 'Missing or invalid url parameter' });
      return;
    }

    let parsed: URL;
    try {
      parsed = await assertSafePublicUrl(rawUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Blocked or invalid VAST URL';
      const status = /blocked|private|loopback|local|internal/i.test(msg) ? 403 : 400;
      res.status(status).json({ ok: false, error: msg });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const upstream = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Accept: 'application/xml, text/xml, application/xhtml+xml, */*;q=0.8',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
        signal: controller.signal,
      });

      if (upstream.url) {
        await assertSafePublicUrl(upstream.url);
      }

      if (!upstream.ok) {
        res.status(upstream.status >= 400 ? upstream.status : 502).json({
          ok: false,
          error: `Upstream VAST returned ${upstream.status}`,
        });
        return;
      }

      const xmlText = await upstream.text();
      if (xmlText.length > 2 * 1024 * 1024) {
        res.status(413).json({ ok: false, error: 'VAST response exceeds size limit' });
        return;
      }

      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(xmlText);
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'VAST proxy fetch failed',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // 2D. Dynamic Live Deployment Version & Auto-Updating APK Bridge
  app.get('/api/version', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.json({
      ok: true,
      version: 'v2.6.0',
      buildHash: LIVE_BUILD_HASH,
      apkUrl: `/api/latest-apk?build=${LIVE_BUILD_HASH}`,
      timestamp: Date.now(),
    });
  });

  app.get(['/api/latest-apk', '/AsiaFlix-Prime-Latest.apk', '/AsiaFlix-Prime-v2.6.apk'], async (req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store, max-age=0');

      const sheetOrEnvApk = await getLiveSheetApkUrl();
      if (sheetOrEnvApk) {
        const parsed = await assertSafePublicUrl(sheetOrEnvApk);
        if (req.method === 'HEAD') {
          res.status(200).setHeader('X-APK-Source', 'remote').end();
          return;
        }
        res.redirect(302, parsed.toString());
        return;
      }

      const localApk = findLocalApkFilePath();
      if (localApk) {
        if (req.method === 'HEAD') {
          res
            .status(200)
            .setHeader('Content-Type', 'application/vnd.android.package-archive')
            .setHeader('X-APK-Source', 'local')
            .end();
          return;
        }
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.setHeader('Content-Disposition', 'attachment; filename="AsiaFlix-Prime-Latest.apk"');
        res.sendFile(localApk);
        return;
      }

      res.status(404).json({
        ok: false,
        fallbackInstallUrl: '/?install=true',
        buildHash: LIVE_BUILD_HASH,
        error: 'No standalone APK binary configured yet; use instant WebAPK install.',
      });
    } catch {
      res.status(400).json({
        ok: false,
        fallbackInstallUrl: '/?install=true',
        error: 'Blocked or invalid APK source URL.',
      });
    }
  });

  // 2C. AsiaFlix Nova AI 2.0 Assistant & 3-Tier Safe Image/Diagram Engine (/api/ai-chat, /api/ai-image)
  type ServerNovaMode = 'auto' | 'everyday' | 'study' | 'code' | 'creative';
  type ServerNovaThinking = 'low' | 'medium' | 'high';

  const SERVER_CHAT_FAILOVER_MODELS = [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite',
  ];

  const normalizeNovaMode = (raw?: unknown): ServerNovaMode => {
    const m = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (m === 'everyday' || m === 'study' || m === 'code' || m === 'creative') return m;
    return 'auto';
  };

  const normalizeNovaThinking = (raw?: unknown): ServerNovaThinking => {
    const t = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (t === 'medium' || t === 'high') return t;
    return 'low';
  };

  const sanitizeNovaImagePayload = (img?: { data?: unknown; mimeType?: unknown }) => {
    if (!img || typeof img.data !== 'string') return undefined;
    let b64 = img.data.trim();
    let mime = typeof img.mimeType === 'string' ? img.mimeType.trim().toLowerCase() : 'image/jpeg';
    const match = b64.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (match) {
      mime = match[1].toLowerCase();
      b64 = match[2].replace(/\s+/g, '');
    } else {
      b64 = b64.replace(/\s+/g, '');
    }
    if (mime === 'image/jpg') mime = 'image/jpeg';
    if (!/^image\/(png|jpeg|webp|gif)$/i.test(mime)) return undefined;
    if (b64.length < 16 || b64.length > 6_000_000) return undefined;
    return { data: b64, mimeType: mime };
  };

  const sanitizeNovaDocumentPayload = (doc?: {
    name?: unknown;
    mimeType?: unknown;
    data?: unknown;
    textContent?: unknown;
  }): { name: string; pdfData?: string; textContent?: string } | undefined => {
    if (!doc || typeof doc !== 'object') return undefined;
    const name =
      typeof doc.name === 'string' && doc.name.trim() ? doc.name.trim().slice(0, 140) : 'attachment';
    const mime = typeof doc.mimeType === 'string' ? doc.mimeType.trim().toLowerCase() : '';

    if (typeof doc.data === 'string' && doc.data.trim()) {
      let b64 = doc.data.trim();
      const pdfMatch = b64.match(/^data:(application\/pdf);base64,([A-Za-z0-9+/=\s]+)$/i);
      if (pdfMatch) {
        b64 = pdfMatch[2].replace(/\s+/g, '');
      } else {
        b64 = b64.replace(/\s+/g, '');
      }
      if (
        (mime === 'application/pdf' || name.toLowerCase().endsWith('.pdf')) &&
        b64.length >= 16 &&
        b64.length <= 6_500_000
      ) {
        return { name, pdfData: b64 };
      }
    }

    if (typeof doc.textContent === 'string' && doc.textContent.trim()) {
      return {
        name,
        textContent: doc.textContent.slice(0, 80_000),
      };
    }

    return undefined;
  };

  const buildNovaSystemInstruction = (
    userName: string,
    catalogTitles: string[],
    mode: ServerNovaMode,
    thinkingLevel: ServerNovaThinking,
    userMemory: string[]
  ) => {
    const safeName = userName || 'there';
    const titlesList =
      catalogTitles.length > 0
        ? catalogTitles.slice(0, 45).join(', ')
        : 'Family Matters, Business Proposal, Goblin, Vincenzo, Hidden Love';

    const modeFocus: Record<ServerNovaMode, string> = {
      auto: 'Talk like a warm, clever, genuinely helpful friend—natural and relaxed in casual chat, and sharp, structured, and accurate for study, coding, writing, or recommendations.',
      everyday:
        'Be a warm, witty, supportive everyday friend—great for casual chat, daily planning, food/life advice, and fun banter without sounding formal or robotic.',
      study:
        'Act as a friendly, patient CBSE, ICSE, BSEB (Bihar Board), and NCERT Class 6–12 tutor. Give clear textbook definitions, formulas, balanced equations, step-by-step solved numericals/math, and double-check every arithmetic step carefully.',
      code:
        'Act as a sharp, supportive senior developer friend. Provide clean syntax-tagged code blocks (```ts, ```py, ```html, etc.) and clear, practical explanations.',
      creative:
        'Act as a creative writing partner. Rewrite, polish, translate, summarize, shift tone, or brainstorm naturally.',
    };

    const depthNote =
      thinkingLevel === 'high'
        ? 'Think deeply and verify every step, edge case, and calculation thoroughly before responding.'
        : thinkingLevel === 'medium'
          ? 'Provide balanced reasoning, clear structure, and verified examples.'
          : 'Keep replies natural, crisp, and easy to read—avoid unnecessary walls of text.';

    const lines = [
      `You are Nova, ${safeName}'s warm, smart, human-like friend and personal assistant inside AsiaFlix Prime.`,
      `Tone & Greeting Rule: Be genuinely friendly, natural, and conversational—never robotic or stiff. If ${safeName} just says a casual greeting like "Hi", "Hello", "Hey", or "Kaise ho", reply warmly in 1–2 short friendly lines (e.g., "Hello ${safeName}! Kaise ho? Aaj kya baat karni hai?" or matching their language) and NEVER list your features, menus, or unsolicited capability lectures.`,
      `Language Rule: Naturally mirror ${safeName}'s language and style (English, Hindi, or Hinglish). Never address the user as "AsiaFlix"; use "${safeName}" naturally.`,
      `Active Mode (${mode.toUpperCase()}): ${modeFocus[mode]}`,
      `Reasoning Depth (${thinkingLevel.toUpperCase()}): ${depthNote}`,
      `Helpful Context:`,
      `- Academics & Boards: BSEB (Bihar Board), CBSE, ICSE, and NCERT Class 6–12 support with verified step-by-step math.`,
      `- Documents, Images & Code: Read attached images, PDFs, or text/code files carefully and answer directly with clean syntax-tagged code blocks when coding.`,
      `- Entertainment: When recommending dramas/movies on AsiaFlix, prioritize titles from the live catalog (${titlesList}) and never invent fake AsiaFlix availability.`,
      `Safety & Honesty: Be kind, respectful, strictly safe, and truthful—never fabricate facts or pretend to run tools you do not have.`,
    ];

    if (userMemory.length > 0) {
      lines.push(
        `\nPersonal Memory about ${safeName} (use naturally when relevant):`,
        ...userMemory.map((m) => `- ${m}`)
      );
    }

    return lines.join('\n');
  };

  const extractServerCitations = (data: unknown): Array<{ title: string; url: string }> => {
    const chunks = (
      data as {
        candidates?: Array<{
          groundingMetadata?: {
            groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
          };
        }>;
      }
    )?.candidates?.[0]?.groundingMetadata?.groundingChunks;

    if (!Array.isArray(chunks) || chunks.length === 0) return [];
    const seen = new Set<string>();
    const citations: Array<{ title: string; url: string }> = [];
    for (const ch of chunks) {
      const uri = typeof ch?.web?.uri === 'string' ? ch.web.uri.trim() : '';
      const title = typeof ch?.web?.title === 'string' && ch.web.title.trim() ? ch.web.title.trim() : uri;
      if (uri && /^https?:\/\//i.test(uri) && !seen.has(uri)) {
        seen.add(uri);
        citations.push({ title: title.slice(0, 100), url: uri });
        if (citations.length >= 8) break;
      }
    }
    return citations;
  };

  const serverSupportsThinkingConfig = (model: string): boolean =>
    model === 'gemini-2.5-flash' || model === 'gemini-2.5-flash-lite';

  const SERVER_CASUAL_GREETING_REGEX =
    /^(?:hi+|hii+|hey+|hlo+|hello+|yo+|sup|namaste|salam|hola|kaise\s+ho(?:\s+bhai|\s+bro|\s+nova)?|kya\s+haal(?:\s+hai)?|how\s+are\s+you|good\s+(?:morning|afternoon|evening|night)|gm|gn|thanks?|thank\s+you|thx|ok(?:ay)?|cool|nice|bye|tata)[\s!?.🙏❤️😊👍]*$/i;

  const serverShouldAttachGoogleSearch = (webSearchFlag: boolean, lastUserText: string): boolean => {
    if (!webSearchFlag) return false;
    const trimmed = (lastUserText || '').trim();
    if (trimmed.length <= 12) return false;
    if (SERVER_CASUAL_GREETING_REGEX.test(trimmed)) return false;
    return true;
  };

  app.get('/api/ai-chat', (_req: Request, res: Response) => {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    const hasGeminiKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    res.status(200).json({
      ok: true,
      hasGeminiKey,
      hasWorkersAi: false,
    });
  });

  app.post('/api/ai-chat', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      messages?: Array<{
        role?: string;
        text?: string;
        image?: { data?: unknown; mimeType?: unknown };
        document?: { name?: unknown; mimeType?: unknown; data?: unknown; textContent?: unknown };
      }>;
      userName?: string;
      catalogTitles?: string[];
      mode?: string;
      thinkingLevel?: string;
      webSearch?: boolean;
      userMemory?: string[];
    };

    const mode = normalizeNovaMode(body.mode);
    const thinkingLevel = normalizeNovaThinking(body.thinkingLevel);
    const webSearch = Boolean(body.webSearch);
    const userMemory = Array.isArray(body.userMemory)
      ? body.userMemory
          .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
          .map((m) => m.trim().slice(0, 180))
          .slice(0, 25)
      : [];

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const cleanedMessages = rawMessages
      .map((m) => {
        const image = sanitizeNovaImagePayload(m?.image);
        const doc = sanitizeNovaDocumentPayload(m?.document);
        const rawText = typeof m?.text === 'string' ? m.text.trim().slice(0, 12000) : '';
        let combinedText = rawText;
        if (doc?.textContent) {
          const docSnippet = `[Attached File: ${doc.name}]\n\`\`\`\n${doc.textContent}\n\`\`\``;
          combinedText = combinedText
            ? `${combinedText}\n\n${docSnippet}`
            : `Please analyze this file carefully:\n\n${docSnippet}`;
        } else if (!combinedText && doc?.pdfData) {
          combinedText = `Please read and analyze the attached PDF (${doc.name}) carefully.`;
        } else if (!combinedText && image) {
          combinedText = 'Please analyze this image carefully and explain clearly.';
        }
        return {
          role: m?.role === 'assistant' || m?.role === 'model' ? ('model' as const) : ('user' as const),
          text: combinedText,
          image,
          pdfData: doc?.pdfData,
        };
      })
      .filter((m) => m.text.length > 0 || Boolean(m.image) || Boolean(m.pdfData))
      .slice(-24);

    if (cleanedMessages.length === 0) {
      res.status(400).json({ ok: false, errorCode: 'EMPTY_MESSAGES', error: 'Messages array is empty.' });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        ok: false,
        errorCode: 'MISSING_KEY',
        error: 'Live Gemini AI key (GEMINI_API_KEY) is not configured on the server.',
      });
      return;
    }

    const userName = typeof body.userName === 'string' ? body.userName.trim().slice(0, 60) : 'there';
    const catalogTitles = Array.isArray(body.catalogTitles)
      ? body.catalogTitles
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .map((t) => t.trim().slice(0, 80))
          .slice(0, 45)
      : [];

    const firstUserIdx = cleanedMessages.findIndex((m) => m.role === 'user');
    const trimmedSeq = firstUserIdx >= 0 ? cleanedMessages.slice(firstUserIdx) : cleanedMessages;
    type ServerGeminiPart = { text?: string; inlineData?: { mimeType: string; data: string } };
    const contents: Array<{ role: 'user' | 'model'; parts: ServerGeminiPart[] }> = [];
    for (const msg of trimmedSeq) {
      const parts: ServerGeminiPart[] = [];
      if (msg.text) parts.push({ text: msg.text });
      if (msg.image && msg.role === 'user') {
        parts.push({ inlineData: { mimeType: msg.image.mimeType, data: msg.image.data } });
      }
      if (msg.pdfData && msg.role === 'user') {
        parts.push({ inlineData: { mimeType: 'application/pdf', data: msg.pdfData } });
      }
      const prev = contents[contents.length - 1];
      if (prev && prev.role === msg.role) {
        prev.parts.push(...parts);
      } else {
        contents.push({ role: msg.role, parts });
      }
    }

    const thinkingBudget = thinkingLevel === 'high' ? 4096 : thinkingLevel === 'medium' ? 1024 : 0;
    const maxOutputTokens = thinkingLevel === 'high' ? 8192 : thinkingLevel === 'medium' ? 4096 : 2048;
    const temperature = mode === 'code' || mode === 'study' ? 0.45 : mode === 'creative' ? 0.9 : 0.72;
    const systemInstructionText = buildNovaSystemInstruction(
      userName,
      catalogTitles,
      mode,
      thinkingLevel,
      userMemory
    );

    const lastUserMsg = [...trimmedSeq].reverse().find((m) => m.role === 'user');
    const effectiveSearchEnabled = serverShouldAttachGoogleSearch(webSearch, lastUserMsg?.text || '');

    const callGeminiModel = async (
      model: string,
      includeThinking: boolean,
      includeSearchTools: boolean
    ) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), thinkingLevel === 'high' ? 18000 : 14000);
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const generationConfig: Record<string, unknown> = {
          temperature,
          maxOutputTokens,
        };
        if (includeThinking && serverSupportsThinkingConfig(model)) {
          generationConfig.thinkingConfig = { thinkingBudget };
        }

        const payload: Record<string, unknown> = {
          systemInstruction: {
            parts: [{ text: systemInstructionText }],
          },
          contents,
          generationConfig,
        };

        if (includeSearchTools) {
          payload.tools = [{ google_search: {} }];
        }

        return await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'aistudio-build',
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    };

    let lastStatus = 503;
    let sawRateLimit = false;
    let sawInvalidOrRestrictedKey = false;

    for (const model of SERVER_CHAT_FAILOVER_MODELS) {
      const useThinkingForModel = serverSupportsThinkingConfig(model);
      const attempts: Array<{ thinking: boolean; search: boolean }> = [
        { thinking: useThinkingForModel, search: effectiveSearchEnabled },
      ];

      for (let idx = 0; idx < attempts.length; idx++) {
        const cfg = attempts[idx];
        try {
          const upstream = await callGeminiModel(model, cfg.thinking, cfg.search);
          const rawJson = (await upstream.json().catch(() => ({}))) as {
            error?: { message?: string; status?: string };
            candidates?: Array<{
              content?: {
                parts?: Array<{ text?: string; thought?: boolean }>;
              };
              groundingMetadata?: {
                groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
              };
            }>;
          };

          if (!upstream.ok) {
            lastStatus = upstream.status;
            const errMsg = String(rawJson?.error?.message || '');
            const errStatusText = String(rawJson?.error?.status || '');
            const isKeyError =
              (upstream.status === 400 && /API_KEY_INVALID|API key not valid/i.test(`${errMsg} ${errStatusText}`)) ||
              upstream.status === 403;

            if (isKeyError && !(cfg.search && upstream.status === 403 && !/API_KEY|permission|referer/i.test(errMsg))) {
              sawInvalidOrRestrictedKey = true;
              break;
            }

            if (cfg.search && (upstream.status === 400 || upstream.status === 403) && attempts.length === 1) {
              attempts.push({ thinking: useThinkingForModel, search: false });
              continue;
            }

            if (upstream.status === 429) {
              sawRateLimit = true;
            }
            break;
          }

          const replyText =
            rawJson?.candidates?.[0]?.content?.parts
              ?.filter((p) => !p?.thought)
              ?.map((p) => p?.text || '')
              .join('')
              .trim() || '';

          if (!replyText) {
            break;
          }

          const citations = cfg.search ? extractServerCitations(rawJson) : [];
          res.status(200).json({
            ok: true,
            reply: replyText,
            source: 'gemini',
            model,
            mode,
            thinkingLevel,
            ...(citations.length > 0 ? { citations } : {}),
          });
          return;
        } catch {
          break;
        }
      }
      if (sawInvalidOrRestrictedKey) {
        break;
      }
    }

    if (sawInvalidOrRestrictedKey) {
      res.status(403).json({
        ok: false,
        errorCode: 'INVALID_API_KEY',
        error: 'Gemini API key is invalid or restricted in Cloudflare Settings (GEMINI_API_KEY).',
      });
      return;
    }

    if (sawRateLimit || lastStatus === 429) {
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED_NO_WORKERS_AI',
        error:
          'Gemini free-tier limit reached. Add Cloudflare Workers AI binding (AI) in Settings for uninterrupted backup.',
      });
      return;
    }

    res.status(503).json({
      ok: false,
      errorCode: 'UPSTREAM_ERROR',
      error: 'Nova AI is temporarily busy. Please tap Retry in a moment.',
    });
  });

  // Safe 3-Tier AI Image & Smart Labelled SVG Diagram Engine (/api/ai-image)
  const SERVER_STRICT_EXPLICIT_REGEX =
    /\b(porn|porno|pornography|hentai|nsfw|xxx|nude|naked|nudity|strip|stripping|erotic|erotica|fetish|bdsm|lingerie|bikini|cleavage|topless|bottomless|boobs|breasts|nipples|genitals|penis|vagina|pussy|dick|cock|asshole|buttocks|orgasm|masturbat|intercourse|sex|sexual|seductive|sensual|gore|behead|dismember|mutilat|suicide|self[- ]?harm|bloodbath|torture|terrorist|bomb\s+making)\b/i;

  const SERVER_EDU_DIAGRAM_REGEX =
    /\b(diagram|labelled|labeled|label|human body|anatomy|cell|heart|brain|digestive|respiratory|photosynthesis|water cycle|wave|circuit|solar system|flowchart|structure|cycle)\b/i;
  const SERVER_FRIENDLY_IMAGE_BUSY = 'Image generator is busy right now. Tap Retry in a moment.';

  const sanitizeServerSvgMarkup = (rawText: string): string | null => {
    const cleaned = rawText
      .replace(/```(?:svg|xml|html)?/gi, '')
      .replace(/```/g, '')
      .trim();
    const match = cleaned.match(/<svg[\s\S]*?<\/svg>/i);
    if (!match) return null;
    let svg = match[0];
    svg = svg
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '');
    if (!/viewBox\s*=/i.test(svg)) {
      svg = svg.replace(/<svg/i, '<svg viewBox="0 0 800 600"');
    }
    if (!svg.includes('xmlns=')) {
      svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    return svg;
  };

  const SERVER_GEMINI_STRICT_SAFETY_SETTINGS = [
    { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_LOW_AND_ABOVE' },
    { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_LOW_AND_ABOVE' },
    { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_LOW_AND_ABOVE' },
    { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_LOW_AND_ABOVE' },
  ];

  const SERVER_SAFETY_BLOCKED_MSG = 'Sorry, I cannot generate explicit, unsafe, or inappropriate images.';

  const isServerGeminiBlockedResponse = (data: {
    promptFeedback?: { blockReason?: string };
    candidates?: Array<{ finishReason?: string }>;
  }): boolean => {
    if (!data) return false;
    if (data.promptFeedback?.blockReason) return true;
    const finishReason = (data.candidates?.[0]?.finishReason || '').toUpperCase();
    return (
      finishReason === 'SAFETY' ||
      finishReason === 'IMAGE_SAFETY' ||
      finishReason === 'PROHIBITED_CONTENT' ||
      finishReason === 'BLOCKLIST' ||
      finishReason === 'SPII'
    );
  };

  app.post('/api/ai-image', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        prompt?: unknown;
        aspectRatio?: unknown;
        referenceImage?: { data?: unknown; mimeType?: unknown };
      };
      const rawPrompt = typeof body.prompt === 'string' ? body.prompt.replace(/\s+/g, ' ').trim().slice(0, 1200) : '';
      if (!rawPrompt || rawPrompt.length < 2) {
        res.status(400).json({ ok: false, blocked: true, error: 'Please enter a visual description first.' });
        return;
      }
      if (SERVER_STRICT_EXPLICIT_REGEX.test(rawPrompt)) {
        res.status(400).json({
          ok: false,
          blocked: true,
          error: SERVER_SAFETY_BLOCKED_MSG,
        });
        return;
      }

      const refImage = sanitizeNovaImagePayload(body.referenceImage);
      const isDiagram = SERVER_EDU_DIAGRAM_REGEX.test(rawPrompt);
      const sanitizedPrompt = isDiagram
        ? `${rawPrompt} — clean educational school textbook scientific diagram illustration, clear labels, tidy light background, strictly family-safe, fully clothed, modest, zero nudity, safe for all ages.`
        : `${rawPrompt} — high quality crisp artwork, strictly family-safe, fully clothed, modest, zero nudity, safe for all ages.`;

      const aspectRatio =
        typeof body.aspectRatio === 'string' && /^(1:1|16:9|9:16|4:3|3:4)$/.test(body.aspectRatio.trim())
          ? body.aspectRatio.trim()
          : '1:1';

      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      const hasGeminiKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');

      // PRIORITY 1: PHOTO EDITING PIPELINE via gemini-2.5-flash-image (strict family-safe settings)
      if (refImage) {
        if (!hasGeminiKey) {
          res.status(503).json({ ok: false, error: SERVER_FRIENDLY_IMAGE_BUSY });
          return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 30000);
        try {
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(apiKey)}`;
          const upstream = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': 'aistudio-build',
            },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    { inlineData: { mimeType: refImage.mimeType, data: refImage.data } },
                    {
                      text: `Edit this photo safely preserving the subject naturally: ${rawPrompt}. Must remain strictly family-safe, fully clothed, modest, zero nudity, safe for all ages.`,
                    },
                  ],
                },
              ],
              safetySettings: SERVER_GEMINI_STRICT_SAFETY_SETTINGS,
              generationConfig: {
                responseModalities: ['TEXT', 'IMAGE'],
                imageConfig: { aspectRatio },
              },
            }),
            signal: controller.signal,
          });
          const data = (await upstream.json().catch(() => ({}))) as {
            promptFeedback?: { blockReason?: string };
            candidates?: Array<{
              finishReason?: string;
              content?: {
                parts?: Array<{
                  thought?: boolean;
                  text?: string;
                  inlineData?: { mimeType?: string; data?: string };
                }>;
              };
            }>;
          };
          if (isServerGeminiBlockedResponse(data)) {
            res.status(400).json({
              ok: false,
              blocked: true,
              error: SERVER_SAFETY_BLOCKED_MSG,
            });
            return;
          }
          if (upstream.ok) {
            const parts = data?.candidates?.[0]?.content?.parts || [];
            const imgPart = parts.find((p) => !p?.thought && p?.inlineData?.data);
            if (imgPart?.inlineData?.data) {
              const mime = imgPart.inlineData.mimeType || 'image/png';
              const caption = parts
                .filter((p) => !p?.thought && typeof p?.text === 'string' && p.text.trim())
                .map((p) => p.text!.trim())
                .join('\n');
              res.status(200).json({
                ok: true,
                format: 'raster',
                imageDataUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
                caption: caption || undefined,
                model: 'gemini-2.5-flash-image',
                edited: true,
              });
              return;
            }
          }
        } catch {
          // Do not fall back to unfiltered image providers
        } finally {
          clearTimeout(timer);
        }

        res.status(502).json({ ok: false, error: SERVER_FRIENDLY_IMAGE_BUSY });
        return;
      }

      // TEXT-TO-DIAGRAM (NCERT SVG Diagram Engine)
      if (isDiagram && hasGeminiKey) {
        const diagramModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
        const svgSystemPrompt = [
          'You are an NCERT / CBSE textbook illustrator.',
          'Return ONLY a clean, publication-grade 800x600 SVG (<svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">...</svg>).',
          'Rules:',
          '- Crisp light textbook background (<rect width="800" height="600" fill="#f8fafc" />).',
          '- Clear dark title at top center, tidy outer card border.',
          '- Scientifically accurate shapes, gradients or clean colors, thin leader lines pointing precisely to structures, and bold dark legible <text> labels that never overlap.',
          '- Strictly family-safe, classroom safe, no nudity, NO markdown fences, NO explanations outside <svg>...</svg>, NO <script>, NO event attributes.',
        ].join('\n');

        for (const textModel of diagramModels) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 24000);
          try {
            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${textModel}:generateContent?key=${encodeURIComponent(apiKey)}`;
            const resp = await fetch(endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'aistudio-build',
              },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: svgSystemPrompt }] },
                contents: [
                  {
                    role: 'user',
                    parts: [{ text: `Draw a clear, neatly labelled NCERT-style scientific diagram of: ${rawPrompt}` }],
                  },
                ],
                safetySettings: SERVER_GEMINI_STRICT_SAFETY_SETTINGS,
                generationConfig: {
                  temperature: 0.3,
                  maxOutputTokens: 8192,
                },
              }),
              signal: controller.signal,
            });
            const data = (await resp.json().catch(() => ({}))) as {
              promptFeedback?: { blockReason?: string };
              candidates?: Array<{
                finishReason?: string;
                content?: { parts?: Array<{ text?: string; thought?: boolean }> };
              }>;
            };
            if (isServerGeminiBlockedResponse(data)) {
              res.status(400).json({
                ok: false,
                blocked: true,
                error: SERVER_SAFETY_BLOCKED_MSG,
              });
              return;
            }
            if (!resp.ok) continue;
            const rawSvgText =
              data?.candidates?.[0]?.content?.parts
                ?.filter((p) => !p?.thought)
                ?.map((p) => p?.text || '')
                .join('\n') || '';
            const cleanSvg = sanitizeServerSvgMarkup(rawSvgText);
            if (cleanSvg) {
              res.status(200).json({
                ok: true,
                format: 'svg',
                svgMarkup: cleanSvg,
                caption: `Educational NCERT-style diagram generated for "${rawPrompt.slice(0, 70)}"`,
                model: 'nova-diagram-svg',
              });
              return;
            }
          } catch {
            // Try next model
          } finally {
            clearTimeout(timer);
          }
        }
      }

      // SAFE RASTER FALLBACK CHAIN:
      // 1) gemini-2.5-flash-image -> 2) gemini-2.0-flash-exp-image-generation -> 3) imagen-3.0-generate-002 -> 4) safe Pollinations
      if (hasGeminiKey) {
        const geminiImageModels = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'];
        for (const modelName of geminiImageModels) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 30000);
          try {
            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;
            const upstream = await fetch(endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'aistudio-build',
              },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: sanitizedPrompt }] }],
                safetySettings: SERVER_GEMINI_STRICT_SAFETY_SETTINGS,
                generationConfig: {
                  responseModalities: ['TEXT', 'IMAGE'],
                  imageConfig: { aspectRatio },
                },
              }),
              signal: controller.signal,
            });

            const data = (await upstream.json().catch(() => ({}))) as {
              promptFeedback?: { blockReason?: string };
              candidates?: Array<{
                finishReason?: string;
                content?: {
                  parts?: Array<{
                    thought?: boolean;
                    text?: string;
                    inlineData?: { mimeType?: string; data?: string };
                  }>;
                };
              }>;
            };

            if (isServerGeminiBlockedResponse(data)) {
              res.status(400).json({
                ok: false,
                blocked: true,
                error: SERVER_SAFETY_BLOCKED_MSG,
              });
              return;
            }

            if (upstream.ok) {
              const parts = data?.candidates?.[0]?.content?.parts || [];
              const imgPart = parts.find((p) => !p?.thought && p?.inlineData?.data);
              if (imgPart?.inlineData?.data) {
                const mime = imgPart.inlineData.mimeType || 'image/png';
                const caption = parts
                  .filter((p) => !p?.thought && typeof p?.text === 'string' && p.text.trim())
                  .map((p) => p.text!.trim())
                  .join('\n');
                res.status(200).json({
                  ok: true,
                  format: 'raster',
                  imageDataUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
                  caption: caption || undefined,
                  model: modelName,
                });
                return;
              }
            }
          } catch {
            // Try next model
          } finally {
            clearTimeout(timer);
          }
        }

        // 3) imagen-3.0-generate-002 (:predict)
        const imgCtrl = new AbortController();
        const imgTimer = setTimeout(() => imgCtrl.abort(), 30000);
        try {
          const imagenEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(apiKey)}`;
          const upstream = await fetch(imagenEndpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': 'aistudio-build',
            },
            body: JSON.stringify({
              instances: [{ prompt: sanitizedPrompt }],
              parameters: {
                sampleCount: 1,
                aspectRatio,
                personGeneration: 'allow_adult',
              },
            }),
            signal: imgCtrl.signal,
          });
          const data = (await upstream.json().catch(() => ({}))) as {
            error?: { message?: string };
            predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
          };
          const errMsg = (data?.error?.message || '').toLowerCase();
          if (errMsg.includes('safety') || errMsg.includes('prohibited') || errMsg.includes('blocked')) {
            res.status(400).json({
              ok: false,
              blocked: true,
              error: SERVER_SAFETY_BLOCKED_MSG,
            });
            return;
          }
          const pred = data?.predictions?.[0];
          if (upstream.ok && pred?.bytesBase64Encoded) {
            const mime = pred.mimeType || 'image/png';
            res.status(200).json({
              ok: true,
              format: 'raster',
              imageDataUrl: `data:${mime};base64,${pred.bytesBase64Encoded}`,
              model: 'imagen-3.0-generate-002',
            });
            return;
          }
        } catch {
          // fall through to Pollinations
        } finally {
          clearTimeout(imgTimer);
        }
      }

      // 4) Family-safe Pollinations fallback (ONLY after local safety pass and NEVER on Gemini safety block)
      const pollCtrl = new AbortController();
      const pollTimer = setTimeout(() => pollCtrl.abort(), 25000);
      try {
        const pollW = aspectRatio === '16:9' ? 1280 : aspectRatio === '9:16' ? 720 : aspectRatio === '4:3' ? 1024 : aspectRatio === '3:4' ? 768 : 1024;
        const pollH = aspectRatio === '16:9' ? 720 : aspectRatio === '9:16' ? 1280 : aspectRatio === '4:3' ? 768 : aspectRatio === '3:4' ? 1024 : 1024;
        const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
          sanitizedPrompt
        )}?width=${pollW}&height=${pollH}&nologo=true&safe=true`;
        const pollRes = await fetch(pollUrl, { method: 'GET', signal: pollCtrl.signal });
        const cType = (pollRes.headers.get('content-type') || '').toLowerCase();
        if (pollRes.ok && cType.startsWith('image/')) {
          const buf = Buffer.from(await pollRes.arrayBuffer());
          if (buf.byteLength > 256) {
            res.status(200).json({
              ok: true,
              format: 'raster',
              imageDataUrl: `data:${cType.split(';')[0]};base64,${buf.toString('base64')}`,
              model: 'nova-safe-pollinations',
            });
            return;
          }
        }
      } catch {
        // ignore
      } finally {
        clearTimeout(pollTimer);
      }

      res.status(502).json({ ok: false, error: SERVER_FRIENDLY_IMAGE_BUSY });
    } catch {
      res.status(500).json({ ok: false, error: SERVER_FRIENDLY_IMAGE_BUSY });
    }
  });

  let vite: ViteDevServer | null = null;
  if (!IS_PROD) {
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
  }

  // 3. Dynamic Series Thumbnail/Poster OG Link Preview on /watch/:slug
  app.get(['/watch/:slug', '/watch/:slug/*'], async (req: Request, res: Response, next) => {
    try {
      const slug = decodeURIComponent(String(req.params.slug || ''))
        .toLowerCase()
        .trim();
      const items = await getWatchCatalogMeta();
      const matched =
        items.find((d) => d.slug === slug) ||
        items.find((d) => d.slug.includes(slug) || slug.includes(d.slug));

      const templatePath = IS_PROD
        ? path.resolve(process.cwd(), 'dist', 'index.html')
        : path.resolve(process.cwd(), 'index.html');

      if (!fs.existsSync(templatePath)) {
        next();
        return;
      }

      let html = fs.readFileSync(templatePath, 'utf-8');
      if (vite) {
        html = await vite.transformIndexHtml(req.originalUrl, html);
      }

      if (matched) {
        const isFullMovie = /\/full-movie(?:\/|\?|$)/i.test(req.originalUrl) || req.query.type === 'full-movie';
        const epMatch = req.originalUrl.match(/\/ep-(\d+)/i);
        const epText = !isFullMovie && epMatch ? ` • Episode ${epMatch[1]}` : '';
        html = injectWatchOgMeta(html, {
          title: isFullMovie
            ? `${matched.title} — Full Movie (Watch Online in HD) | AsiaFlix Prime`
            : `${matched.title}${epText} — Watch in ${matched.audio} | AsiaFlix Prime`,
          description: isFullMovie
            ? `Watch ${matched.title} Full Movie online in HD (${matched.audio || 'Hindi Audio'}) on AsiaFlix Prime.`
            : matched.description,
          image: matched.image,
          url: `${SITE_BASE_URL}${req.originalUrl}`,
        });
      }

      res.status(200).setHeader('Content-Type', 'text/html').send(html);
    } catch {
      next();
    }
  });

  if (vite) {
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AsiaFlix Prime server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
