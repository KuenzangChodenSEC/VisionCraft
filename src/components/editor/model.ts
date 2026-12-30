import type { Json } from '@/types/database.types';

export type MediaKind = 'video' | 'image' | 'audio';
export type TransitionKind = 'none' | 'fade' | 'slide' | 'zoom';
export type TextColorToken = 'foreground' | 'primary' | 'accent';
export type TextPosition = 'top' | 'center' | 'bottom';

export interface MediaAsset {
  id: string;
  name: string;
  url: string;
  kind: MediaKind;
  /** Source length in seconds. Images use a nominal length. */
  duration: number;
}

export interface VideoClip {
  id: string;
  assetId: string;
  trimStart: number;
  trimEnd: number;
  speed: number;
  transition: TransitionKind;
}

export interface TextOverlay {
  id: string;
  content: string;
  start: number;
  duration: number;
  fontSize: number;
  color: TextColorToken;
  position: TextPosition;
}

export interface AudioClip {
  id: string;
  assetId: string;
  start: number;
  trimStart: number;
  trimEnd: number;
  volume: number;
}

export interface TimelineState {
  clips: VideoClip[];
  textOverlays: TextOverlay[];
  audio: AudioClip[];
}

export type Selection = { type: 'clip' | 'text' | 'audio'; id: string } | null;

export const SPEED_OPTIONS = [0.5, 1, 1.5, 2] as const;

export const TRANSITION_OPTIONS: { value: TransitionKind; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'fade', label: 'Fade' },
  { value: 'slide', label: 'Slide' },
  { value: 'zoom', label: 'Zoom' },
];

export const TEXT_COLOR_OPTIONS: { value: TextColorToken; label: string }[] = [
  { value: 'foreground', label: 'Foreground' },
  { value: 'primary', label: 'Primary' },
  { value: 'accent', label: 'Accent' },
];

export const TEXT_POSITION_OPTIONS: { value: TextPosition; label: string }[] = [
  { value: 'top', label: 'Top' },
  { value: 'center', label: 'Center' },
  { value: 'bottom', label: 'Bottom' },
];

export const IMAGE_DEFAULT_DURATION = 5;

