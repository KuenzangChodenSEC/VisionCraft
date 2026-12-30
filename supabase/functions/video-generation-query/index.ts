import { adminClient, corsHeaders, forwardUpstreamError, gatewayKey, json, preflight, requireUser } from '../_shared/http.ts';

const QUERY_BASE = 'https://app-gsqvqvdc0fsx-api-pLVzAEz1ZQOL.gateway.appmedo.com/v1/videos/omni-video';

async function streamVideoToStorage(videoUrl: string): Promise<string> {
  const response = await fetch(videoUrl);
  if (!response.ok) throw new Error(`Video download failed: ${response.status}`);
  const contentType = response.headers.get('content-type') ?? 'video/mp4';
  const ext = contentType.startsWith('video/') ? contentType.split('/')[1].split(';')[0] : 'mp4';
  const filePath = `generations/${crypto.randomUUID()}.${ext}`;

  const { error } = await adminClient()
    .storage.from('generated-media')
    .upload(filePath, response.body!, { contentType, cacheControl: 'no-cache', upsert: false });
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
    taskId = body.task_id;
    if (!taskId) throw new Error('Missing task_id');
  } catch {
    return json({ error: 'Invalid request body: task_id is required' }, 400);
  }

  const apiKey = gatewayKey();
  if (!apiKey) return json({ error: 'AI engine is not configured on this deployment' }, 503);

  let upstream: Response;
  try {
    upstream = await fetch(`${QUERY_BASE}/${encodeURIComponent(taskId)}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', 'X-Gateway-Authorization': `Bearer ${apiKey}` },
    });
  } catch (err) {
    return json({ error: `Video engine unreachable: ${(err as Error).message}` }, 502);
  }

  if (upstream.status === 429 || upstream.status === 402) return forwardUpstreamError(upstream);
  if (!upstream.ok) return json({ error: `Video engine error: ${upstream.status}` }, 502);

  const result = await upstream.json();
  if (result.code !== 0) return json({ error: `Video engine error ${result.code}: ${result.message}` }, 502);

  const taskData = result.data;
  if (taskData.task_status === 'succeed' && taskData.task_result?.videos?.length > 0) {
    taskData.task_result.videos = await Promise.all(
      taskData.task_result.videos.map(async (video: { id: string; url: string; duration: string }) => {
        try {
          const publicUrl = await streamVideoToStorage(video.url);
          return { ...video, url: publicUrl };
        } catch (err) {
          return { ...video, storage_transfer_error: (err as Error).message };
        }
      }),
    );
  }

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
