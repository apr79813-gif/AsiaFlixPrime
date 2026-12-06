import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import os from 'node:os';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { WebSocket } from 'ws';
import { createServer as createViteServer, ViteDevServer } from 'vite';

const execFileAsync = promisify(execFile);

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

const ALLOWED_VOICES = new Set([
  'hi-IN-MadhurNeural',
  'hi-IN-SwaraNeural',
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

function synthesizeEdgeNeuralTts(
  text: string,
  voice: string,
  rate: string,
  pitch: string
): Promise<Buffer> {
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

    ws.on('error', (err) => {
      finishError(err instanceof Error ? err : new Error('Edge WS error'));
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

  const collectTelegramTokens = (bodyToken: unknown, preferSupport = false): string[] => {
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
        : ['-1005623977250', envMain];
      rawTargets.push(...(defaults.length > 0 ? defaults : ['-1005623977250', envMain]));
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
    return valid;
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
        lowerChat === 'https://t.me/aisaflixprime' ||
        lowerChat === 'https://t.me/+yjH68lvfrt9hzdvl' ||
        chatId === '9127939787' ||
        chatId === '-1005623977250' ||
        chatId === '-1003730319875'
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
    const update = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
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

    const chatObj = (msg.chat || {}) as Record<string, unknown>;
    const chatType = typeof chatObj.type === 'string' ? chatObj.type : '';
    const chatIdStr = chatObj.id !== undefined ? String(chatObj.id) : '';
    const supportGroupId = (process.env.TELEGRAM_SUPPORT_CHAT_ID || '-1004303101631').trim();
    const tokens = collectTelegramTokens(undefined, true);
    const msgText = typeof msg.text === 'string' ? msg.text.trim() : '';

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

    const fromObj = (msg.from || {}) as Record<string, unknown>;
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
          error: 'Telegram bot token not configured on server. Add TELEGRAM_BOT_TOKEN or TELEGRAM_REQUEST_BOT_TOKEN in server environment variables.',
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
      if (imageBase64 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(imageBase64)) {
        const b64 = imageBase64.split(',')[1] || '';
        imageBin = Buffer.from(b64, 'base64');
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

      const postSingleTarget = async (
        token: string,
        chatId: string
      ): Promise<{ ok: boolean; messageId?: number; error?: string }> => {
        if (imageBin && imageBin.length > 0) {
          try {
            const form = new FormData();
            form.append('chat_id', chatId);
            form.append('photo', new Blob([Uint8Array.from(imageBin)], { type: 'image/png' }), 'asiaflix-stream-poster.png');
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

      const results: Array<{ chatId: string; ok: boolean; messageId?: number; error?: string }> = [];
      for (const chatId of targetChatIds) {
        let outcome: { ok: boolean; messageId?: number; error?: string } = {
          ok: false,
          error: 'All configured bot tokens failed for target.',
        };
        for (const token of candidateTokens) {
          const attempt = await postSingleTarget(token, chatId);
          outcome = attempt;
          if (attempt.ok) break;
        }
        results.push({ chatId, ...outcome });
      }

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
        const targetChatId = rawChat || (envArchive && isValidChatIdFormat(envArchive) ? envArchive : '') || envStream || '-1005623977250';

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

  // 0. Server-side Subtitle / Caption Translation Proxy (/api/translate — supports GET & POST)
  const handleTranslate = async (text: string, targetLang: string, res: Response) => {
    try {
      if (!text || !targetLang) {
        res.status(400).json({ error: 'Missing text or targetLang' });
        return;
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
      res.json({ ok: true, translatedText });
    } catch {
      res.status(500).json({ error: 'Translate proxy failed' });
    }
  };

  app.get('/api/translate', async (req: Request, res: Response) => {
    const text = typeof req.query.text === 'string' ? req.query.text : '';
    const targetLang = typeof req.query.targetLang === 'string' ? req.query.targetLang.trim() : '';
    await handleTranslate(text, targetLang, res);
  });

  app.post('/api/translate', async (req: Request, res: Response) => {
    const body = req.body || {};
    const text = typeof body.text === 'string' ? body.text : '';
    const targetLang = typeof body.targetLang === 'string' ? body.targetLang.trim() : '';
    await handleTranslate(text, targetLang, res);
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
          error: 'Telegram bot token not configured on server. Add TELEGRAM_BOT_TOKEN or TELEGRAM_REQUEST_BOT_TOKEN in server environment variables.',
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
          : 'hi-IN-SwaraNeural';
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
      if (!forceGtx) {
        try {
          audioBuffer = await synthesizeEdgeNeuralTts(cleanText, requestedVoice, rate, pitch);
          ttsProvider = 'edge';
        } catch {
          audioBuffer = null;
        }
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
      res.setHeader('Access-Control-Expose-Headers', 'X-TTS-Provider');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(audioBuffer);
    } catch {
      res.status(500).json({ error: 'Internal TTS error' });
    }
  });

  // 1B. Direct GET Neural TTS Endpoint (hi-IN-MadhurNeural / hi-IN-SwaraNeural + X-TTS-Provider header)
  app.get('/api/neural-tts', async (req: Request, res: Response) => {
    try {
      const rawText = typeof req.query.text === 'string' ? req.query.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'Missing text' });
        return;
      }
      const cleanText = rawText
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 600);
      const gender = typeof req.query.gender === 'string' && req.query.gender.toLowerCase() === 'male' ? 'male' : 'female';
      const lang = typeof req.query.lang === 'string' && req.query.lang.trim() ? req.query.lang.trim() : 'hi';
      const baseLang = lang.split('-')[0].toLowerCase();
      const requestedVoice = typeof req.query.voice === 'string' ? req.query.voice.trim() : '';
      const forceGtx =
        typeof req.query.provider === 'string' && req.query.provider.trim().toLowerCase() === 'gtx';

      let voice =
        requestedVoice && ALLOWED_VOICES.has(requestedVoice)
          ? requestedVoice
          : gender === 'male'
            ? 'hi-IN-MadhurNeural'
            : 'hi-IN-SwaraNeural';
      if (!requestedVoice || !ALLOWED_VOICES.has(requestedVoice)) {
        if (baseLang === 'en') voice = gender === 'male' ? 'en-IN-PrabhatNeural' : 'en-IN-NeerjaNeural';
        else if (baseLang === 'ko') voice = gender === 'male' ? 'ko-KR-InJoonNeural' : 'ko-KR-SunHiNeural';
        else if (baseLang === 'ur') voice = gender === 'male' ? 'ur-IN-SalmanNeural' : 'ur-PK-UzmaNeural';
        else if (baseLang === 'bn') voice = gender === 'male' ? 'bn-IN-BashkarNeural' : 'bn-IN-TanishaaNeural';
        else if (baseLang === 'ta') voice = gender === 'male' ? 'ta-IN-ValluvarNeural' : 'ta-IN-PallaviNeural';
        else if (baseLang === 'te') voice = gender === 'male' ? 'te-IN-MohanNeural' : 'te-IN-ShrutiNeural';
        else if (baseLang === 'mr') voice = gender === 'male' ? 'mr-IN-ManoharNeural' : 'mr-IN-AarohiNeural';
        else if (baseLang === 'mai' || baseLang === 'bho' || baseLang === 'hinglish')
          voice = gender === 'male' ? 'hi-IN-MadhurNeural' : 'hi-IN-SwaraNeural';
        else if (baseLang === 'ja') voice = gender === 'male' ? 'ja-JP-KeitaNeural' : 'ja-JP-NanamiNeural';
        else if (baseLang === 'zh') voice = gender === 'male' ? 'zh-CN-YunxiNeural' : 'zh-CN-XiaoxiaoNeural';
      }

      const rate = clampPercentDelta(req.query.rate, '+0%');
      const pitch = clampPitchHz(req.query.pitch, gender === 'male' ? '-8Hz' : '+6Hz');

      let audioBuffer: Buffer | null = null;
      let ttsProvider: 'edge' | 'gtx' = 'edge';
      if (!forceGtx) {
        try {
          audioBuffer = await synthesizeEdgeNeuralTts(cleanText, voice, rate, pitch);
          ttsProvider = 'edge';
        } catch {
          audioBuffer = null;
        }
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
      res.setHeader('Access-Control-Expose-Headers', 'X-TTS-Provider');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(audioBuffer);
    } catch {
      res.status(500).json({ error: 'Internal TTS error' });
    }
  });

  // 2. SSRF-safe CORS Image Proxy for HTML5 Canvas Branded Telegram Banner generation
  app.get('/api/image-proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 1000) {
      res.status(400).send('Invalid url');
      return;
    }

    try {
      const parsed = await assertSafePublicUrl(rawUrl);
      const upstream = await fetch(parsed.toString(), {
        headers: {
          'User-Agent': 'AsiaFlixPrimeBot/1.0',
          Accept: 'image/*,*/*;q=0.8',
        },
      });
      if (!upstream.ok) {
        res.status(upstream.status).send('Upstream image failed');
        return;
      }
      const ct = upstream.headers.get('content-type') || '';
      if (!ct.toLowerCase().startsWith('image/')) {
        res.status(415).send('Non-image content');
        return;
      }
      const len = Number(upstream.headers.get('content-length') || 0);
      if (len > 8 * 1024 * 1024) {
        res.status(413).send('Image too large');
        return;
      }
      const arr = await upstream.arrayBuffer();
      if (arr.byteLength > 8 * 1024 * 1024) {
        res.status(413).send('Image too large');
        return;
      }
      res.setHeader('Content-Type', ct);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(Buffer.from(arr));
    } catch {
      res.status(400).send('Blocked or unreachable image URL');
    }
  });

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

  const buildVideoProxyUrl = (targetUrl: string, ckToken: string, ref?: string): string => {
    const qs = new URLSearchParams();
    qs.set('url', targetUrl);
    if (ckToken) qs.set('ck', ckToken);
    if (ref) qs.set('ref', ref);
    return `/api/okru-proxy?${qs.toString()}`;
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

  app.get('/api/okru-stream', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      const rawId = typeof req.query.id === 'string' ? req.query.id.trim() : '';

      const cacheKey = rawId || rawUrl;
      if (cacheKey) {
        const hit = okruExtractionCache.get(cacheKey);
        if (hit && hit.expiresAt > Date.now()) {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Cache-Control', 'public, max-age=300');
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
        const embedUrl = `https://ok.ru/videoembed/${okId}`;
        const upstream = await fetch(embedUrl, {
          headers: {
            'User-Agent': OKRU_DESKTOP_UA,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            Referer: 'https://ok.ru/',
          },
        });
        if (!upstream.ok) {
          res.status(502).json({ ok: false, error: `OK.ru returned status ${upstream.status}` });
          return;
        }
        const cookieStr = collectCookiePairsFromHeaders(upstream.headers);
        const ckToken = cookieStr ? Buffer.from(cookieStr, 'utf8').toString('base64url') : '';
        const html = await upstream.text();
        const optMatch = html.match(/data-options="([^"]+)"/i) || html.match(/data-options='([^']+)'/i);
        if (!optMatch) {
          res.status(404).json({ ok: false, error: 'OK.ru player metadata not found' });
          return;
        }
        const optionsObj = JSON.parse(decodeEntities(optMatch[1])) as Record<string, unknown>;
        const flashvars = (optionsObj.flashvars as Record<string, unknown> | undefined) || {};
        let metadata: Record<string, unknown> | null = null;
        if (typeof flashvars.metadata === 'string' && flashvars.metadata.trim()) {
          metadata = JSON.parse(flashvars.metadata) as Record<string, unknown>;
        } else if (flashvars.metadata && typeof flashvars.metadata === 'object') {
          metadata = flashvars.metadata as Record<string, unknown>;
        }
        if (!metadata && typeof flashvars.metadataUrl === 'string' && flashvars.metadataUrl.startsWith('http')) {
          const metaResp = await fetch(flashvars.metadataUrl, {
            method: 'POST',
            headers: {
              'User-Agent': OKRU_DESKTOP_UA,
              Referer: embedUrl,
              ...(cookieStr ? { Cookie: cookieStr } : {}),
            },
          });
          if (metaResp.ok) {
            metadata = (await metaResp.json()) as Record<string, unknown>;
          }
        }
        if (!metadata) {
          res.status(404).json({ ok: false, error: 'OK.ru flashvars metadata unavailable' });
          return;
        }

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
          streams.push({
            quality: mapped.quality,
            label: mapped.label,
            height: mapped.height,
            mbPerMin: mapped.mbPerMin,
            url: u,
            proxiedUrl: buildVideoProxyUrl(u, ckToken, 'https://ok.ru/'),
          });
        }
        streams.sort((a, b) => b.height - a.height);

        if (streams.length === 0 && !hlsManifestUrl) {
          res.status(404).json({ ok: false, error: 'No playable MP4 or HLS stream found on OK.ru' });
          return;
        }

        const movieObj = (metadata.movie as Record<string, unknown> | undefined) || {};
        const payload = {
          ok: true,
          provider: 'okru',
          id: okId,
          title: typeof movieObj.title === 'string' ? movieObj.title : '',
          hlsUrl: hlsManifestUrl || undefined,
          proxiedHlsUrl: hlsManifestUrl ? buildVideoProxyUrl(hlsManifestUrl, ckToken, 'https://ok.ru/') : undefined,
          streams,
        };
        if (cacheKey) {
          okruExtractionCache.set(cacheKey, { expiresAt: Date.now() + 300_000, payload });
        }
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.json(payload);
        return;
      }

      const vkMatch = rawUrl.match(/(?:vk\.com|vkvideo\.ru)\/video(-?\d+)_(\d+)/i);
      if (vkMatch) {
        const embedUrl = `https://vk.com/video_ext.php?oid=${vkMatch[1]}&id=${vkMatch[2]}&hd=2`;
        const upstream = await fetch(embedUrl, {
          headers: {
            'User-Agent': OKRU_DESKTOP_UA,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            Referer: 'https://vk.com/',
          },
        });
        if (!upstream.ok) {
          res.status(502).json({ ok: false, error: `VK returned status ${upstream.status}` });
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
              streams.push({
                quality: qp.quality,
                label: qp.label,
                height: qp.height,
                url: cleanUrl,
                proxiedUrl: buildVideoProxyUrl(cleanUrl, ckToken, 'https://vk.com/'),
              });
            }
          }
        }
        const hlsMatch =
          html.match(/"hls(?:_ondemand)?"\s*:\s*"([^"]+\.m3u8[^"]*)"/i) ||
          html.match(/"hls_live"\s*:\s*"([^"]+\.m3u8[^"]*)"/i);
        const hlsUrl = hlsMatch?.[1] ? hlsMatch[1].replace(/\\\//g, '/').replace(/\\u0026/g, '&') : '';

        if (streams.length === 0 && !hlsUrl) {
          res.status(404).json({ ok: false, error: 'No direct MP4/HLS streams exposed on VK' });
          return;
        }
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.json({
          ok: true,
          provider: 'vk',
          id: `${vkMatch[1]}_${vkMatch[2]}`,
          hlsUrl: hlsUrl || undefined,
          proxiedHlsUrl: hlsUrl ? buildVideoProxyUrl(hlsUrl, ckToken, 'https://vk.com/') : undefined,
          streams,
        });
        return;
      }

      res.status(400).json({ ok: false, error: 'Unsupported OK.ru or VK video URL' });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Extractor error' });
    }
  });

  const resolveSafeRedirectTarget = async (
    rawUrl: string,
    baseHeaders: Record<string, string>
  ): Promise<string> => {
    let current = (await assertSafePublicUrl(rawUrl)).toString();
    for (let hop = 0; hop < 5; hop++) {
      const probe = await fetch(current, {
        method: 'HEAD',
        headers: baseHeaders,
        redirect: 'manual',
      }).catch(() => null);
      if (!probe) break;
      if (probe.status >= 300 && probe.status < 400) {
        const loc = probe.headers.get('location');
        if (!loc) break;
        const resolved = new URL(loc, current).toString();
        current = (await assertSafePublicUrl(resolved)).toString();
        continue;
      }
      break;
    }
    return current;
  };

  const resolveTelegramTokenAndPath = async (
    tgFileId: string
  ): Promise<{ ok: boolean; fileUrl: string; filePath: string; error: string; status: number }> => {
    if (!/^[A-Za-z0-9_-]{10,220}$/.test(tgFileId)) {
      return { ok: false, fileUrl: '', filePath: '', error: 'Invalid tg_file_id', status: 400 };
    }
    const tokens = collectTelegramTokens(undefined, false);
    if (tokens.length === 0) {
      return { ok: false, fileUrl: '', filePath: '', error: 'Telegram bot token not configured on server', status: 500 };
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
      return { ok: false, fileUrl: '', filePath: '', error: errMsg, status: 404 };
    }
    const fileUrl = `https://api.telegram.org/file/bot${resolvedToken}/${resolvedPath.replace(/^\/+/, '')}`;
    return { ok: true, fileUrl, filePath: resolvedPath, error: '', status: 200 };
  };

  const resolveChannelTelescopeUrlNode = async (channelUser: string, msgId: number): Promise<string> => {
    if (!/^[A-Za-z0-9_]{3,64}$/.test(channelUser) || !Number.isFinite(msgId) || msgId <= 0) return '';
    try {
      const pageCandidates = [
        `https://t.me/${encodeURIComponent(channelUser)}/${encodeURIComponent(String(msgId))}?embed=1`,
        `https://t.me/s/${encodeURIComponent(channelUser)}/${encodeURIComponent(String(msgId))}`,
      ];
      for (const pageUrl of pageCandidates) {
        const resp = await fetch(pageUrl, {
          headers: { 'User-Agent': OKRU_DESKTOP_UA, Accept: 'text/html,application/xhtml+xml' },
          redirect: 'follow',
        });
        if (!resp.ok) continue;
        const html = await resp.text();
        const m =
          html.match(/<(?:video|source)\b[^>]*\bsrc=["']([^"']+)["']/i) ||
          html.match(/https?:(?:\\\/\\\/|\/\/)[a-zA-Z0-9.-]*telesco\.pe(?:\\\/|\/)file(?:\\\/|\/)[^"'\s<>\\]+/i) ||
          html.match(/https?:(?:\\\/\\\/|\/\/)[a-zA-Z0-9.-]*(?:cdn-telegram\.org|telegram-cdn\.org)(?:\\\/|\/)[^"'\s<>\\]+\.(?:mp4|m4v|webm)[^"'\s<>\\]*/i);
        const raw = (m?.[1] || m?.[0] || '').replace(/\\\//g, '/').replace(/&amp;/g, '&').trim();
        if (raw && /^https:\/\//i.test(raw)) {
          await assertSafePublicUrl(raw);
          return raw;
        }
      }
    } catch {
      // ignore
    }
    return '';
  };

  const resolveVcodeToMediaUrlNode = async (
    vcodeParam: string
  ): Promise<{ ok: boolean; fileUrl: string; filePath: string; error: string; status: number }> => {
    if (!vcodeParam.startsWith('AFP_') || vcodeParam.length > 1024) {
      return { ok: false, fileUrl: '', filePath: '', error: 'Invalid vcode', status: 400 };
    }
    try {
      const jsonStr = Buffer.from(vcodeParam.slice(4), 'base64url').toString('utf8');
      const payload = JSON.parse(jsonStr) as { f?: unknown; c?: unknown; m?: unknown; s?: unknown };
      const fileId = typeof payload?.f === 'string' ? payload.f.trim() : '';
      const channelUser = typeof payload?.c === 'string' ? payload.c.replace(/^@/, '').trim() : '';
      const msgId = typeof payload?.m === 'number' ? payload.m : Number(payload?.m || 0);
      const fileSize = typeof payload?.s === 'number' ? payload.s : Number(payload?.s || 0);
      const isOver20Mb = Number.isFinite(fileSize) && fileSize > 20 * 1024 * 1024;

      if (isOver20Mb && channelUser && Number.isFinite(msgId) && msgId > 0) {
        const cdn = await resolveChannelTelescopeUrlNode(channelUser, msgId);
        if (cdn) return { ok: true, fileUrl: cdn, filePath: cdn, error: '', status: 200 };
      }
      if (fileId && (!isOver20Mb || !(channelUser && msgId > 0))) {
        const tgRes = await resolveTelegramTokenAndPath(fileId);
        if (tgRes.ok) return tgRes;
      }
      if (channelUser && Number.isFinite(msgId) && msgId > 0) {
        const cdn = await resolveChannelTelescopeUrlNode(channelUser, msgId);
        if (cdn) return { ok: true, fileUrl: cdn, filePath: cdn, error: '', status: 200 };
      }
      return { ok: false, fileUrl: '', filePath: '', error: 'Vault media stream unavailable', status: 404 };
    } catch {
      return { ok: false, fileUrl: '', filePath: '', error: 'Malformed vcode payload', status: 400 };
    }
  };

  interface FfprobeAudioStreamInfo {
    index: number;
    trackNumber: number;
    streamIndex: number;
    codec: string;
    channels: number;
    channelLayout: string;
    language: string;
    title: string;
    label: string;
    isHindi: boolean;
  }

  const FFPROBE_FRIENDLY_LANGS: Record<string, string> = {
    hi: 'Hindi',
    hin: 'Hindi',
    ind: 'Hindi',
    hindi: 'Hindi',
    ko: 'Korean',
    kor: 'Korean',
    ja: 'Japanese',
    jpn: 'Japanese',
    zh: 'Chinese',
    chi: 'Chinese',
    zho: 'Chinese',
    cmn: 'Chinese',
    en: 'English',
    eng: 'English',
    ta: 'Tamil',
    tam: 'Tamil',
    te: 'Telugu',
    tel: 'Telugu',
    th: 'Thai',
    tha: 'Thai',
    ml: 'Malayalam',
    mal: 'Malayalam',
    mr: 'Marathi',
    mar: 'Marathi',
    bn: 'Bengali',
    ben: 'Bengali',
    es: 'Spanish',
    spa: 'Spanish',
  };

  const isHindiStreamMeta = (lang: string, title: string): boolean =>
    /^(hi|hin|hindi|ind)$/i.test(lang.trim()) ||
    /(hindi|hin|हिंदी|हिन्दी|hinglish)/i.test(title.trim());

  const formatAudioStreamLabel = (lang: string, rawTitle: string, channels: number, idx: number): string => {
    const cleanLang = (lang || '').trim().toLowerCase();
    const friendly = FFPROBE_FRIENDLY_LANGS[cleanLang] || '';
    const cleanedTitle = (rawTitle || '')
      .replace(/^(SoundHandler|AudioHandler|VideoHandler|ISO Media.*|GPAC.*|Bento4.*)$/i, '')
      .trim();
    const chTag = channels === 1 ? 'Mono' : channels >= 6 ? '5.1' : 'Stereo';
    if (cleanedTitle && !/^track\s*\d+$/i.test(cleanedTitle)) {
      if (friendly && !cleanedTitle.toLowerCase().includes(friendly.toLowerCase())) {
        return `${friendly} (${cleanedTitle})`;
      }
      return cleanedTitle;
    }
    if (friendly) return `${friendly} (${chTag})`;
    if (cleanLang && cleanLang !== 'und') return `${cleanLang.toUpperCase()} (${chTag})`;
    return `Audio Track ${idx + 1} (${chTag})`;
  };

  const probeMediaWithFfprobe = async (
    targetInput: string,
    headerLines: string[] = []
  ): Promise<{ hasVideo: boolean; audioStreams: FfprobeAudioStreamInfo[] }> => {
    const args = ['-v', 'quiet', '-print_format', 'json', '-show_streams'];
    if (headerLines.length > 0 && /^https?:\/\//i.test(targetInput)) {
      args.push('-headers', `${headerLines.join('\r\n')}\r\n`);
    }
    args.push(targetInput);

    const { stdout } = await execFileAsync('ffprobe', args, {
      timeout: 20000,
      maxBuffer: 4 * 1024 * 1024,
    });
    const parsed = JSON.parse(stdout || '{}') as {
      streams?: Array<{
        index?: number;
        codec_type?: string;
        codec_name?: string;
        channels?: number;
        channel_layout?: string;
        disposition?: { attached_pic?: number };
        tags?: { language?: string; title?: string; handler_name?: string };
      }>;
    };
    const allStreams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const hasVideo = allStreams.some(
      (s) => s.codec_type === 'video' && Number(s.disposition?.attached_pic || 0) !== 1
    );
    const rawAudio = allStreams.filter((s) => s.codec_type === 'audio');
    const audioStreams: FfprobeAudioStreamInfo[] = rawAudio.map((s, idx) => {
      const lang = (s.tags?.language || 'und').trim().toLowerCase() || 'und';
      const rawTitle = (s.tags?.title || s.tags?.handler_name || '').trim();
      const channels = Number(s.channels || 2) || 2;
      const layout =
        (s.channel_layout || '').trim() ||
        (channels === 1 ? 'mono' : channels >= 6 ? '5.1' : 'stereo');
      const label = formatAudioStreamLabel(lang, rawTitle, channels, idx);
      return {
        index: idx,
        trackNumber: idx + 1,
        streamIndex: typeof s.index === 'number' ? s.index : idx,
        codec: (s.codec_name || 'aac').toLowerCase(),
        channels,
        channelLayout: layout,
        language: lang,
        title: rawTitle,
        label,
        isHindi: isHindiStreamMeta(lang, `${rawTitle} ${label}`),
      };
    });
    return { hasVideo, audioStreams };
  };

  const selectTargetHindiAudioIndex = (
    audioStreams: FfprobeAudioStreamInfo[],
    requestedParam: string
  ): number => {
    if (audioStreams.length === 0) return 0;
    const trimmed = requestedParam.trim().toLowerCase();
    if (/^\d+$/.test(trimmed)) {
      const n = parseInt(trimmed, 10);
      if (n >= 0 && n < audioStreams.length) return n;
    }
    const hiIdx = audioStreams.findIndex((s) => s.isHindi);
    if (hiIdx >= 0) return hiIdx;
    if (audioStreams.length >= 2) {
      const firstIsForeign =
        /^(kor|ko|eng|en|jpn|ja|chi|zho|zh|tha|th)$/i.test(audioStreams[0].language) ||
        /(korean|english|japanese|chinese|mandarin|thai|original)/i.test(audioStreams[0].title);
      if (firstIsForeign) return 1;
    }
    return 0;
  };

  const streamIsolatedTrackViaFfmpeg = (
    req: Request,
    res: Response,
    safeTargetUrl: string,
    headerLines: string[],
    audioStreams: FfprobeAudioStreamInfo[],
    hasVideo: boolean,
    targetTrackIdx: number,
    mode: 'audio' | 'video'
  ): void => {
    const chosen = audioStreams[targetTrackIdx] || audioStreams[0];
    const codec = (chosen?.codec || 'aac').toLowerCase();
    const args: string[] = ['-hide_banner', '-loglevel', 'error'];
    if (headerLines.length > 0 && /^https?:\/\//i.test(safeTargetUrl)) {
      args.push('-headers', `${headerLines.join('\r\n')}\r\n`);
    }
    args.push('-i', safeTargetUrl);

    let outContentType = 'audio/mp4';
    if (mode === 'video' && hasVideo) {
      const canCopyAudio = codec === 'aac' || codec === 'mp3' || codec === 'alac';
      args.push(
        '-map',
        '0:v:0',
        '-map',
        `0:a:${targetTrackIdx}`,
        '-c:v',
        'copy',
        ...(canCopyAudio ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k']),
        '-f',
        'mp4',
        '-movflags',
        'frag_keyframe+empty_moov+default_base_moof',
        'pipe:1'
      );
      outContentType = 'video/mp4';
    } else {
      args.push('-vn', '-map', `0:a:${targetTrackIdx}`);
      if (codec === 'mp3') {
        args.push('-c:a', 'copy', '-f', 'mp3', 'pipe:1');
        outContentType = 'audio/mpeg';
      } else if (codec === 'aac' || codec === 'alac') {
        args.push(
          '-c:a',
          'copy',
          '-f',
          'mp4',
          '-movflags',
          'frag_keyframe+empty_moov+default_base_moof',
          'pipe:1'
        );
        outContentType = 'audio/mp4';
      } else {
        args.push(
          '-c:a',
          'aac',
          '-b:a',
          '192k',
          '-f',
          'mp4',
          '-movflags',
          'frag_keyframe+empty_moov+default_base_moof',
          'pipe:1'
        );
        outContentType = 'audio/mp4';
      }
    }

    res.status(200);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
    res.setHeader('Content-Type', outContentType);
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Cache-Control', 'private, max-age=180');

    const child = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'], shell: false });
    let stderrBuf = '';
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderrBuf.length < 2048) stderrBuf += chunk.toString('utf8');
    });
    child.on('error', () => {
      if (!res.headersSent) res.status(500).send('FFmpeg process failed');
      else res.end();
    });
    child.stdout.on('data', (chunk: Buffer) => {
      if (!res.writableEnded) res.write(chunk);
    });
    child.on('close', (code) => {
      if (code !== 0 && !res.headersSent) {
        res.status(502).send(stderrBuf || 'FFmpeg audio isolation failed');
      } else if (!res.writableEnded) {
        res.end();
      }
    });
    req.on('close', () => {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
    });
  };

  // 2B-1. Automatic Server Stream Remuxer (/api/extract-audio-track?url=...&track=1)
  app.get('/api/extract-audio-track', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      const tgFileId = typeof req.query.tg_file_id === 'string' ? req.query.tg_file_id.trim() : '';
      const vcode = typeof req.query.vcode === 'string' ? req.query.vcode.trim() : '';
      const trackParam = typeof req.query.track === 'string' ? req.query.track.trim() : 'auto';
      const modeParam = typeof req.query.mode === 'string' && req.query.mode.trim().toLowerCase() === 'video' ? 'video' : 'audio';
      const probeOnly = req.query.probe === '1' || req.query.probe_tracks === '1';
      const ckToken = typeof req.query.ck === 'string' ? req.query.ck.trim() : '';
      const refParam = typeof req.query.ref === 'string' && req.query.ref.trim() ? req.query.ref.trim() : '';

      let resolvedMediaUrl = '';
      const headerLines: string[] = [`User-Agent: ${OKRU_DESKTOP_UA}`];

      if (vcode) {
        const vr = await resolveVcodeToMediaUrlNode(vcode);
        if (!vr.ok) {
          res.status(vr.status).json({ ok: false, error: vr.error });
          return;
        }
        resolvedMediaUrl = vr.fileUrl;
      } else if (tgFileId) {
        const tr = await resolveTelegramTokenAndPath(tgFileId);
        if (!tr.ok) {
          res.status(tr.status).json({ ok: false, error: tr.error });
          return;
        }
        resolvedMediaUrl = tr.fileUrl;
      } else if (rawUrl && rawUrl.length <= 2500) {
        const fetchHdrs: Record<string, string> = { 'User-Agent': OKRU_DESKTOP_UA, Accept: '*/*' };
        if (refParam) {
          fetchHdrs.Referer = refParam;
          headerLines.push(`Referer: ${refParam}`);
        }
        if (ckToken) {
          try {
            const ck = Buffer.from(ckToken, 'base64url').toString('utf8');
            if (ck) {
              fetchHdrs.Cookie = ck;
              headerLines.push(`Cookie: ${ck}`);
            }
          } catch {
            // ignore
          }
        }
        resolvedMediaUrl = await resolveSafeRedirectTarget(rawUrl, fetchHdrs);
      } else {
        res.status(400).json({ ok: false, error: 'Provide url, tg_file_id, or vcode.' });
        return;
      }

      const probed = await probeMediaWithFfprobe(resolvedMediaUrl, headerLines);
      const targetIdx = selectTargetHindiAudioIndex(probed.audioStreams, trackParam);

      if (probeOnly) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'private, max-age=180');
        res.json({
          ok: true,
          hasVideo: probed.hasVideo,
          detectedAudioTracks: probed.audioStreams,
          recommendedTrack: targetIdx,
        });
        return;
      }

      if (probed.audioStreams.length === 0) {
        res.status(404).json({ ok: false, error: 'No audio streams found in source media.' });
        return;
      }

      streamIsolatedTrackViaFfmpeg(
        req,
        res,
        resolvedMediaUrl,
        headerLines,
        probed.audioStreams,
        probed.hasVideo,
        targetIdx,
        modeParam
      );
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Track extraction failed.' });
      }
    }
  });

  // 2B-2. Admin File Upload Hindi Track Remuxer (/api/remux-hindi-only)
  app.post('/api/remux-hindi-only', async (req: Request, res: Response) => {
    const tmpBase = path.resolve(os.tmpdir());
    const jobId = `afp-remux-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const rawExtMatch = (typeof req.query.fileName === 'string' ? req.query.fileName : '').match(/\.(mp4|mkv|webm|mov|m4a|mp3|aac|ogg|wav|ts)$/i);
    const inExt = rawExtMatch ? `.${rawExtMatch[1].toLowerCase()}` : '.mkv';
    const inPath = path.resolve(tmpBase, `${jobId}-in${inExt}`);
    let outPath = '';

    const cleanupFiles = () => {
      for (const p of [inPath, outPath]) {
        if (p && p.startsWith(tmpBase + path.sep) && fs.existsSync(p)) {
          try {
            fs.unlinkSync(p);
          } catch {
            // ignore
          }
        }
      }
    };

    try {
      if (!inPath.startsWith(tmpBase + path.sep)) {
        res.status(400).json({ ok: false, error: 'Invalid temp file path.' });
        return;
      }

      const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
      let totalBytes = 0;
      await new Promise<void>((resolve, reject) => {
        const ws = fs.createWriteStream(inPath);
        req.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_UPLOAD_BYTES) {
            req.destroy();
            ws.destroy();
            reject(new Error('Uploaded file exceeds 500 MB limit.'));
            return;
          }
          if (!ws.write(chunk)) {
            req.pause();
            ws.once('drain', () => req.resume());
          }
        });
        req.on('end', () => ws.end(() => resolve()));
        req.on('error', (err) => {
          ws.destroy();
          reject(err);
        });
        ws.on('error', reject);
      });

      if (totalBytes === 0) {
        res.status(400).json({ ok: false, error: 'Empty media upload.' });
        return;
      }

      const action = typeof req.query.action === 'string' && req.query.action.trim().toLowerCase() === 'probe' ? 'probe' : 'extract';
      const trackParam = typeof req.query.track === 'string' ? req.query.track.trim() : 'auto';
      const uploadToBot = req.query.uploadToBot === '1' || req.query.uploadToBot === 'true';
      const outFormat = typeof req.query.format === 'string' && req.query.format.trim().toLowerCase() === 'mp3' ? 'mp3' : 'm4a';
      const baseFileName = (typeof req.query.fileName === 'string' && req.query.fileName.trim() ? req.query.fileName.trim() : 'hindi-dub')
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 64);
      const title = typeof req.query.title === 'string' && req.query.title.trim() ? req.query.title.trim() : 'AsiaFlix Pure Hindi Track';
      const performer = typeof req.query.performer === 'string' && req.query.performer.trim() ? req.query.performer.trim() : 'AsiaFlix Prime Studio';
      const epNum = Math.max(1, parseInt(String(req.query.epNum || '1'), 10) || 1);
      const requestedChatId = typeof req.query.chatId === 'string' ? req.query.chatId : '';

      const probed = await probeMediaWithFfprobe(inPath);
      const targetIdx = selectTargetHindiAudioIndex(probed.audioStreams, trackParam);

      if (action === 'probe') {
        res.json({
          ok: true,
          hasVideo: probed.hasVideo,
          detectedAudioTracks: probed.audioStreams,
          recommendedTrack: targetIdx,
        });
        return;
      }

      if (probed.audioStreams.length === 0) {
        res.status(400).json({ ok: false, error: 'No audio tracks found in uploaded file.' });
        return;
      }

      const chosen = probed.audioStreams[targetIdx] || probed.audioStreams[0];
      const outExt = outFormat === 'mp3' ? '.mp3' : '.m4a';
      outPath = path.resolve(tmpBase, `${jobId}-out${outExt}`);
      if (!outPath.startsWith(tmpBase + path.sep)) {
        res.status(400).json({ ok: false, error: 'Invalid output path.' });
        return;
      }

      const canCopyToM4a = outFormat === 'm4a' && (chosen.codec === 'aac' || chosen.codec === 'alac');
      const canCopyToMp3 = outFormat === 'mp3' && chosen.codec === 'mp3';
      const encodeArgs = canCopyToM4a || canCopyToMp3
        ? ['-c:a', 'copy']
        : outFormat === 'mp3'
        ? ['-c:a', 'libmp3lame', '-b:a', '128k']
        : ['-c:a', 'aac', '-b:a', '128k'];

      await execFileAsync(
        'ffmpeg',
        ['-y', '-hide_banner', '-loglevel', 'error', '-i', inPath, '-vn', '-map', `0:a:${targetIdx}`, ...encodeArgs, '-map_metadata', '-1', outPath],
        { timeout: 120000 }
      );

      let outStat = fs.statSync(outPath);
      // If larger than 19.2 MB (Telegram getFile 20MB limit), compact cleanly to 96k AAC so streaming never hits 20MB cap
      if (outStat.size > 19.2 * 1024 * 1024) {
        const compactPath = path.resolve(tmpBase, `${jobId}-compact${outExt}`);
        if (compactPath.startsWith(tmpBase + path.sep)) {
          await execFileAsync(
            'ffmpeg',
            [
              '-y',
              '-hide_banner',
              '-loglevel',
              'error',
              '-i',
              outPath,
              '-vn',
              ...(outFormat === 'mp3' ? ['-c:a', 'libmp3lame', '-b:a', '96k'] : ['-c:a', 'aac', '-b:a', '96k']),
              compactPath,
            ],
            { timeout: 120000 }
          );
          try {
            fs.unlinkSync(outPath);
          } catch {}
          outPath = compactPath;
          outStat = fs.statSync(outPath);
        }
      }

      const outBuffer = fs.readFileSync(outPath);
      const outFileName = `${baseFileName}-HINDI-ONLY${outExt}`;
      const mimeType = outFormat === 'mp3' ? 'audio/mpeg' : 'audio/mp4';

      if (!uploadToBot) {
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${outFileName}"`);
        res.setHeader('X-Extracted-Track-Index', String(targetIdx));
        res.setHeader('X-Extracted-Track-Label', chosen.label.replace(/[^\x20-\x7E]/g, ''));
        res.send(outBuffer);
        return;
      }

      const tokens = collectTelegramTokens(undefined, false);
      if (tokens.length === 0) {
        res.status(500).json({
          ok: false,
          error: 'Telegram bot token not configured on server. Add TELEGRAM_BOT_TOKEN in server environment variables.',
          sizeMb: Number((outBuffer.length / (1024 * 1024)).toFixed(2)),
          audioBase64: outBuffer.length <= 15 * 1024 * 1024 ? `data:${mimeType};base64,${outBuffer.toString('base64')}` : undefined,
        });
        return;
      }

      const rawChat = isValidChatIdFormat(requestedChatId.trim()) ? requestedChatId.trim() : '';
      const envArchive = (process.env.TELEGRAM_AUDIO_CHAT_ID || '').trim();
      const envStream = (process.env.TELEGRAM_STREAM_CHAT_ID || '')
        .split(',')
        .map((s) => s.trim())
        .find((s) => isValidChatIdFormat(s) && s.toLowerCase() !== '@aisaflixprime');
      const targetChatId = rawChat || (envArchive && isValidChatIdFormat(envArchive) ? envArchive : '') || envStream || '-1005623977250';
      const caption = `🇮🇳 ${title} — Ep ${epNum} Pure Hindi Track (${(outBuffer.length / (1024 * 1024)).toFixed(2)} MB)`;
      let lastError = 'Telegram upload failed.';

      for (const token of tokens) {
        for (const method of ['sendAudio', 'sendDocument'] as const) {
          try {
            const tgForm = new FormData();
            tgForm.append('chat_id', targetChatId);
            tgForm.append(
              method === 'sendAudio' ? 'audio' : 'document',
              new Blob([Uint8Array.from(outBuffer)], { type: mimeType }),
              outFileName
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
              const finalSize = Number(mediaMeta.file_size || outBuffer.length);
              const streamUrl = `${SITE_BASE_URL}/api/okru-proxy?tg_file_id=${encodeURIComponent(mediaMeta.file_id)}`;
              res.json({
                ok: true,
                fileId: mediaMeta.file_id,
                fileName: outFileName,
                fileSize: finalSize,
                sizeMb: Number((finalSize / (1024 * 1024)).toFixed(2)),
                exceedsGetFile20Mb: finalSize > 20 * 1024 * 1024,
                streamUrl,
                chatId: targetChatId,
                selectedTrack: chosen,
                detectedAudioTracks: probed.audioStreams,
                audioBase64: outBuffer.length <= 15 * 1024 * 1024 ? `data:${mimeType};base64,${outBuffer.toString('base64')}` : undefined,
              });
              return;
            }
            if (data.description) lastError = data.description;
          } catch (err) {
            lastError = err instanceof Error ? err.message : 'Telegram upload error.';
          }
        }
      }

      res.status(502).json({ ok: false, error: lastError });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Server remux error.' });
    } finally {
      cleanupFiles();
    }
  });

  // 2C. OK.ru / VK CORS + Byte-Range + HLS Video Proxy (/api/okru-proxy)
  app.options('/api/okru-proxy', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
    res.status(204).end();
  });

  const handleOkruProxy = async (req: Request, res: Response) => {
    const audioTrackParam = typeof req.query.audio_track === 'string' ? req.query.audio_track.trim().toLowerCase() : '';
    const probeTracks = req.query.probe_tracks === '1';
    const vcodeParam = typeof req.query.vcode === 'string' ? req.query.vcode.trim() : '';

    if (vcodeParam) {
      const vr = await resolveVcodeToMediaUrlNode(vcodeParam);
      if (!vr.ok) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.status(vr.status).send(vr.error);
        return;
      }
      if (probeTracks) {
        try {
          const probed = await probeMediaWithFfprobe(vr.fileUrl, [`User-Agent: ${OKRU_DESKTOP_UA}`]);
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.json({ ok: true, detectedAudioTracks: probed.audioStreams });
        } catch {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.json({ ok: true, detectedAudioTracks: [] });
        }
        return;
      }
      if (audioTrackParam && req.method !== 'HEAD') {
        try {
          const probed = await probeMediaWithFfprobe(vr.fileUrl, [`User-Agent: ${OKRU_DESKTOP_UA}`]);
          if (probed.audioStreams.length >= 2) {
            const targetIdx = selectTargetHindiAudioIndex(probed.audioStreams, audioTrackParam);
            streamIsolatedTrackViaFfmpeg(
              req,
              res,
              vr.fileUrl,
              [`User-Agent: ${OKRU_DESKTOP_UA}`],
              probed.audioStreams,
              probed.hasVideo,
              targetIdx,
              probed.hasVideo ? 'video' : 'audio'
            );
            return;
          }
        } catch {
          // fall through to normal proxy stream
        }
      }
      const tgHeaders: Record<string, string> = { 'User-Agent': OKRU_DESKTOP_UA, Accept: '*/*' };
      if (req.headers.range) tgHeaders.Range = req.headers.range;
      try {
        const upstream = await fetch(vr.fileUrl, {
          method: req.method === 'HEAD' ? 'HEAD' : 'GET',
          headers: tgHeaders,
          redirect: 'follow',
        });
        if (!upstream.ok && upstream.status !== 206) {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.status(upstream.status).send(`Vault stream error (${upstream.status})`);
          return;
        }
        const rawCt = upstream.headers.get('content-type') || 'video/mp4';
        res.status(upstream.status);
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
        res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
        res.setHeader('Content-Type', rawCt === 'application/octet-stream' ? 'video/mp4' : rawCt);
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
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.status(502).send('Vault stream proxy error');
      }
      return;
    }

    const tgFileId = typeof req.query.tg_file_id === 'string' ? req.query.tg_file_id.trim() : '';
    if (tgFileId) {
      const tr = await resolveTelegramTokenAndPath(tgFileId);
      if (!tr.ok) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.status(tr.status).send(tr.error);
        return;
      }
      if (probeTracks) {
        try {
          const probed = await probeMediaWithFfprobe(tr.fileUrl, [`User-Agent: ${OKRU_DESKTOP_UA}`]);
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.json({ ok: true, detectedAudioTracks: probed.audioStreams });
        } catch {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.json({ ok: true, detectedAudioTracks: [] });
        }
        return;
      }
      if (audioTrackParam && req.method !== 'HEAD') {
        try {
          const probed = await probeMediaWithFfprobe(tr.fileUrl, [`User-Agent: ${OKRU_DESKTOP_UA}`]);
          if (probed.audioStreams.length >= 2) {
            const targetIdx = selectTargetHindiAudioIndex(probed.audioStreams, audioTrackParam);
            streamIsolatedTrackViaFfmpeg(
              req,
              res,
              tr.fileUrl,
              [`User-Agent: ${OKRU_DESKTOP_UA}`],
              probed.audioStreams,
              probed.hasVideo,
              targetIdx,
              probed.hasVideo ? 'video' : 'audio'
            );
            return;
          }
        } catch {
          // fall through
        }
      }
      const tgUrl = tr.fileUrl;
      const resolvedPath = tr.filePath;
      const tgHeaders: Record<string, string> = { 'User-Agent': OKRU_DESKTOP_UA, Accept: '*/*' };
      if (req.headers.range) tgHeaders.Range = req.headers.range;
      try {
        const upstream = await fetch(tgUrl, {
          method: req.method === 'HEAD' ? 'HEAD' : 'GET',
          headers: tgHeaders,
          redirect: 'follow',
        });
        if (!upstream.ok && upstream.status !== 206) {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.status(upstream.status).send(`Telegram stream error (${upstream.status})`);
          return;
        }
        const lowerPath = resolvedPath.toLowerCase();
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
        res.setHeader('Access-Control-Allow-Origin', '*');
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
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.status(502).send('Telegram stream proxy error');
      }
      return;
    }

    const rawTarget = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const ckToken = typeof req.query.ck === 'string' ? req.query.ck.trim() : '';
    const isDownloadMode = req.query.mode === 'download';
    const refParam = typeof req.query.ref === 'string' && req.query.ref.trim() ? req.query.ref.trim() : 'https://ok.ru/';

    if (!rawTarget || rawTarget.length > 2500) {
      res.status(400).send('Invalid url');
      return;
    }

    try {
      const parsed = await assertSafePublicUrl(rawTarget);
      if (!isDownloadMode && !isAllowedMediaProxyHost(parsed.hostname)) {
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
      const headerLines: string[] = [`User-Agent: ${OKRU_DESKTOP_UA}`];
      if (headers.Referer) headerLines.push(`Referer: ${headers.Referer}`);
      if (ckToken) {
        try {
          const decodedCk = Buffer.from(ckToken, 'base64url').toString('utf8');
          if (decodedCk) {
            headers.Cookie = decodedCk;
            headerLines.push(`Cookie: ${decodedCk}`);
          }
        } catch {
          // ignore invalid cookie token
        }
      }

      if (probeTracks) {
        try {
          const safeTarget = await resolveSafeRedirectTarget(parsed.toString(), headers);
          const probed = await probeMediaWithFfprobe(safeTarget, headerLines);
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Cache-Control', 'private, max-age=180');
          res.json({ ok: true, detectedAudioTracks: probed.audioStreams });
        } catch {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.json({ ok: true, detectedAudioTracks: [] });
        }
        return;
      }

      if (audioTrackParam && req.method !== 'HEAD') {
        try {
          const safeTarget = await resolveSafeRedirectTarget(parsed.toString(), headers);
          const probed = await probeMediaWithFfprobe(safeTarget, headerLines);
          if (probed.audioStreams.length >= 2) {
            const targetIdx = selectTargetHindiAudioIndex(probed.audioStreams, audioTrackParam);
            streamIsolatedTrackViaFfmpeg(
              req,
              res,
              safeTarget,
              headerLines,
              probed.audioStreams,
              probed.hasVideo,
              targetIdx,
              probed.hasVideo ? 'video' : 'audio'
            );
            return;
          }
        } catch {
          // fall through to standard stream proxy
        }
      }

      const rangeHeader = req.headers.range;
      if (rangeHeader) headers.Range = rangeHeader;

      const upstream = await fetch(parsed.toString(), {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers,
        redirect: 'follow',
      });
      if (!upstream.ok && upstream.status !== 206) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.status(upstream.status).send(`Upstream error (${upstream.status})`);
        return;
      }

      const ct = upstream.headers.get('content-type') || 'application/octet-stream';
      const isHlsPlaylist =
        ct.toLowerCase().includes('mpegurl') || parsed.pathname.toLowerCase().endsWith('.m3u8');

      res.setHeader('Access-Control-Allow-Origin', '*');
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

      res.status(upstream.status);
      res.setHeader('Content-Type', ct);
      res.setHeader('X-Accel-Buffering', 'no');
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
        req.on('close', () => {
          nodeStream.destroy();
        });
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.status(502).send('Blocked or unreachable media stream');
    }
  };

  app.get('/api/okru-proxy', handleOkruProxy);
  app.head('/api/okru-proxy', handleOkruProxy);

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
