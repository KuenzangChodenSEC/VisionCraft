import { corsHeaders, forwardUpstreamError, gatewayKey, json, preflight, requireUser } from '../_shared/http.ts';

const SUBMIT_URL = 'https://app-gsqvqvdc0fsx-api-k93RvqRrRZba.gateway.appmedo.com/v1/videos/omni-video';

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'Method Not Allowed' }, 405);

  const user = await requireUser(req);
  if (!user) return json({ error: 'Authentication required' }, 401);

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
    const multiShot = payload.multi_shot === true;
    if (!multiShot && !payload.prompt) throw new Error('Missing prompt (required for single-shot mode)');
    if (multiShot && !payload.multi_prompt) throw new Error('Missing multi_prompt (required for multi-shot mode)');
  } catch (err) {
    return json({ error: (err as Error).message || 'Invalid request body' }, 400);
  }

  const apiKey = gatewayKey();
  if (!apiKey) return json({ error: 'AI engine is not configured on this deployment' }, 503);

  let upstream: Response;
  try {
    upstream = await fetch(SUBMIT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gateway-Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    return json({ error: `Video engine unreachable: ${(err as Error).message}` }, 502);
  }

  if (upstream.status === 429 || upstream.status === 402) return forwardUpstreamError(upstream);
  if (!upstream.ok) return json({ error: `Video engine error: ${upstream.status}` }, 502);

  const data = await upstream.json();
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
