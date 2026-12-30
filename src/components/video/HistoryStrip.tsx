import { Play } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { truncate } from '@/lib/promptBuilder';
import { cn } from '@/lib/utils';
import type { Generation } from '@/types/types';

interface HistoryStripProps {
  items: Generation[];
  activeId?: string | null;
  onSelect: (generation: Generation) => void;
  loading?: boolean;
  title?: string;
  emptyLabel?: string;
}

/** Compact thumbnail strip of the user's most recent renders. */
export function HistoryStrip({
  items,
  activeId,
  onSelect,
  loading,
  title = 'Recent renders',
  emptyLabel = 'Finished clips will collect here.',
}: HistoryStripProps) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">{title}</h2>
        {!loading && items.length > 0 && (
          <span className="text-[11px] tabular-nums text-muted-foreground">{items.length} clips</span>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-4 gap-2 md:grid-cols-8">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="aspect-video w-full rounded-lg" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border bg-card/40 px-3 py-4 text-pretty text-xs leading-relaxed text-muted-foreground">
          {emptyLabel}
        </p>
      ) : (
        <div className="grid grid-cols-4 gap-2 md:grid-cols-8">
          {items.map((item) => {
            const active = item.id === activeId;
            const source = item.thumbnail_url || item.output_url;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item)}
                title={truncate(item.prompt, 90)}
                aria-pressed={active}
                className={cn(
                  'group relative aspect-video overflow-hidden rounded-lg border bg-muted transition-colors',
                  active ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/60',
                )}
              >
                {source ? (
                  <video
                    src={`${source}#t=0.1`}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center px-1 text-center text-[10px] text-muted-foreground">
                    {item.status}
                  </span>
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-background/30 opacity-0 transition-opacity group-hover:opacity-100">
                  <Play className="h-4 w-4 text-foreground" />
                </span>
                {item.duration ? (
                  <span className="absolute bottom-1 right-1 rounded bg-background/80 px-1 text-[9px] tabular-nums text-foreground backdrop-blur">
                    {item.duration}s
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