export function uid(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function emptyTimeline(): TimelineState {
  return { clips: [], textOverlays: [], audio: [] };
}

/** Length a clip occupies on the timeline, after trim + speed. */
export function clipDuration(clip: VideoClip): number {
  const source = Math.max(0.1, clip.trimEnd - clip.trimStart);
  return Math.max(0.1, source / (clip.speed || 1));
}

export function audioDuration(clip: AudioClip): number {
  return Math.max(0.1, clip.trimEnd - clip.trimStart);
}

export interface LaidOutClip {
  clip: VideoClip;
  index: number;
  start: number;
  duration: number;
}

/** Video clips are laid out back to back in array order. */
export function layoutClips(clips: VideoClip[]): LaidOutClip[] {
  let cursor = 0;
  return clips.map((clip, index) => {
    const duration = clipDuration(clip);
    const item: LaidOutClip = { clip, index, start: cursor, duration };
    cursor += duration;
    return item;
  });
}

export function timelineDuration(timeline: TimelineState): number {
  const videoEnd = timeline.clips.reduce((sum, clip) => sum + clipDuration(clip), 0);
  const textEnd = timeline.textOverlays.reduce((max, item) => Math.max(max, item.start + item.duration), 0);
  const audioEnd = timeline.audio.reduce((max, item) => Math.max(max, item.start + audioDuration(item)), 0);
  return Math.max(1, round(Math.max(videoEnd, textEnd, audioEnd), 2));
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export function inferKind(url: string, hint?: string): MediaKind {
  if (hint === 'video' || hint === 'image' || hint === 'audio') return hint;
  const clean = url.split('?')[0].toLowerCase();
  if (/\.(mp4|webm|mov|m4v|ogv)$/.test(clean)) return 'video';
  if (/\.(mp3|wav|ogg|m4a|aac|flac)$/.test(clean)) return 'audio';
  return 'image';
}

export function fileNameFromUrl(url: string): string {
  const clean = url.split('?')[0];
  const last = clean.split('/').pop() ?? 'media';
  const decoded = decodeURIComponent(last);
  return decoded.length > 42 ? `${decoded.slice(0, 39)}...` : decoded;
}

/** Probe a media URL for its duration using a detached element. */
export function probeDuration(url: string, kind: 'video' | 'audio'): Promise<number> {
  return new Promise((resolve) => {
    const element = document.createElement(kind === 'video' ? 'video' : 'audio');
    let settled = false;
    const finish = (value: number) => {
      if (settled) return;
      settled = true;
      element.removeAttribute('src');
      element.load();
      resolve(value);
    };
    element.preload = 'metadata';
    element.crossOrigin = 'anonymous';
    element.onloadedmetadata = () => {
      const value = Number.isFinite(element.duration) && element.duration > 0 ? element.duration : 5;
      finish(round(value, 2));
    };
    element.onerror = () => finish(5);
    window.setTimeout(() => finish(5), 8000);
    element.src = url;
  });
}

export function serializeTimeline(timeline: TimelineState, assets: MediaAsset[]): NonNullable<Json> {
  return {
    clips: timeline.clips.map((clip) => ({
      id: clip.id,
      assetId: clip.assetId,
      trimStart: round(clip.trimStart),
      trimEnd: round(clip.trimEnd),
      speed: clip.speed,
      transition: clip.transition,
    })),
    textOverlays: timeline.textOverlays.map((item) => ({
      id: item.id,
      content: item.content,
      start: round(item.start),
      duration: round(item.duration),
      fontSize: item.fontSize,
      color: item.color,
      position: item.position,
    })),
    audio: timeline.audio.map((item) => ({
      id: item.id,
      assetId: item.assetId,
      start: round(item.start),
      trimStart: round(item.trimStart),
      trimEnd: round(item.trimEnd),
      volume: item.volume,
    })),
    duration: timelineDuration(timeline),
    assets: assets.map((asset) => ({
      id: asset.id,
      name: asset.name,
      url: asset.url,
      kind: asset.kind,
      duration: round(asset.duration),
    })),
  } as unknown as NonNullable<Json>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const str = (value: unknown, fallback: string): string => (typeof value === 'string' ? value : fallback);

function parseAsset(raw: unknown): MediaAsset | null {
  if (!isRecord(raw)) return null;
  const url = str(raw.url, '');
  if (!url) return null;
  const kind = inferKind(url, str(raw.kind, ''));
  return {
    id: str(raw.id, uid()),
    name: str(raw.name, fileNameFromUrl(url)),
    url,
    kind,
    duration: Math.max(0.1, num(raw.duration, kind === 'image' ? IMAGE_DEFAULT_DURATION : 5)),
  };
}

export interface ParsedProject {
  timeline: TimelineState;
  assets: MediaAsset[];
}

export function parseTimeline(raw: unknown): ParsedProject {
  if (!isRecord(raw)) return { timeline: emptyTimeline(), assets: [] };

  const assets = Array.isArray(raw.assets)
    ? raw.assets.map(parseAsset).filter((asset): asset is MediaAsset => asset !== null)
    : [];
  const assetIds = new Set(assets.map((asset) => asset.id));

  const clips: VideoClip[] = Array.isArray(raw.clips)
    ? raw.clips
        .filter(isRecord)
        .map((item) => {
          const trimStart = Math.max(0, num(item.trimStart, 0));
          const trimEnd = Math.max(trimStart + 0.1, num(item.trimEnd, trimStart + 5));
          const speed = SPEED_OPTIONS.includes(num(item.speed, 1) as (typeof SPEED_OPTIONS)[number])
            ? num(item.speed, 1)
            : 1;
          const transition = TRANSITION_OPTIONS.some((option) => option.value === item.transition)
            ? (item.transition as TransitionKind)
            : 'none';
          return {
            id: str(item.id, uid()),
            assetId: str(item.assetId, ''),
            trimStart,
            trimEnd,
            speed,
            transition,
          };
        })
        .filter((clip) => clip.assetId && assetIds.has(clip.assetId))
    : [];

  const textOverlays: TextOverlay[] = Array.isArray(raw.textOverlays)
    ? raw.textOverlays
        .filter(isRecord)
        .map((item) => ({
          id: str(item.id, uid()),
          content: str(item.content, ''),
          start: Math.max(0, num(item.start, 0)),
          duration: Math.max(0.2, num(item.duration, 3)),
          fontSize: clamp(num(item.fontSize, 48), 12, 160),
          color: TEXT_COLOR_OPTIONS.some((option) => option.value === item.color)
            ? (item.color as TextColorToken)
            : 'foreground',
          position: TEXT_POSITION_OPTIONS.some((option) => option.value === item.position)
            ? (item.position as TextPosition)
            : 'bottom',
        }))
        .filter((item) => item.content.trim().length > 0)
    : [];

  const audio: AudioClip[] = Array.isArray(raw.audio)
    ? raw.audio
        .filter(isRecord)
        .map((item) => {
          const trimStart = Math.max(0, num(item.trimStart, 0));
          const trimEnd = Math.max(trimStart + 0.1, num(item.trimEnd, trimStart + 5));
          return {
            id: str(item.id, uid()),
            assetId: str(item.assetId, ''),
            start: Math.max(0, num(item.start, 0)),
            trimStart,
            trimEnd,
            volume: clamp(num(item.volume, 0.8), 0, 1),
          };
        })
        .filter((clip) => clip.assetId && assetIds.has(clip.assetId))
    : [];

  return { timeline: { clips, textOverlays, audio }, assets };
}
