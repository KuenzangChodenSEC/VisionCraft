import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Scissors, Trash2, Type, Music2, Film, SlidersHorizontal, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  SPEED_OPTIONS,
  TEXT_COLOR_OPTIONS,
  TEXT_POSITION_OPTIONS,
  TRANSITION_OPTIONS,
  audioDuration,
  clamp,
  clipDuration,
  formatTime,
  round,
  type AudioClip,
  type MediaAsset,
  type Selection,
  type TextOverlay,
  type TimelineState,
  type VideoClip,
} from './model';

interface InspectorProps {
  timeline: TimelineState;
  assets: MediaAsset[];
  selection: Selection;
  currentTime: number;
  onUpdateClip: (id: string, patch: Partial<VideoClip>) => void;
  onUpdateText: (id: string, patch: Partial<TextOverlay>) => void;
  onUpdateAudio: (id: string, patch: Partial<AudioClip>) => void;
  onDelete: () => void;
  onSplit: () => void;
  onAddText: () => void;
}

interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}

function NumberField({ label, value, min, max, step = 0.1, suffix, onChange }: NumberFieldProps) {
  const [draft, setDraft] = useState(() => String(round(value)));
  const draftRef = useRef(draft);
  draftRef.current = draft;

  useEffect(() => {
    if (Number(draftRef.current) !== value) setDraft(String(round(value)));
  }, [value]);

  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</Label>
      <div className="relative">
        <Input
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          max={max}
          value={draft}
          className="h-9 pr-8 font-mono text-xs"
          onChange={(event) => {
            const raw = event.target.value;
            setDraft(raw);
            const parsed = Number(raw);
            if (raw.trim() !== '' && Number.isFinite(parsed)) onChange(clamp(parsed, min, max));
          }}
          onBlur={() => setDraft(String(round(value)))}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
    </div>
  );
}

