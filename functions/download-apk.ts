interface DownloadApkEnv {
  ASIAFLIX_APK_DOWNLOAD_URL?: string;
}

const DEFAULT_APK_DOWNLOAD_URL =
  'https://github.com/apr79813-gif/asiaflix-bot/releases/latest/download/AsiaFlixPrime.apk';

export const onRequestGet = async (context: { request: Request; env?: DownloadApkEnv }) => {
  const raw = (context.env?.ASIAFLIX_APK_DOWNLOAD_URL || '').trim();
  let target = DEFAULT_APK_DOWNLOAD_URL;
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        target = parsed.toString();
      }
    } catch {
      target = DEFAULT_APK_DOWNLOAD_URL;
    }
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      'Cache-Control': 'no-store, private',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
};
