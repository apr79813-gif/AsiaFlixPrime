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
  const assetUrl = new URL('/index.html', url.origin);
  const assetResp = await context.env.ASSETS.fetch(new Request(assetUrl.toString()));
  const html = await assetResp.text();

  const headers = new Headers(assetResp.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  return new Response(html, { status: 200, headers });
}

export async function onRequestHead(context: PagesContext): Promise<Response> {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
