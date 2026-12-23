// Cloudflare Pages Function: Multi-Endpoint Edge Neural + Chunked GTX TTS Engine

interface PagesContext {
  request: Request;
}

const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const CHROMIUM_FULL_VERSION = '130.0.2849.68';
const SEC_MS_GEC_VERSION = `1-${CHROMIUM_FULL_VERSION}`;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function splitTextIntoChunks(text: string, maxLen = 175): string[] {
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
      const words = s.split(/\s+/);
      let wBuf = '';
      for (const w of words) {
        if ((wBuf + ' ' + w).trim().length > maxLen) {
          if (wBuf) chunks.push(wBuf.trim());
          wBuf = w.slice(0, maxLen);
        } else {
          wBuf = (wBuf + ' ' + w).trim();
        }
      }
      if (wBuf) chunks.push(wBuf.trim());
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

function concatUint8Arrays(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((acc, a) => acc + a.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.byteLength;
  }
  return out;
}

async function generateSecMsGecWeb(): Promise<string> {
  const winEpochDiff = 11644473600n;
  const nowSec = BigInt(Math.floor(Date.now() / 1000));
  let ticks = (nowSec + winEpochDiff) * 10000000n;
  ticks -= ticks % 3000000000n;
  const raw = `${ticks.toString()}${TRUSTED_CLIENT_TOKEN}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

const NEURAL_VOICE_BY_LANG: Record<string, { male: string; female: string }> = {
  // Indian & South Asian (native + script-matched Indian Neural voices)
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
  // Global Neural Voices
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
  // Regional fallback bindings for Edge Neural when native Edge voice unavailable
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

const ALLOWED_NEURAL_VOICES = new Set<string>([
  ...Object.values(NEURAL_VOICE_BY_LANG).flatMap((v) => [v.male, v.female]),
  'en-US-AvaMultilingualNeural',
  'en-US-EmmaMultilingualNeural',
  'en-IN-NeerjaExpressiveNeural',
  'en-US-AndrewMultilingualNeural',
  'en-US-BrianMultilingualNeural',
  'mr-IN-AarohiNeural',
  'as-IN-PriyomNeural',
  'as-IN-YashicaNeural',
  'en-US-GuyNeural',
  'en-US-JennyNeural',
  'ko-KR-HyunsuNeural',
  'bn-BD-PradeepNeural',
  'bn-BD-NabanitaNeural',
  'zh-CN-YunjianNeural',
  'zh-CN-XiaoyiNeural',
  'ur-IN-GulNeural',
]);

function resolveNeuralVoice(lang: string, gender: 'male' | 'female', requestedVoice?: string): string {
  if (requestedVoice && ALLOWED_NEURAL_VOICES.has(requestedVoice)) return requestedVoice;
  const fullLower = (lang || 'hi').trim().toLowerCase();
  const baseLang = fullLower.split('-')[0];
  const hit = NEURAL_VOICE_BY_LANG[fullLower] || NEURAL_VOICE_BY_LANG[baseLang];
  if (hit) return gender === 'male' ? hit.male : hit.female;
  return gender === 'male' ? 'hi-IN-MadhurNeural' : 'en-US-AvaMultilingualNeural';
}

let edge403CooldownUntilMs = 0;

async function synthesizeEdgeCfWorker(
  text: string,
  voice: string,
  ratePct: string,
  pitchHz: string
): Promise<{ bytes: Uint8Array | null; status: number }> {
  if (Date.now() < edge403CooldownUntilMs) {
    return { bytes: null, status: 403 };
  }
  try {
    const requestId = (crypto.randomUUID?.() || `${Date.now()}${Math.random()}`).replace(/-/g, '').slice(0, 32);
    const secMsGec = await generateSecMsGecWeb();
    const edgeUrl = `https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}&Sec-MS-GEC=${secMsGec}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}&ConnectionId=${requestId}`;

    const resp = await fetch(edgeUrl, {
      headers: {
        Upgrade: 'websocket',
        Pragma: 'no-cache',
        'Cache-Control': 'no-cache',
        Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
      },
    });

    if (resp.status === 403) {
      edge403CooldownUntilMs = Date.now() + 5 * 60 * 1000;
      return { bytes: null, status: 403 };
    }

    const ws = (resp as unknown as { webSocket?: WebSocket & { accept?: () => void } }).webSocket;
    if (!ws || typeof ws.accept !== 'function') return { bytes: null, status: resp.status || 502 };
    ws.accept();

    const audioOut = await new Promise<Uint8Array | null>((resolve) => {
      const audioParts: Uint8Array[] = [];
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          try {
            ws.close();
          } catch {}
          resolve(audioParts.length > 0 ? concatUint8Arrays(audioParts) : null);
        }
      }, 5500);

      ws.addEventListener('message', (ev: MessageEvent) => {
        if (typeof ev.data === 'string') {
          if (ev.data.includes('Path:turn.end') && !done) {
            done = true;
            clearTimeout(timer);
            try {
              ws.close();
            } catch {}
            resolve(audioParts.length > 0 ? concatUint8Arrays(audioParts) : null);
          }
          return;
        }
        const raw = ev.data instanceof ArrayBuffer ? new Uint8Array(ev.data) : null;
        if (!raw || raw.byteLength < 2) return;
        const headerLen = (raw[0] << 8) | raw[1];
        const headerEnd = 2 + headerLen;
        if (headerEnd >= raw.byteLength) return;
        const headerText = new TextDecoder().decode(raw.subarray(2, headerEnd));
        if (headerText.includes('Path:audio')) {
          audioParts.push(raw.subarray(headerEnd));
        }
      });

      ws.addEventListener('error', () => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(null);
        }
      });

      const ts = new Date().toUTCString();
      ws.send(
        `X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
          JSON.stringify({
            context: {
              synthesis: {
                audio: {
                  metadataoptions: { sentenceBoundaryEnabled: 'false', wordBoundaryEnabled: 'false' },
                  outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
                },
              },
            },
          })
      );
      const vp = voice.split('-');
      const vLang = vp.length >= 2 ? `${vp[0]}-${vp[1]}` : 'hi-IN';
      const ssml =
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${vLang}'>` +
        `<voice name='${voice}'><prosody pitch='${pitchHz}' rate='${ratePct}' volume='+0%'>${escapeXml(
          text
        )}</prosody></voice></speak>`;
      ws.send(
        `X-RequestId:${requestId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ts}\r\nPath:ssml\r\n\r\n${ssml}`
      );
    });
    return { bytes: audioOut, status: audioOut ? 200 : 502 };
  } catch {
    return { bytes: null, status: 502 };
  }
}

