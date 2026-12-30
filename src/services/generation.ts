import { supabase } from '@/db/supabase';
import { buildPrompt } from '@/lib/promptBuilder';
import { createGeneration, updateGeneration } from '@/services/api';
import type { Generation, GenerationStatus } from '@/types/types';

const POLL_INTERVAL_MS = 7000;
const TIMEOUT_MS = 10 * 60 * 1000;

export interface GenerationInput {
  kind: 'video' | 'image';
  mode: string;
  prompt: string;
  negativePrompt?: string;
  model: string;
  aspectRatio: string;
  resolution: string;
  duration?: number;
  fps?: number;
  seed?: number;
  style?: string;
  cameraMotion?: string;
  motionIntensity?: string;
  characterId?: string | null;
  referenceImageUrls?: string[];
  lastFrameUrl?: string;
  sound?: boolean;
  metadata?: Record<string, unknown>;
}

export interface GenerationProgress {
  status: GenerationStatus;
  message: string;
  generation: Generation;
}

type ProgressHandler = (progress: GenerationProgress) => void;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function invokeFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let detail = error.message;
    try {
      const text = await error.context?.text();
      if (text) {
        try {
          const parsed = JSON.parse(text);
          detail = parsed.error ?? parsed.message ?? text;
        } catch {
          detail = text;
        }
      }
    } catch {
      /* keep the original message */
    }
    throw new Error(detail);
  }
  return data as T;
}

