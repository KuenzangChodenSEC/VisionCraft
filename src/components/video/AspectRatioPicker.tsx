import { ASPECT_RATIOS } from '@/lib/constants';
import { cn } from '@/lib/utils';

const GLYPH_SIZE: Record<string, string> = {
  '16:9': 'h-3 w-5',
  '9:16': 'h-5 w-3',
  '1:1': 'h-4 w-4',
};

interface AspectRatioPickerProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** Segmented aspect-ratio buttons with a proportional frame glyph. */
export function AspectRatioPicker({ value, onChange, disabled }: AspectRatioPickerProps) {
  return (
    <div role="group" aria-label="Aspect ratio" className="grid grid-cols-3 gap-1.5">
      {ASPECT_RATIOS.map((ratio) => {
        const active = ratio.id === value;
        return (
          <button
            key={ratio.id}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(ratio.id)}
            className={cn(
              'flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-medium transition-colors',
              active
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-muted/40 text-muted-foreground hover:border-primary/50 hover:text-foreground',
              disabled && 'cursor-not-allowed opacity-50',
            )}
          >
            <span
              className={cn(
                'rounded-[3px] border',
                GLYPH_SIZE[ratio.id] ?? 'h-4 w-4',
                active ? 'border-primary bg-primary/30' : 'border-muted-foreground/60',
              )}
            />
            <span className="tabular-nums leading-none">{ratio.label}</span>
            <span className="text-[10px] font-normal leading-none text-muted-foreground">{ratio.hint}</span>
          </button>
        );
      })}
    </div>
  );
}
