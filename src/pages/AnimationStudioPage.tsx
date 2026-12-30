import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Loader2, Sparkles, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { UploadDropzone } from '@/components/common/UploadDropzone';
import { AspectRatioPicker } from '@/components/video/AspectRatioPicker';
import { GenerationProgressPanel } from '@/components/video/GenerationProgressPanel';
import { HistoryStrip } from '@/components/video/HistoryStrip';
import { ResultPreview } from '@/components/video/ResultPreview';
import { SegmentedControl } from '@/components/video/SegmentedControl';
import { useGenerationRunner } from '@/components/video/useGenerationRunner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  ANIMATION_TARGETS,
  ASPECT_RATIOS,
  DURATIONS,
  MOTION_INTENSITY,
  VIDEO_MODELS,
} from '@/lib/constants';
import { truncate } from '@/lib/promptBuilder';
import { createSavedPrompt, listGenerations } from '@/services/api';
import { cn } from '@/lib/utils';
import type { Generation } from '@/types/types';

export default function AnimationStudioPage() {
  const navigate = useNavigate();
  const { running, progress, error, result, startedAt, finishedAt, run, retry } = useGenerationRunner();

  const [sourceImage, setSourceImage] = useState<string | null>(null);
  const [targets, setTargets] = useState<string[]>(['facial']);
  const [motionIntensity, setMotionIntensity] = useState('balanced');
  const [direction, setDirection] = useState('');
  const [duration, setDuration] = useState(5);
  const [aspectRatio, setAspectRatio] = useState(ASPECT_RATIOS[0].id);

  const [history, setHistory] = useState<Generation[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [selected, setSelected] = useState<Generation | null>(null);
  const [savingPrompt, setSavingPrompt] = useState(false);

  const preview = selected ?? result;

  const composed = useMemo(() => {
    const fragments = ANIMATION_TARGETS.filter((target) => targets.includes(target.id)).map(
      (target) => target.prompt,
    );
    return [direction.trim(), ...fragments].filter(Boolean).join('. ');
  }, [direction, targets]);

  const loadHistory = useCallback(async () => {
    try {
      const rows = await listGenerations({ kind: 'video', limit: 24 });
      setHistory(rows.filter((row) => row.mode === 'image-to-video').slice(0, 8));
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const toggleTarget = (id: string) => {
    const active = targets.includes(id);
    if (active && targets.length === 1) {
      toast.error('Keep at least one animation target');
      return;
    }
    setTargets(active ? targets.filter((item) => item !== id) : [...targets, id]);
  };

  const canGenerate = Boolean(sourceImage) && targets.length > 0 && !running;

  const handleGenerate = async () => {
    if (!canGenerate || !sourceImage) return;
    setSelected(null);
    const generation = await run({
      kind: 'video',
      mode: 'image-to-video',
      prompt: composed,
      model: VIDEO_MODELS[0].id,
      aspectRatio,
      resolution: 'pro',
      duration,
      motionIntensity,
      referenceImageUrls: [sourceImage],
    });
    if (generation) {
      toast.success('Animation ready');
      void loadHistory();
    }
  };

  const handleRetry = async () => {
    setSelected(null);
    const generation = await retry();
    if (generation) {
      toast.success('Animation ready');
      void loadHistory();
    }
  };

  const handleSendToEditor = (generation: Generation) => {
    if (!generation.output_url) return;
    navigate('/editor', { state: { mediaUrl: generation.output_url, mediaType: 'video' } });
  };

  const handleSavePrompt = async (generation: Generation) => {
    setSavingPrompt(true);
    try {
      await createSavedPrompt({
        title: truncate(generation.prompt, 60),
        prompt: generation.prompt,
        category: 'character',
      });
      toast.success('Prompt saved to your library');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingPrompt(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Animation"
        title="Animation Studio"
        description="Bring a still frame to life. Choose what should move, add direction, and the studio composes the motion prompt for the engine."
      />

      <div className="grid gap-6 md:grid-cols-[380px_minmax(0,1fr)] md:items-start">
        <section className="min-w-0 rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="text-sm font-medium">Source &amp; motion</h2>
            <span className="text-[11px] text-muted-foreground">
              {targets.length} target{targets.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="space-y-5 p-4">
            <UploadDropzone
              label="Source image"
              hint="Drop a still — PNG, JPG or WEBP"
              value={sourceImage}
              onChange={setSourceImage}
            />

            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground">What should move</span>
              <div className="grid grid-cols-2 gap-1.5">
                {ANIMATION_TARGETS.map((target) => {
                  const active = targets.includes(target.id);
                  return (
                    <button
                      key={target.id}
                      type="button"
                      aria-pressed={active}
                      disabled={running}
                      onClick={() => toggleTarget(target.id)}
                      className={cn(
                        'flex min-h-11 items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition-colors',
                        active
                          ? 'border-primary bg-primary/15 text-foreground'
                          : 'border-border bg-muted/40 text-muted-foreground hover:border-primary/50 hover:text-foreground',
                        running && 'cursor-not-allowed opacity-50',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-muted-foreground/40',
                        )}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                      <span className="truncate">{target.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground">Motion intensity</span>
              <SegmentedControl
                ariaLabel="Motion intensity"
                options={MOTION_INTENSITY.map((item) => ({ id: item.id, label: item.label }))}
                value={motionIntensity}
                onChange={setMotionIntensity}
                disabled={running}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="animation-direction" className="text-xs font-medium text-muted-foreground">
                Extra direction
              </Label>
              <Textarea
                id="animation-direction"
                value={direction}
                onChange={(event) => setDirection(event.target.value)}
                rows={3}
                placeholder="She turns toward the window as the city lights flicker…"
                className="resize-none px-3 text-sm leading-relaxed"
              />
            </div>

            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Composed motion prompt
              </span>
              <p className="mt-2 max-h-24 overflow-y-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-foreground/90">
                {composed || 'Select a target to compose the motion prompt.'}
              </p>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground">Aspect ratio</span>
              <AspectRatioPicker value={aspectRatio} onChange={setAspectRatio} disabled={running} />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground">Duration</span>
              <SegmentedControl
                ariaLabel="Duration in seconds"
                options={DURATIONS.map((value) => ({ id: String(value), label: `${value}s` }))}
                value={String(duration)}
                onChange={(value) => setDuration(Number(value))}
                disabled={running}
              />
            </div>

            <div className="space-y-2">
              <Button
                type="button"
                onClick={handleGenerate}
                disabled={!canGenerate}
                className="h-12 w-full gap-2 text-sm"
              >
                {running ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {running ? progress?.message ?? 'Submitting…' : 'Animate image'}
              </Button>
              {!sourceImage && (
                <p className="text-center text-[11px] text-muted-foreground">
                  Upload a source image to start.
                </p>
              )}
            </div>
          </div>
        </section>

        <div className="min-w-0 space-y-5">
          {(running || error || progress) && (
            <GenerationProgressPanel
              status={progress?.status ?? null}
              message={progress?.message ?? ''}
              error={error}
              running={running}
              startedAt={startedAt}
              finishedAt={finishedAt}
              onRetry={handleRetry}
            />
          )}

          {!sourceImage && !preview ? (
            <EmptyState
              icon={Wand2}
              title="Upload a still to animate"
              description="Facial, body, camera and background motion are composed into the engine prompt once a source frame is in place."
            />
          ) : (
            <ResultPreview
              generation={preview}
              onSendToEditor={handleSendToEditor}
              onSavePrompt={handleSavePrompt}
              savingPrompt={savingPrompt}
              emptyTitle="Your animation appears here"
              emptyDescription="Pick the motion targets and generate — the animated clip plays in this panel."
            />
          )}

          <HistoryStrip
            items={history}
            activeId={preview?.id ?? null}
            onSelect={setSelected}
            loading={historyLoading}
            title="Recent animations"
            emptyLabel="Animated stills will collect here once you generate one."
          />
        </div>
      </div>
    </div>
  );
}
