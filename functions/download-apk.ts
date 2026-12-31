interface DownloadApkEnv {
  ASIAFLIX_APK_DOWNLOAD_URL?: string;
}

const DEFAULT_APK_DOWNLOAD_URL =
  'https://github.com/apr79813-gif/asiaflix-prime-apk/releases/latest/download/AsiaFlixPrime.apk';

const PLATFORM_DOWNLOAD_URLS: Record<string, string> = {
  win: 'https://github.com/apr79813-gif/asiaflix-prime-apk/releases/download/desktop-v2.8.0/AsiaFlixPrime-Windows-Setup.exe',
  mac: 'https://github.com/apr79813-gif/asiaflix-prime-apk/releases/download/desktop-v2.8.0/AsiaFlixPrime-macOS.dmg',
  ios: 'https://github.com/apr79813-gif/asiaflix-prime-apk/releases/download/ios-v2.8.0/AsiaFlixPrime-iOS-Unsigned.ipa',
};

export const onRequestGet = async (context: { request: Request; env?: DownloadApkEnv }) => {
  const reqUrl = new URL(context.request.url);
  const platform = (reqUrl.searchParams.get('platform') || 'android').trim().toLowerCase();

  let target = DEFAULT_APK_DOWNLOAD_URL;
  if (platform === 'win' || platform === 'windows') {
    target = PLATFORM_DOWNLOAD_URLS.win;
  } else if (platform === 'mac' || platform === 'macos' || platform === 'darwin') {
    target = PLATFORM_DOWNLOAD_URLS.mac;
  } else if (platform === 'ios' || platform === 'iphone' || platform === 'ipad') {
    target = PLATFORM_DOWNLOAD_URLS.ios;
  } else {
    const rawEnvUrl = (context.env?.ASIAFLIX_APK_DOWNLOAD_URL || '').trim();
    if (rawEnvUrl) {
      try {
        const parsed = new URL(rawEnvUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          target = parsed.toString();
        }
      } catch {
        target = DEFAULT_APK_DOWNLOAD_URL;
      }
    }
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
};
