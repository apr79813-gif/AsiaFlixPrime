const jsonHeaders = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': '*',
};

export async function onRequestGet(): Promise<Response> {
  return new Response(
    JSON.stringify({
      ok: false,
      disabled: true,
      message:
        'Auto YouTube trailers are disabled. Add an OK.ru or MP4 URL in the Sheet Trailer column.',
    }),
    { status: 404, headers: jsonHeaders }
  );
}

export function onRequestOptions(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, OPTIONS',
      'access-control-allow-headers': 'content-type',
    },
  });
}