async function synthesizeGtxChunked(text: string, tl: string, ttsspeed: string): Promise<Uint8Array | null> {
  const chunks = splitTextIntoChunks(text, 175);
  const buffers: Uint8Array[] = [];
  for (const chunk of chunks) {
    let chunkBytes: Uint8Array | null = null;
    for (let attempt = 0; attempt < 2 && !chunkBytes; attempt++) {
      try {
        const gtxUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
          tl
        )}&ttsspeed=${ttsspeed}&q=${encodeURIComponent(chunk)}`;
        const upstream = await fetch(gtxUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
            Referer: 'https://translate.google.com/',
          },
        });
        if (upstream.ok) {
          const arr = new Uint8Array(await upstream.arrayBuffer());
          if (arr.byteLength > 0) chunkBytes = arr;
        }
      } catch {
        // retry next attempt
      }
    }
    if (chunkBytes) buffers.push(chunkBytes);
  }
  return buffers.length > 0 ? concatUint8Arrays(buffers) : null;
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Expose-Headers': 'X-TTS-Provider, X-TTS-Voice, X-TTS-Edge-Status',
    },
  });
}

async function handleTtsRequest(request: Request): Promise<Response> {
  try {
    let rawText = '';
    let rawLang = 'hi';
    let rawPersona = 'auto';
    let rawEmotion = 'calm';
    let rawGender = 'female';
    let rawRate = 1.0;
    let rawPitch = 1.0;
    let requestedVoice = '';
    let providerForce = '';

    if (request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      rawText = typeof body.text === 'string' ? body.text.trim() : '';
      rawLang = typeof body.lang === 'string' ? body.lang.trim() : 'hi';
      rawPersona = typeof body.persona === 'string' ? body.persona.trim().toLowerCase() : 'auto';
      rawEmotion = typeof body.emotion === 'string' ? body.emotion.trim().toLowerCase() : 'calm';
      rawGender = typeof body.gender === 'string' ? body.gender.trim().toLowerCase() : 'female';
      rawRate = typeof body.rate === 'number' ? body.rate : parseFloat(String(body.rate || '1.0'));
      rawPitch = typeof body.pitch === 'number' ? body.pitch : parseFloat(String(body.pitch || '1.0'));
      requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : '';
      providerForce = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : '';
    } else {
      const reqUrl = new URL(request.url);
      rawText = (reqUrl.searchParams.get('text') || '').trim();
      rawLang = (reqUrl.searchParams.get('lang') || 'hi').trim();
      rawPersona = (reqUrl.searchParams.get('persona') || 'auto').trim().toLowerCase();
      rawEmotion = (reqUrl.searchParams.get('emotion') || 'calm').trim().toLowerCase();
      rawGender = (reqUrl.searchParams.get('gender') || 'female').trim().toLowerCase();
      rawRate = parseFloat(reqUrl.searchParams.get('rate') || '1.0');
      rawPitch = parseFloat(reqUrl.searchParams.get('pitch') || '1.0');
      requestedVoice = (reqUrl.searchParams.get('voice') || '').trim();
      providerForce = (reqUrl.searchParams.get('provider') || '').trim().toLowerCase();
    }

    if (!rawText) {
      return new Response(JSON.stringify({ error: 'Missing text' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    const cleanText = rawText
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 600);

    const PERSONA_DEFAULTS: Record<string, { rate: number; pitch: number; gender: 'male' | 'female' }> = {
      lead_male: { rate: 1.02, pitch: 0.97, gender: 'male' },
      lead_female: { rate: 1.01, pitch: 1.02, gender: 'female' },
      support_male_authority: { rate: 0.94, pitch: 0.87, gender: 'male' },
      support_female_youth: { rate: 1.05, pitch: 1.09, gender: 'female' },
      empress: { rate: 0.96, pitch: 1.02, gender: 'female' },
      emperor: { rate: 0.95, pitch: 0.86, gender: 'male' },
      romantic_prince: { rate: 1.0, pitch: 0.97, gender: 'male' },
      young_concubine: { rate: 1.05, pitch: 1.12, gender: 'female' },
      chief_justice: { rate: 0.94, pitch: 0.88, gender: 'male' },
      noble_duke: { rate: 0.98, pitch: 0.92, gender: 'male' },
      lady_in_waiting: { rate: 1.06, pitch: 1.08, gender: 'female' },
      young_lord: { rate: 1.06, pitch: 1.04, gender: 'male' },
      queen_dowager: { rate: 0.93, pitch: 0.95, gender: 'female' },
      cunning_minister: { rate: 1.02, pitch: 0.94, gender: 'male' },
      noble_lady: { rate: 0.99, pitch: 1.04, gender: 'female' },
      royal_herald: { rate: 1.08, pitch: 1.0, gender: 'male' },
      palace_guard: { rate: 1.05, pitch: 0.85, gender: 'male' },
      maid_attendant: { rate: 1.09, pitch: 1.14, gender: 'female' },
      young_child: { rate: 1.08, pitch: 1.24, gender: 'female' },
      child_char: { rate: 1.08, pitch: 1.24, gender: 'female' },
      deep_male: { rate: 0.96, pitch: 0.86, gender: 'male' },
      young_female: { rate: 1.06, pitch: 1.12, gender: 'female' },
    };

    const personaMeta = PERSONA_DEFAULTS[rawPersona];
    const resolvedGender: 'male' | 'female' =
      personaMeta?.gender || (rawGender === 'male' ? 'male' : 'female');
    const emotionRateFactor =
      rawEmotion === 'sad' || rawEmotion === 'romantic' || rawEmotion === 'crying'
        ? 0.91
        : rawEmotion === 'whisper'
        ? 0.89
        : rawEmotion === 'angry' || rawEmotion === 'excited'
        ? 1.08
        : 1.0;

    const baseRate = Number.isFinite(rawRate) ? rawRate : personaMeta?.rate || 1.0;
    const basePitch = Number.isFinite(rawPitch) ? rawPitch : personaMeta?.pitch || 1.0;
    const clampedRate = Math.min(1.45, Math.max(0.75, baseRate * emotionRateFactor));
    const clampedPitch = Math.min(1.35, Math.max(0.75, basePitch));

    const voice = resolveNeuralVoice(rawLang, resolvedGender, requestedVoice);
    const ratePctVal = Math.max(-35, Math.min(45, Math.round((clampedRate - 1) * 100)));
    const pitchHzVal = Math.max(-30, Math.min(30, Math.round((clampedPitch - 1) * 60)));
    const ratePct = `${ratePctVal >= 0 ? '+' : ''}${ratePctVal}%`;
    const pitchHz = `${pitchHzVal >= 0 ? '+' : ''}${pitchHzVal}Hz`;

    let audioBytes: Uint8Array | null = null;
    let usedProvider = 'edge';
    let usedVoice = voice;
    let edgeStatus = 0;

    if (providerForce !== 'gtx') {
      const edgeRes = await synthesizeEdgeCfWorker(cleanText, voice, ratePct, pitchHz);
      audioBytes = edgeRes.bytes;
      edgeStatus = edgeRes.status;
      if ((!audioBytes || audioBytes.byteLength === 0) && edgeStatus !== 403) {
        const backupVoice =
          voice.startsWith('as-IN-')
            ? resolvedGender === 'male'
              ? 'bn-IN-BashkarNeural'
              : 'bn-IN-TanishaaNeural'
            : resolvedGender === 'female' && voice === 'en-US-AvaMultilingualNeural'
            ? 'mr-IN-AarohiNeural'
            : resolvedGender === 'male' && voice === 'hi-IN-MadhurNeural'
            ? 'en-US-AndrewMultilingualNeural'
            : '';
        if (backupVoice) {
          const backupRes = await synthesizeEdgeCfWorker(cleanText, backupVoice, ratePct, pitchHz);
          if (backupRes.bytes && backupRes.bytes.byteLength > 0) {
            audioBytes = backupRes.bytes;
            usedVoice = backupVoice;
          }
          edgeStatus = backupRes.status;
        }
      }
    }

    if (!audioBytes || audioBytes.byteLength === 0) {
      usedProvider = 'gtx';
      const fullLower = rawLang.trim().toLowerCase();
      const baseLang = fullLower.split('-')[0];
      const HI_FALLBACK_DIALECTS = new Set([
        'hi', 'hinglish', 'anp', 'awa', 'bfy', 'bjk', 'bho', 'brx', 'bns', 'hne', 'doi',
        'gbm', 'gon', 'bgc', 'hoc', 'xnr', 'kfy', 'kru', 'mag', 'mai', 'mwr', 'unr',
        'sck', 'pah', 'raj', 'sa', 'sat', 'wbr', 'ks', 'or',
      ]);
      const tl = fullLower.startsWith('zh-tw')
        ? 'zh-TW'
        : fullLower.startsWith('zh')
        ? 'zh-CN'
        : HI_FALLBACK_DIALECTS.has(fullLower) || HI_FALLBACK_DIALECTS.has(baseLang)
        ? 'hi'
        : baseLang === 'as' || fullLower === 'trp' || fullLower === 'mni-mtei'
        ? 'bn'
        : fullLower === 'new'
        ? 'ne'
        : fullLower === 'tcy'
        ? 'kn'
        : fullLower === 'pa-arab' || fullLower === 'sd'
        ? 'ur'
        : fullLower === 'kha' || fullLower === 'lus' || fullLower === 'en-in'
        ? 'en'
        : baseLang || 'hi';
      const ttsspeed = clampedRate >= 1.1 ? '1.0' : clampedRate <= 0.88 ? '0.88' : '0.96';
      audioBytes = await synthesizeGtxChunked(cleanText, tl, ttsspeed);
    }

    if (!audioBytes || audioBytes.byteLength === 0) {
      return new Response(JSON.stringify({ error: 'TTS providers unavailable' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    return new Response(audioBytes.slice().buffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'X-TTS-Provider': usedProvider,
        'X-TTS-Voice': usedVoice,
        'X-TTS-Persona': `${rawPersona}:${resolvedGender}:${clampedPitch.toFixed(2)}`,
        'X-TTS-Emotion': rawEmotion,
        ...(edgeStatus ? { 'X-TTS-Edge-Status': String(edgeStatus) } : {}),
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Expose-Headers': 'X-TTS-Provider, X-TTS-Voice, X-TTS-Persona, X-TTS-Emotion, X-TTS-Edge-Status',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'Internal TTS error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleTtsRequest(context.request);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleTtsRequest(context.request);
}
