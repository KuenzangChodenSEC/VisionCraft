import { corsHeaders, forwardUpstreamError, gatewayKey, json, preflight, requireUser } from '../_shared/http.ts';

const SUBMIT_URL = 'https://app-gsqvqvdc0fsx-api-zYkZzKQJrBdL.gateway.appmedo.com/image-generation/submit';

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'Method Not Allowed' }, 405);

  const user = await requireUser(req);
  if (!user) return json({ error: 'Authentication required' }, 401);

  let contents: unknown;
  try {
    const body = await req.json();
    contents = body.contents;
    if (!Array.isArray(contents) || contents.length === 0) throw new Error('Missing contents');
  } catch {
    return json({ error: 'Invalid request body: contents array is required' }, 400);
  }

  const apiKey = gatewayKey();
  if (!apiKey) return json({ error: 'AI engine is not configured on this deployment' }, 503);

  let upstream: Response;
  try {
    upstream = await fetch(SUBMIT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gateway-Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({ contents }),
    });
  } catch (err) {
    return json({ error: `Image engine unreachable: ${(err as Error).message}` }, 502);
  }

  if (upstream.status === 429 || upstream.status === 402) return forwardUpstreamError(upstream);
  if (!upstream.ok) return json({ error: `Image engine error: ${upstream.status}` }, 502);

  const data = await upstream.json();
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