async function urlToBase64(url: string): Promise<{ mimeType: string; data: string }> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not read reference image (${response.status})`);
  const blob = await response.blob();
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return { mimeType: blob.type || 'image/jpeg', data: btoa(binary) };
}

interface ImageSubmitResponse {
  status: number;
  message?: string;
  data?: { taskId: string; status: string };
}

interface ImageQueryResponse {
  status: number;
  data?: {
    taskId: string;
    status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'TIMEOUT';
    imageUrl?: string;
    error?: { code: string; message: string };
  };
}

interface VideoSubmitResponse {
  code: number;
  message: string;
  data?: { task_id: string; task_status: string };
}

interface VideoQueryResponse {
  code: number;
  message: string;
  data?: {
    task_id: string;
    task_status: 'submitted' | 'processing' | 'succeed' | 'failed';
    task_status_msg?: string;
    task_result?: { videos: Array<{ id: string; url: string; duration: string }> };
  };
}

async function submitImageTask(prompt: string, referenceUrls: string[]): Promise<string> {
  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  for (const url of referenceUrls) {
    const { mimeType, data } = await urlToBase64(url);
    parts.push({ inline_data: { mime_type: mimeType, data } });
  }
  const response = await invokeFunction<ImageSubmitResponse>('image-generation-submit', {
    contents: [{ parts }],
  });
  if (response.status !== 0 || !response.data?.taskId) {
    throw new Error(response.message || 'The image engine rejected this request');
  }
  return response.data.taskId;
}

async function pollImageTask(taskId: string): Promise<string> {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS);
    const response = await invokeFunction<ImageQueryResponse>('image-generation-query', { taskId });
    const state = response.data?.status;
    if (state === 'SUCCESS') {
      const url = response.data?.imageUrl;
      if (!url) throw new Error('The image engine finished without returning an image');
      return url;
    }
    if (state === 'FAILED') throw new Error(response.data?.error?.message || 'Image generation failed');
    if (state === 'TIMEOUT') throw new Error('Image generation timed out on the engine side');
  }
  throw new Error('Image generation timed out after 10 minutes');
}

async function submitVideoTask(payload: Record<string, unknown>): Promise<string> {
  const response = await invokeFunction<VideoSubmitResponse>('video-generation-submit', payload);
  if (response.code !== 0 || !response.data?.task_id) {
    throw new Error(response.message || 'The video engine rejected this request');
  }
  return response.data.task_id;
}

async function pollVideoTask(taskId: string): Promise<string> {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS);
    const response = await invokeFunction<VideoQueryResponse>('video-generation-query', { task_id: taskId });
    const state = response.data?.task_status;
    if (state === 'succeed') {
      const url = response.data?.task_result?.videos?.[0]?.url;
      if (!url) throw new Error('The video engine finished without returning a video');
      return url;
    }
    if (state === 'failed') throw new Error(response.data?.task_status_msg || 'Video generation failed');
  }
  throw new Error('Video generation timed out after 10 minutes');
}

function buildVideoPayload(input: GenerationInput, finalPrompt: string): Record<string, unknown> {
  const images = [...(input.referenceImageUrls ?? [])];
  if (input.lastFrameUrl) images.push(input.lastFrameUrl);

  const payload: Record<string, unknown> = {
    model_name: input.model || 'kling-v3-omni',
    prompt: finalPrompt,
    aspect_ratio: input.aspectRatio,
    duration: String(input.duration ?? 5),
    mode: input.resolution || 'pro',
    sound: input.sound ? 'on' : 'off',
    watermark_info: { enabled: false },
  };
  if (input.negativePrompt?.trim()) payload.negative_prompt = input.negativePrompt.trim();
  if (images.length) payload.image_list = images.map((url) => ({ image_url: url }));
  return payload;
}

/** Run one full generation lifecycle: persist → submit → poll → persist result. */
export async function runGeneration(input: GenerationInput, onProgress?: ProgressHandler): Promise<Generation> {
  const finalPrompt = buildPrompt({
    prompt: input.prompt,
    style: input.style,
    cameraMotion: input.cameraMotion,
    motionIntensity: input.motionIntensity,
  });

  const enginePrompt =
    input.kind === 'image' ? `${finalPrompt} Aspect ratio ${input.aspectRatio}.` : finalPrompt;

  let row = await createGeneration({
    kind: input.kind,
    mode: input.mode,
    prompt: input.prompt,
    negative_prompt: input.negativePrompt ?? null,
    model: input.model,
    aspect_ratio: input.aspectRatio,
    resolution: input.resolution,
    duration: input.duration ?? null,
    fps: input.fps ?? null,
    seed: input.seed ?? null,
    style: input.style ?? null,
    camera_motion: input.cameraMotion ?? null,
    character_id: input.characterId ?? null,
    status: 'queued',
    provider: input.kind === 'video' ? 'kling-omni' : 'visioncraft-image',
    metadata: {
      ...(input.metadata ?? {}),
      enginePrompt,
      referenceImageUrls: input.referenceImageUrls ?? [],
      lastFrameUrl: input.lastFrameUrl ?? null,
      sound: Boolean(input.sound),
    },
  });

  onProgress?.({ status: 'queued', message: 'Queued with the generation engine', generation: row });

  try {
    const taskId =
      input.kind === 'video'
        ? await submitVideoTask(buildVideoPayload(input, enginePrompt))
        : await submitImageTask(enginePrompt, input.referenceImageUrls ?? []);

    await updateGeneration(row.id, { status: 'processing', provider_task_id: taskId });
    row = { ...row, status: 'processing', provider_task_id: taskId };
    onProgress?.({ status: 'processing', message: 'Rendering on the engine', generation: row });

    const outputUrl = input.kind === 'video' ? await pollVideoTask(taskId) : await pollImageTask(taskId);

    await updateGeneration(row.id, {
      status: 'succeeded',
      output_url: outputUrl,
      thumbnail_url: input.kind === 'image' ? outputUrl : null,
      error_message: null,
    });
    row = { ...row, status: 'succeeded', output_url: outputUrl, thumbnail_url: outputUrl };
    onProgress?.({ status: 'succeeded', message: 'Generation complete', generation: row });
    return row;
  } catch (err) {
    const message = (err as Error).message || 'Generation failed';
    await updateGeneration(row.id, { status: 'failed', error_message: message });
    row = { ...row, status: 'failed', error_message: message };
    onProgress?.({ status: 'failed', message, generation: row });
    throw new Error(message);
  }
}

/** Run several variations of the same request, each persisted as its own asset. */
export async function runGenerationBatch(
  input: GenerationInput,
  count: number,
  onProgress?: (index: number, progress: GenerationProgress) => void,
): Promise<Generation[]> {
  const results: Generation[] = [];
  for (let i = 0; i < count; i += 1) {
    const result = await runGeneration(input, (progress) => onProgress?.(i, progress));
    results.push(result);
  }
  return results;
}
