import { corsHeaders, forwardUpstreamError, gatewayKey, json, preflight, requireUser } from '../_shared/http.ts';

const LLM_URL =
  'https://app-gsqvqvdc0fsx-api-VaOwP8E7dJqa.gateway.appmedo.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse';

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'Method Not Allowed' }, 405);

  const user = await requireUser(req);
  if (!user) return json({ error: 'Authentication required' }, 401);

  let contents: unknown[];
  try {
    const body = await req.json();
    contents = body.contents;
    if (!Array.isArray(contents) || contents.length === 0) throw new Error('Missing contents');
  } catch {
    return json({ error: 'Invalid request body: contents array is required' }, 400);
  }

  const apiKey = gatewayKey();
  if (!apiKey) return json({ error: 'Prompt assistant engine is not configured on this deployment' }, 503);

  let upstream: Response;
  try {
    upstream = await fetch(LLM_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gateway-Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({ contents }),
    });
  } catch (err) {
    return json({ error: `Prompt assistant unreachable: ${(err as Error).message}` }, 502);
  }

  if (upstream.status === 429 || upstream.status === 402) return forwardUpstreamError(upstream);
  if (!upstream.ok || !upstream.body) return json({ error: `Prompt assistant error: ${upstream.status}` }, 502);

  return new Response(upstream.body, {
    headers: {
      ...corsHeaders,
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
