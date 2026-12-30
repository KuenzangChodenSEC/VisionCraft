import { CAMERA_MOTIONS } from '@/lib/constants';
import { cn } from '@/lib/utils';

interface CameraMotionPickerProps {
  value: string | null;
  onChange: (id: string | null) => void;
  disabled?: boolean;
}

export function CameraMotionPicker({ value, onChange, disabled }: CameraMotionPickerProps) {
  return (
    <div className="grid grid-cols-2 gap-1.5 md:grid-cols-3">
      {CAMERA_MOTIONS.map((motion) => {
        const active = value === motion.id;
        return (
          <button
            key={motion.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(active ? null : motion.id)}
            className={cn(
              'min-h-10 rounded-lg border px-2 py-2 text-left text-[11px] font-medium leading-tight transition-colors',
              active
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-muted/40 text-muted-foreground hover:border-primary/50 hover:text-foreground',
              disabled && 'cursor-not-allowed opacity-50',
            )}
          >
            {motion.label}
          </button>
        );
      })}
    </div>
  );
}
