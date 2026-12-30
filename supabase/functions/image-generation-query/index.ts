import { adminClient, corsHeaders, forwardUpstreamError, gatewayKey, json, preflight, requireUser } from '../_shared/http.ts';

const QUERY_URL = 'https://app-gsqvqvdc0fsx-api-GYX1lzGw0DQa.gateway.appmedo.com/image-generation/task';

async function saveBase64ToStorage(markdownText: string): Promise<string> {
  const match = markdownText.match(/data:([^;]+);base64,([^)]+)/);
  if (!match) throw new Error('Could not parse image payload from engine response');
  const [, mimeType, base64Data] = match;
  const ext = mimeType.split('/')[1] ?? 'jpg';
  const filePath = `generations/${crypto.randomUUID()}.${ext}`;

  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  const { error } = await adminClient()
    .storage.from('generated-media')
    .upload(filePath, bytes, { contentType: mimeType, upsert: false });
  if (error) throw error;

  const { data } = adminClient().storage.from('generated-media').getPublicUrl(filePath);
  return data.publicUrl;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'Method Not Allowed' }, 405);

  const user = await requireUser(req);
  if (!user) return json({ error: 'Authentication required' }, 401);

  let taskId: string;
  try {
    const body = await req.json();
    taskId = body.taskId;
    if (!taskId) throw new Error('Missing taskId');
  } catch {
    return json({ error: 'Invalid request body: taskId is required' }, 400);
  }

  const apiKey = gatewayKey();
  if (!apiKey) return json({ error: 'AI engine is not configured on this deployment' }, 503);

  let upstream: Response;
  try {
    upstream = await fetch(QUERY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gateway-Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({ taskId }),
    });
  } catch (err) {
    return json({ error: `Image engine unreachable: ${(err as Error).message}` }, 502);
  }

  if (upstream.status === 429 || upstream.status === 402) return forwardUpstreamError(upstream);
  if (!upstream.ok) return json({ error: `Image engine error: ${upstream.status}` }, 502);

  const result = await upstream.json();

  if (result?.data?.status === 'SUCCESS') {
    try {
      const markdown = result.data.result.candidates[0].content.parts[0].text as string;
      const publicUrl = await saveBase64ToStorage(markdown);
      result.data.imageUrl = publicUrl;
      result.data.result.candidates[0].content.parts[0].text = `![image](${publicUrl})`;
    } catch (err) {
      result.data.storageError = (err as Error).message;
    }
  }

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
