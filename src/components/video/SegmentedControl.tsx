import { cn } from '@/lib/utils';

export interface SegmentedOption {
  id: string;
  label: string;
  hint?: string;
}

interface SegmentedControlProps {
  options: SegmentedOption[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}

/** Compact segmented buttons used for resolution, duration and frame-rate pickers. */
export function SegmentedControl({
  options,
  value,
  onChange,
  ariaLabel,
  disabled,
  className,
}: SegmentedControlProps) {
  return (
    <div role="group" aria-label={ariaLabel} className={cn('flex flex-wrap gap-1.5', className)}>
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(option.id)}
            className={cn(
              'flex min-h-10 min-w-[3.25rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors',
              active
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-muted/40 text-muted-foreground hover:border-primary/50 hover:text-foreground',
              disabled && 'cursor-not-allowed opacity-50',
            )}
          >
            <span className="tabular-nums">{option.label}</span>
            {option.hint && (
              <span className="text-[10px] font-normal leading-none text-muted-foreground">{option.hint}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
