import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Circle, Loader2, RotateCcw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { GenerationStatus } from '@/types/types';

interface GenerationProgressPanelProps {
  status: GenerationStatus | null;
  message: string;
  error: string | null;
  running: boolean;
  startedAt: number | null;
  finishedAt: number | null;
  onRetry?: () => void;
}

const STEPS: Array<{ id: GenerationStatus; label: string }> = [
  { id: 'queued', label: 'Queued with the engine' },
  { id: 'processing', label: 'Rendering frames' },
  { id: 'succeeded', label: 'Delivered' },
];

const ORDER: Record<GenerationStatus, number> = {
  queued: 0,
  processing: 1,
  succeeded: 2,
  failed: 1,
};

/** Live queued → processing → succeeded/failed readout with elapsed time. */
export function GenerationProgressPanel({
  status,
  message,
  error,
  running,
  startedAt,
  finishedAt,
  onRetry,
}: GenerationProgressPanelProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const elapsed = startedAt ? Math.max(0, Math.round(((finishedAt ?? now) - startedAt) / 1000)) : 0;
  const failed = status === 'failed' || Boolean(error);
  const current = status ? ORDER[status] : 0;
  const percent = failed ? 100 : status === 'succeeded' ? 100 : status === 'processing' ? 62 : 14;

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {running ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
          ) : failed ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
          )}
          <p className="truncate text-sm font-medium">
            {failed ? 'Generation failed' : running ? message || 'Working…' : 'Generation complete'}
          </p>
        </div>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{elapsed}s</span>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-700',
            failed ? 'bg-destructive' : 'bg-primary',
            running && 'animate-pulse',
          )}
          style={{ width: `${percent}%` }}
        />
      </div>

      <ol className="mt-3 space-y-1.5">
        {STEPS.map((step, index) => {
          const done = !failed && current > index;
          const active = !failed && current === index;
          const stepFailed = failed && index === Math.min(current, 1);
          return (
            <li key={step.id} className="flex items-center gap-2 text-xs">
              {stepFailed ? (
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
              ) : done ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />
              ) : active ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
              ) : (
                <Circle className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
              )}
              <span className={cn(done || active ? 'text-foreground' : 'text-muted-foreground')}>{step.label}</span>
            </li>
          );
        })}
      </ol>

      {failed && error && (
        <Alert variant="destructive" className="mt-3">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Engine error</AlertTitle>
          <AlertDescription className="space-y-3">
            <p className="break-words text-pretty text-xs leading-relaxed">{error}</p>
            {onRetry && (
              <Button type="button" size="sm" variant="outline" onClick={onRetry} className="gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" />
                Try again
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
