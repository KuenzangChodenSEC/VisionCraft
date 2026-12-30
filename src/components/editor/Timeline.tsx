import { useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Minus, Plus, Type, Music2, Film, Scissors } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  audioDuration,
  clamp,
  formatTime,
  layoutClips,
  type MediaAsset,
  type Selection,
  type TimelineState,
} from './model';

interface TimelineProps {
  timeline: TimelineState;
  assets: MediaAsset[];
  currentTime: number;
  duration: number;
  selection: Selection;
  pps: number;
  onPpsChange: (value: number) => void;
  onSelect: (selection: Selection) => void;
  onSeek: (time: number) => void;
  onReorder: (from: number, to: number) => void;
}

const LABEL_WIDTH = 96;
const MIN_PPS = 24;
const MAX_PPS = 160;

export function Timeline({
  timeline,
  assets,
  currentTime,
  duration,
  selection,
  pps,
  onPpsChange,
  onSelect,
  onSeek,
  onReorder,
}: TimelineProps) {
  const rulerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; startX: number; index: number } | null>(null);

  const laid = useMemo(() => layoutClips(timeline.clips), [timeline.clips]);
  const contentSeconds = Math.max(duration + 3, 12);
  const contentWidth = Math.max(480, contentSeconds * pps);
  const tickStep = pps >= 90 ? 1 : pps >= 50 ? 2 : 5;
  const ticks = useMemo(() => {
    const list: number[] = [];
    for (let second = 0; second <= contentSeconds; second += tickStep) list.push(second);
    return list;
  }, [contentSeconds, tickStep]);

  const assetName = (assetId: string) => assets.find((asset) => asset.id === assetId)?.name ?? 'Missing media';

  const seekFromClientX = (clientX: number) => {
    const rect = rulerRef.current?.getBoundingClientRect();
    if (!rect) return;
    onSeek(clamp((clientX - rect.left) / pps, 0, duration));
  };

  const handleClipPointerDown = (event: ReactPointerEvent<HTMLButtonElement>, id: string, index: number) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { id, startX: event.clientX, index };
    onSelect({ type: 'clip', id });
  };

  const handleClipPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || event.buttons !== 1) return;
    const current = laid.find((item) => item.clip.id === drag.id);
    if (!current) return;
    const deltaX = event.clientX - drag.startX;
    const center = current.start * pps + deltaX + (current.duration * pps) / 2;
    const others = laid.filter((item) => item.clip.id !== drag.id);
    let cursor = 0;
    let target = others.length;
    for (let i = 0; i < others.length; i += 1) {
      const width = others[i].duration * pps;
      if (center < cursor + width / 2) {
        target = i;
        break;
      }
      cursor += width;
    }
    if (target !== drag.index) {
      onReorder(drag.index, target);
      drag.index = target;
      drag.startX = event.clientX;
    }
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const playhead = (
    <div
      className="pointer-events-none absolute top-0 z-30 h-full w-px bg-primary"
      style={{ left: currentTime * pps }}
    >
      <span className="absolute -left-[5px] top-0 h-2.5 w-2.5 rounded-full bg-primary shadow-[0_0_10px_hsl(var(--primary))]" />
    </div>
  );

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Scissors className="h-4 w-4 shrink-0 text-primary" />
          <h2 className="truncate text-sm font-semibold">Timeline</h2>
          <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label="Zoom out"
            onClick={() => onPpsChange(clamp(pps - 16, MIN_PPS, MAX_PPS))}
          >
            <Minus className="h-3.5 w-3.5" />
          </Button>
          <span className="w-10 text-center font-mono text-[11px] text-muted-foreground">{pps}px/s</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label="Zoom in"
            onClick={() => onPpsChange(clamp(pps + 16, MIN_PPS, MAX_PPS))}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
      </header>

      <div className="overflow-x-auto">
        <div style={{ width: contentWidth + LABEL_WIDTH }}>
          {/* Ruler */}
          <div className="flex border-b border-border">
            <div
              className="sticky left-0 z-20 flex shrink-0 items-center border-r border-border bg-card px-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
              style={{ width: LABEL_WIDTH }}
            >
              Time
            </div>
            <div
              ref={rulerRef}
              className="relative h-8 cursor-ew-resize select-none bg-muted/30"
              style={{ width: contentWidth }}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                seekFromClientX(event.clientX);
              }}
              onPointerMove={(event) => {
                if (event.buttons === 1) seekFromClientX(event.clientX);
              }}
            >
              {ticks.map((second) => (
                <div key={second} className="absolute top-0 h-full" style={{ left: second * pps }}>
                  <div className="h-2 w-px bg-border" />
                  <span className="absolute left-1 top-1.5 font-mono text-[10px] text-muted-foreground">
                    {formatTime(second)}
                  </span>
                </div>
              ))}
              {playhead}
            </div>
          </div>

          {/* Video track */}
          <div className="flex border-b border-border">
            <div
              className="sticky left-0 z-20 flex shrink-0 items-center gap-1.5 border-r border-border bg-card px-3 text-[11px] font-medium text-muted-foreground"
              style={{ width: LABEL_WIDTH }}
            >
              <Film className="h-3.5 w-3.5" />
              Video
            </div>
            <div
              className="relative h-16 bg-muted/20"
              style={{ width: contentWidth }}
              onPointerDown={() => onSelect(null)}
            >
              {laid.length === 0 && (
                <p className="absolute inset-0 flex items-center px-3 text-[11px] text-muted-foreground">
                  Add media from the bin to start your sequence.
                </p>
              )}
              {laid.map((item) => {
                const isSelected = selection?.type === 'clip' && selection.id === item.clip.id;
                return (
                  <button
                    key={item.clip.id}
                    type="button"
                    onPointerDown={(event) => handleClipPointerDown(event, item.clip.id, item.index)}
                    onPointerMove={handleClipPointerMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onClick={() => onSelect({ type: 'clip', id: item.clip.id })}
                    className={cn(
                      'absolute top-1.5 flex h-[52px] touch-none flex-col justify-between overflow-hidden rounded-md border px-2 py-1 text-left transition-colors',
                      'bg-primary/20 border-primary/50 hover:bg-primary/30',
                      isSelected && 'ring-2 ring-primary ring-offset-1 ring-offset-card',
                    )}
                    style={{ left: item.start * pps, width: Math.max(28, item.duration * pps - 2) }}
                    title={`${assetName(item.clip.assetId)} · ${formatTime(item.duration)}`}
                  >
                    <span className="w-full truncate text-[11px] font-medium text-foreground">
                      {assetName(item.clip.assetId)}
                    </span>
                    <span className="flex w-full items-center justify-between gap-1 font-mono text-[10px] text-muted-foreground">
                      <span>{formatTime(item.duration)}</span>
                      <span>{item.clip.speed}x</span>
                    </span>
                  </button>
                );
              })}
              {playhead}
            </div>
          </div>

          {/* Text track */}
          <div className="flex border-b border-border">
            <div
              className="sticky left-0 z-20 flex shrink-0 items-center gap-1.5 border-r border-border bg-card px-3 text-[11px] font-medium text-muted-foreground"
              style={{ width: LABEL_WIDTH }}
            >
              <Type className="h-3.5 w-3.5" />
              Text
            </div>
            <div
              className="relative h-11 bg-muted/20"
              style={{ width: contentWidth }}
              onPointerDown={() => onSelect(null)}
            >
              {timeline.textOverlays.map((overlay) => {
                const isSelected = selection?.type === 'text' && selection.id === overlay.id;
                return (
                  <button
                    key={overlay.id}
                    type="button"
                    onClick={() => onSelect({ type: 'text', id: overlay.id })}
                    className={cn(
                      'absolute top-1.5 flex h-8 items-center overflow-hidden rounded-md border px-2 text-left transition-colors',
                      'bg-accent/25 border-accent/60 hover:bg-accent/35',
                      isSelected && 'ring-2 ring-primary ring-offset-1 ring-offset-card',
                    )}
                    style={{ left: overlay.start * pps, width: Math.max(24, overlay.duration * pps - 2) }}
                    title={overlay.content}
                  >
                    <span className="truncate text-[11px] font-medium text-foreground">{overlay.content}</span>
                  </button>
                );
              })}
              {playhead}
            </div>
          </div>

          {/* Audio track */}
          <div className="flex">
            <div
              className="sticky left-0 z-20 flex shrink-0 items-center gap-1.5 border-r border-border bg-card px-3 text-[11px] font-medium text-muted-foreground"
              style={{ width: LABEL_WIDTH }}
            >
              <Music2 className="h-3.5 w-3.5" />
              Audio
            </div>
            <div
              className="relative h-11 bg-muted/20"
              style={{ width: contentWidth }}
              onPointerDown={() => onSelect(null)}
            >
              {timeline.audio.map((clip) => {
                const isSelected = selection?.type === 'audio' && selection.id === clip.id;
                return (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => onSelect({ type: 'audio', id: clip.id })}
                    className={cn(
                      'absolute top-1.5 flex h-8 items-center gap-1 overflow-hidden rounded-md border px-2 text-left transition-colors',
                      'bg-secondary border-border hover:bg-secondary/80',
                      isSelected && 'ring-2 ring-primary ring-offset-1 ring-offset-card',
                    )}
                    style={{ left: clip.start * pps, width: Math.max(24, audioDuration(clip) * pps - 2) }}
                    title={assetName(clip.assetId)}
                  >
                    <Music2 className="h-3 w-3 shrink-0 text-muted-foreground" />
                    <span className="truncate text-[11px] font-medium text-secondary-foreground">
                      {assetName(clip.assetId)}
                    </span>
                  </button>
                );
              })}
              {playhead}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
