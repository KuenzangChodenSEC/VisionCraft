import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Aperture, Copy, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { CameraMotionPicker } from '@/components/common/CameraMotionPicker';
import { PageHeader } from '@/components/common/PageHeader';
import { UploadDropzone } from '@/components/common/UploadDropzone';
import { AspectRatioPicker } from '@/components/video/AspectRatioPicker';
import { GenerationProgressPanel } from '@/components/video/GenerationProgressPanel';
import { HistoryStrip } from '@/components/video/HistoryStrip';
import { ResultPreview } from '@/components/video/ResultPreview';
import { SegmentedControl } from '@/components/video/SegmentedControl';
import { useGenerationRunner } from '@/components/video/useGenerationRunner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  ASPECT_RATIOS,
  CAMERA_MOTIONS,
  DURATIONS,
  MOTION_INTENSITY,
  RESOLUTIONS,
  VIDEO_MODELS,
} from '@/lib/constants';
import { buildPrompt, truncate } from '@/lib/promptBuilder';
import { createSavedPrompt, listGenerations } from '@/services/api';
import { cn } from '@/lib/utils';
import type { Generation } from '@/types/types';

export default function CinemaStudioPage() {
  const navigate = useNavigate();
  const { running, progress, error, result, startedAt, finishedAt, run, retry } = useGenerationRunner();

  const [subject, setSubject] = useState('');
  const [cameraMotion, setCameraMotion] = useState<string | null>('dolly-in');
  const [motionIntensity, setMotionIntensity] = useState('balanced');
  const [aspectRatio, setAspectRatio] = useState(ASPECT_RATIOS[0].id);
  const [duration, setDuration] = useState(5);
  const [resolution, setResolution] = useState('pro');
  const [reference, setReference] = useState<string | null>(null);

  const [history, setHistory] = useState<Generation[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [selected, setSelected] = useState<Generation | null>(null);
  const [savingPrompt, setSavingPrompt] = useState(false);

  const preview = selected ?? result;

  const composed = useMemo(
    () =>
      buildPrompt({
        prompt: subject.trim() || 'Your subject appears here',
        cameraMotion,
        motionIntensity,
      }),
    [subject, cameraMotion, motionIntensity],
  );

  const loadHistory = useCallback(async () => {
    try {
      const rows = await listGenerations({ kind: 'video', limit: 24 });
      setHistory(rows.filter((row) => Boolean(row.camera_motion)).slice(0, 8));
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const canGenerate = subject.trim().length > 0 && Boolean(cameraMotion) && !running;

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setSelected(null);
    const generation = await run({
      kind: 'video',
      mode: reference ? 'image-to-video' : 'text-to-video',
      prompt: subject.trim(),
      model: VIDEO_MODELS[0].id,
      aspectRatio,
      resolution,
      duration,
      cameraMotion: cameraMotion ?? undefined,
      motionIntensity,
      referenceImageUrls: reference ? [reference] : [],
    });
    if (generation) {
      toast.success('Camera move rendered');
      void loadHistory();
    }
  };

  const handleRetry = async () => {
    setSelected(null);
    const generation = await retry();
    if (generation) {
      toast.success('Camera move rendered');
      void loadHistory();
    }
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(composed);
      toast.success('Prompt copied');
    } catch {
      toast.error('Could not copy the prompt');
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
        category: 'camera',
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
        eyebrow="Cinema Studio"
        title="Camera language, composed"
        description="Choose a movement, write the subject, and the studio folds the exact camera phrasing into the engine prompt before it renders."
      />

      <section className="relative overflow-hidden rounded-xl border border-border bg-card p-4 md:p-5">
        <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-primary/20 blur-3xl" />
        <div className="relative flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted">
              <Aperture className="h-5 w-5 text-primary" />
            </span>
            <div className="min-w-0">
              <p className="text-balance text-sm font-medium">
                Camera language is composed into the engine prompt
              </p>
              <p className="mt-1 text-pretty text-xs leading-relaxed text-muted-foreground">
                Dolly, crane, orbit and handheld phrasing is appended automatically — no manual prompt
                surgery, and the composed text stays visible while you build the shot.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-1.5">
            <Badge variant="outline" className="text-[10px]">
              16 movements
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              Live prompt preview
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              Image-to-video
            </Badge>
          </div>
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,400px)] md:items-start">
        <div className="min-w-0 space-y-5">
          <section className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <h2 className="text-sm font-medium">Shot builder</h2>
              <span className="text-[11px] text-muted-foreground">
                {cameraMotion
                  ? CAMERA_MOTIONS.find((item) => item.id === cameraMotion)?.label
                  : 'No movement selected'}
              </span>
            </div>

            <div className="space-y-5 p-4">
              <div className="space-y-2">
                <span className="text-xs font-medium text-muted-foreground">Camera movement</span>
                <CameraMotionPicker value={cameraMotion} onChange={setCameraMotion} disabled={running} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="cinema-subject" className="text-xs font-medium text-muted-foreground">
                  Subject
                </Label>
                <Textarea
                  id="cinema-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  rows={3}
                  placeholder="A courier stepping out of a rain-soaked tram, neon signage behind her…"
                  className="resize-none px-3 text-sm leading-relaxed"
                />
              </div>

              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Composed engine prompt
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1.5 px-2 text-[11px]"
                    onClick={copyPrompt}
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </Button>
                </div>
                <p className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-foreground/90">
                  {composed}
                </p>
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
                <span className="text-xs font-medium text-muted-foreground">Aspect ratio</span>
                <AspectRatioPicker value={aspectRatio} onChange={setAspectRatio} disabled={running} />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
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
                  <span className="text-xs font-medium text-muted-foreground">Resolution</span>
                  <SegmentedControl
                    ariaLabel="Resolution"
                    options={RESOLUTIONS}
                    value={resolution}
                    onChange={setResolution}
                    disabled={running}
                  />
                </div>
              </div>

              <UploadDropzone
                label="Reference frame"
                hint="Optional — turns this into an image-to-video move"
                value={reference}
                onChange={setReference}
              />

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
                {running ? progress?.message ?? 'Submitting…' : 'Render camera move'}
              </Button>
            </div>
          </section>

        </div>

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

          <ResultPreview
            generation={preview}
            onSendToEditor={handleSendToEditor}
            onSavePrompt={handleSavePrompt}
            savingPrompt={savingPrompt}
            emptyTitle="The shot lands here"
            emptyDescription="Pick a movement, describe the subject and render — the finished camera move plays in this panel."
          />

          <HistoryStrip
            items={history}
            activeId={preview?.id ?? null}
            onSelect={setSelected}
            loading={historyLoading}
            title="Recent cinema renders"
            emptyLabel="Camera-move renders will collect here once you generate one."
          />
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-sm font-medium">Movement library</h2>
          <span className="text-[11px] text-muted-foreground">Tap a card to load it into the shot</span>
        </div>
        <div className="grid grid-cols-2 gap-2 p-4 md:grid-cols-4">
          {CAMERA_MOTIONS.map((motion) => {
            const active = cameraMotion === motion.id;
            return (
              <button
                key={motion.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCameraMotion(motion.id)}
                className={cn(
                  'flex min-h-20 flex-col gap-1 rounded-lg border p-2.5 text-left transition-colors',
                  active
                    ? 'border-primary bg-primary/10'
                    : 'border-border bg-muted/30 hover:border-primary/50',
                )}
              >
                <span className="flex items-center justify-between gap-1.5">
                  <span className="truncate text-[11px] font-medium">{motion.label}</span>
                  <span className="shrink-0 text-[9px] uppercase tracking-wide text-muted-foreground">
                    {motion.group}
                  </span>
                </span>
                <span className="line-clamp-2 text-pretty text-[10px] leading-relaxed text-muted-foreground">
                  {motion.prompt}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
