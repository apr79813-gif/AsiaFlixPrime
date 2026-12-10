// Cloudflare Pages Function: Serve SPA HTML directly on /install (200 OK, zero 308 redirect)

interface PagesAssetsFetcher {
  fetch(input: Request | string): Promise<Response>;
}

interface PagesFunctionEnv {
  ASSETS: PagesAssetsFetcher;
}

interface PagesContext {
  request: Request;
  env: PagesFunctionEnv;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const rootUrl = new URL('/', url.origin);
  let assetResp = await context.env.ASSETS.fetch(new Request(rootUrl.toString(), { redirect: 'follow' }));
  let html = assetResp.ok ? await assetResp.text() : '';

  if (!html || !html.includes('<div id="root"')) {
    const indexUrl = new URL('/index.html', url.origin);
    const fallbackResp = await context.env.ASSETS.fetch(new Request(indexUrl.toString(), { redirect: 'follow' }));
    if (fallbackResp.ok) {
      assetResp = fallbackResp;
      html = await fallbackResp.text();
    }
  }

  return new Response(html, {
    status: assetResp.ok ? 200 : assetResp.status || 500,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}

export async function onRequestHead(context: PagesContext): Promise<Response> {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
