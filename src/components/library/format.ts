import { STYLE_PRESETS } from '@/lib/constants';

/** Turn an engine id such as `dolly-in` into `Dolly In`. */
export function humanize(value: string | null | undefined): string {
  if (!value) return '—';
  return value.replace(/[-_]/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Resolve a style id to its human label. */
export function styleLabel(style: string | null | undefined): string {
  if (!style) return 'Original';
  return STYLE_PRESETS.find((preset) => preset.id === style)?.label ?? humanize(style);
}

/** Seconds to `m:ss`. */
export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '—';
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