function FieldRow({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2">{children}</div>;
}

export function Inspector({
  timeline,
  assets,
  selection,
  currentTime,
  onUpdateClip,
  onUpdateText,
  onUpdateAudio,
  onDelete,
  onSplit,
  onAddText,
}: InspectorProps) {
  const clip = selection?.type === 'clip' ? timeline.clips.find((item) => item.id === selection.id) : undefined;
  const overlay =
    selection?.type === 'text' ? timeline.textOverlays.find((item) => item.id === selection.id) : undefined;
  const audio = selection?.type === 'audio' ? timeline.audio.find((item) => item.id === selection.id) : undefined;

  const clipAsset = clip ? assets.find((asset) => asset.id === clip.assetId) : undefined;
  const audioAsset = audio ? assets.find((asset) => asset.id === audio.assetId) : undefined;

  return (
    <section className="rounded-xl border border-border bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-primary" />
          <h2 className="truncate text-sm font-semibold">Inspector</h2>
        </div>
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={onAddText}>
          <Plus className="h-3 w-3" />
          Text
        </Button>
      </header>

      <div className="space-y-4 p-3">
        {!clip && !overlay && !audio && (
          <div className="space-y-3">
            <p className="text-pretty text-xs leading-relaxed text-muted-foreground">
              Select a clip, text overlay or audio block on the timeline to edit it. Nothing is selected right now.
            </p>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-2">
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Clips</dt>
                <dd className="mt-0.5 font-mono text-sm">{timeline.clips.length}</dd>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-2">
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Overlays</dt>
                <dd className="mt-0.5 font-mono text-sm">{timeline.textOverlays.length}</dd>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-2">
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Audio</dt>
                <dd className="mt-0.5 font-mono text-sm">{timeline.audio.length}</dd>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-2">
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Playhead</dt>
                <dd className="mt-0.5 font-mono text-sm">{formatTime(currentTime)}</dd>
              </div>
            </dl>
          </div>
        )}

        {clip && (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <Film className="h-3 w-3" /> Video clip
                </p>
                <p className="mt-0.5 truncate text-sm font-medium">{clipAsset?.name ?? 'Missing media'}</p>
              </div>
              <Badge variant="secondary" className="shrink-0 font-mono text-[10px]">
                {formatTime(clipDuration(clip))}
              </Badge>
            </div>

            <FieldRow>
              <NumberField
                label="Trim start"
                value={clip.trimStart}
                min={0}
                max={Math.max(0, clip.trimEnd - 0.1)}
                suffix="s"
                onChange={(value) => onUpdateClip(clip.id, { trimStart: value })}
              />
              <NumberField
                label="Trim end"
                value={clip.trimEnd}
                min={clip.trimStart + 0.1}
                max={Math.max(clipAsset?.duration ?? 600, clip.trimEnd)}
                suffix="s"
                onChange={(value) => onUpdateClip(clip.id, { trimEnd: value })}
              />
            </FieldRow>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Speed
                </Label>
                <Select
                  value={String(clip.speed)}
                  onValueChange={(value) => onUpdateClip(clip.id, { speed: Number(value) })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SPEED_OPTIONS.map((speed) => (
                      <SelectItem key={speed} value={String(speed)}>
                        {speed}x
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Transition in
                </Label>
                <Select
                  value={clip.transition}
                  onValueChange={(value) =>
                    onUpdateClip(clip.id, { transition: value as VideoClip['transition'] })
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TRANSITION_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 flex-1 gap-1.5 text-xs"
                onClick={onSplit}
              >
                <Scissors className="h-3.5 w-3.5" />
                Split
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs text-destructive hover:text-destructive"
                onClick={onDelete}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </div>
          </div>
        )}

        {overlay && (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                <Type className="h-3 w-3" /> Text overlay
              </p>
              <Badge variant="secondary" className="shrink-0 font-mono text-[10px]">
                {formatTime(overlay.duration)}
              </Badge>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Content
              </Label>
              <Textarea
                value={overlay.content}
                rows={2}
                className="min-h-[60px] resize-none text-xs"
                placeholder="Type the on-screen text"
                onChange={(event) => onUpdateText(overlay.id, { content: event.target.value })}
              />
            </div>

            <FieldRow>
              <NumberField
                label="Start"
                value={overlay.start}
                min={0}
                max={600}
                suffix="s"
                onChange={(value) => onUpdateText(overlay.id, { start: value })}
              />
              <NumberField
                label="Duration"
                value={overlay.duration}
                min={0.2}
                max={600}
                suffix="s"
                onChange={(value) => onUpdateText(overlay.id, { duration: value })}
              />
            </FieldRow>

            <div className="grid grid-cols-2 gap-2">
              <NumberField
                label="Font size"
                value={overlay.fontSize}
                min={12}
                max={160}
                step={1}
                suffix="px"
                onChange={(value) => onUpdateText(overlay.id, { fontSize: Math.round(value) })}
              />
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Colour
                </Label>
                <Select
                  value={overlay.color}
                  onValueChange={(value) => onUpdateText(overlay.id, { color: value as TextOverlay['color'] })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TEXT_COLOR_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Position
              </Label>
              <Select
                value={overlay.position}
                onValueChange={(value) =>
                  onUpdateText(overlay.id, { position: value as TextOverlay['position'] })
                }
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TEXT_POSITION_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 w-full gap-1.5 text-xs text-destructive hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete overlay
            </Button>
          </div>
        )}

        {audio && (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <Music2 className="h-3 w-3" /> Audio clip
                </p>
                <p className="mt-0.5 truncate text-sm font-medium">{audioAsset?.name ?? 'Missing audio'}</p>
              </div>
              <Badge variant="secondary" className="shrink-0 font-mono text-[10px]">
                {formatTime(audioDuration(audio))}
              </Badge>
            </div>

            <FieldRow>
              <NumberField
                label="Start offset"
                value={audio.start}
                min={0}
                max={600}
                suffix="s"
                onChange={(value) => onUpdateAudio(audio.id, { start: value })}
              />
              <NumberField
                label="Trim end"
                value={audio.trimEnd}
                min={audio.trimStart + 0.1}
                max={Math.max(audioAsset?.duration ?? 600, audio.trimEnd)}
                suffix="s"
                onChange={(value) => onUpdateAudio(audio.id, { trimEnd: value })}
              />
            </FieldRow>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Volume
                </Label>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {Math.round(audio.volume * 100)}%
                </span>
              </div>
              <Slider
                value={[Math.round(audio.volume * 100)]}
                min={0}
                max={100}
                step={1}
                onValueChange={(values) => onUpdateAudio(audio.id, { volume: (values[0] ?? 0) / 100 })}
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 w-full gap-1.5 text-xs text-destructive hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete audio
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
