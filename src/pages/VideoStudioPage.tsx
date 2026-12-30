import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Dices,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Type,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { PromptAssistant } from '@/components/common/PromptAssistant';
import { UploadDropzone } from '@/components/common/UploadDropzone';
import { AspectRatioPicker } from '@/components/video/AspectRatioPicker';
import { GenerationProgressPanel } from '@/components/video/GenerationProgressPanel';
import { HistoryStrip } from '@/components/video/HistoryStrip';
import { ResultPreview } from '@/components/video/ResultPreview';
import { SegmentedControl } from '@/components/video/SegmentedControl';
import { useGenerationRunner } from '@/components/video/useGenerationRunner';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  ASPECT_RATIOS,
  DURATIONS,
  FRAME_RATES,
  RESOLUTIONS,
  STYLE_PRESETS,
  VIDEO_MODELS,
} from '@/lib/constants';
import { truncate } from '@/lib/promptBuilder';
import { createSavedPrompt, listGenerations } from '@/services/api';
import { cn } from '@/lib/utils';
import type { Generation } from '@/types/types';

const PROMPT_LIMIT = 1200;

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {hint && <span className="text-[10px] text-muted-foreground/70">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export default function VideoStudioPage() {
  const navigate = useNavigate();
  const { running, progress, error, result, startedAt, finishedAt, run, retry } = useGenerationRunner();

  const [mode, setMode] = useState<'text-to-video' | 'image-to-video'>('text-to-video');
  const [prompt, setPrompt] = useState('');
  const [firstFrame, setFirstFrame] = useState<string | null>(null);
  const [lastFrame, setLastFrame] = useState<string | null>(null);
  const [model, setModel] = useState(VIDEO_MODELS[0].id);
  const [aspectRatio, setAspectRatio] = useState(ASPECT_RATIOS[0].id);
  const [resolution, setResolution] = useState('pro');
  const [duration, setDuration] = useState(5);
  const [fps, setFps] = useState(FRAME_RATES[0]);
  const [style, setStyle] = useState<string | null>('cinematic');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [seed, setSeed] = useState('');
  const [sound, setSound] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [history, setHistory] = useState<Generation[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [selected, setSelected] = useState<Generation | null>(null);
  const [savingPrompt, setSavingPrompt] = useState(false);

  const activeModel = VIDEO_MODELS.find((item) => item.id === model) ?? VIDEO_MODELS[0];
  const preview = selected ?? result;

  const loadHistory = useCallback(async () => {
    try {
      const rows = await listGenerations({ kind: 'video', limit: 8 });
      setHistory(rows);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const canGenerate =
    prompt.trim().length > 0 && (mode === 'text-to-video' || Boolean(firstFrame)) && !running;

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setSelected(null);
    const generation = await run({
      kind: 'video',
      mode,
      prompt: prompt.trim(),
      negativePrompt: negativePrompt.trim() || undefined,
      model,
      aspectRatio,
      resolution,
      duration,
      fps,
      seed: seed.trim() ? Number(seed) : undefined,
      style: style ?? undefined,
      sound,
      referenceImageUrls: mode === 'image-to-video' && firstFrame ? [firstFrame] : [],
      lastFrameUrl: mode === 'image-to-video' && lastFrame ? lastFrame : undefined,
    });
    if (generation) {
      toast.success('Video ready');
      void loadHistory();
    }
  };

  const handleRetry = async () => {
    setSelected(null);
    const generation = await retry();
    if (generation) {
      toast.success('Video ready');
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
        category: 'video',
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
        eyebrow="AI Video"
        title="Video Studio"
        description="Direct a shot from a written idea or animate a still frame. Every render is stored in your library the moment the engine delivers it."
      />

      <div className="grid gap-6 md:grid-cols-[380px_minmax(0,1fr)] md:items-start">
        <section className="min-w-0 rounded-xl border border-border bg-card">
          <Tabs value={mode} onValueChange={(value) => setMode(value as typeof mode)}>
            <div className="border-b border-border p-3">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="text-to-video" className="gap-1.5 text-xs">
                  <Type className="h-3.5 w-3.5" />
                  Text to Video
                </TabsTrigger>
                <TabsTrigger value="image-to-video" className="gap-1.5 text-xs">
                  <ImageIcon className="h-3.5 w-3.5" />
                  Image to Video
                </TabsTrigger>
              </TabsList>
            </div>
          </Tabs>

          <div className="space-y-5 p-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="video-prompt" className="text-xs font-medium text-muted-foreground">
                  Prompt
                </Label>
                <PromptAssistant value={prompt} onApply={setPrompt} />
              </div>
              <Textarea
                id="video-prompt"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value.slice(0, PROMPT_LIMIT))}
                rows={5}
                placeholder="A lone rider crossing a rain-soaked neon alley, reflections on wet asphalt, slow push in…"
                className="resize-none px-3 text-sm leading-relaxed"
              />
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="text-pretty">Subject, action, light and mood.</span>
                <span className="shrink-0 tabular-nums">
                  {prompt.length}/{PROMPT_LIMIT}
                </span>
              </div>
            </div>

            {mode === 'image-to-video' && (
              <div className="grid grid-cols-2 gap-3">
                <UploadDropzone
                  label="First frame"
                  hint="Required — the clip starts here"
                  value={firstFrame}
                  onChange={setFirstFrame}
                />
                <UploadDropzone
                  label="Last frame"
                  hint="Optional — where the clip lands"
                  value={lastFrame}
                  onChange={setLastFrame}
                />
              </div>
            )}

            <Field label="Model">
              <Select value={model} onValueChange={setModel}>
                <SelectTrigger className="h-10">
                  <SelectValue placeholder="Choose a model" />
                </SelectTrigger>
                <SelectContent>
                  {VIDEO_MODELS.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-pretty text-[11px] leading-relaxed text-muted-foreground">
                {activeModel.description}
              </p>
            </Field>

            <Field label="Aspect ratio">
              <AspectRatioPicker value={aspectRatio} onChange={setAspectRatio} disabled={running} />
            </Field>

            <Field label="Resolution">
              <SegmentedControl
                ariaLabel="Resolution"
                options={RESOLUTIONS}
                value={resolution}
                onChange={setResolution}
                disabled={running}
              />
            </Field>

            <Field label="Duration">
              <SegmentedControl
                ariaLabel="Duration in seconds"
                options={DURATIONS.map((value) => ({ id: String(value), label: `${value}s` }))}
                value={String(duration)}
                onChange={(value) => setDuration(Number(value))}
                disabled={running}
              />
            </Field>

            <Field label="Frame rate" hint="Advisory">
              <SegmentedControl
                ariaLabel="Frame rate"
                options={FRAME_RATES.map((value) => ({ id: String(value), label: `${value} fps` }))}
                value={String(fps)}
                onChange={(value) => setFps(Number(value))}
                disabled={running}
              />
              <p className="text-pretty text-[11px] leading-relaxed text-muted-foreground">
                Recorded with the render — the engine renders at its own cadence.
              </p>
            </Field>

            <Field label="Style preset">
              <div className="grid grid-cols-2 gap-1.5">
                {STYLE_PRESETS.map((preset) => {
                  const active = style === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      disabled={running}
                      onClick={() => setStyle(active ? null : preset.id)}
                      className={cn(
                        'flex min-h-10 items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition-colors',
                        active
                          ? 'border-primary bg-primary/15 text-foreground'
                          : 'border-border bg-muted/40 text-muted-foreground hover:border-primary/50 hover:text-foreground',
                        running && 'cursor-not-allowed opacity-50',
                      )}
                    >
                      <span
                        className={cn(
                          'h-2 w-2 shrink-0 rounded-full',
                          active ? 'bg-primary' : 'bg-muted-foreground/40',
                        )}
                      />
                      <span className="truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </Field>

            <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full justify-between px-0 text-xs text-muted-foreground hover:bg-transparent hover:text-foreground"
                >
                  Advanced settings
                  <ChevronDown
                    className={cn('h-4 w-4 transition-transform', advancedOpen && 'rotate-180')}
                  />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-4 pt-3">
                <div className="space-y-2">
                  <Label htmlFor="video-negative" className="text-xs font-medium text-muted-foreground">
                    Negative prompt
                  </Label>
                  <Textarea
                    id="video-negative"
                    value={negativePrompt}
                    onChange={(event) => setNegativePrompt(event.target.value)}
                    rows={2}
                    placeholder="blurry, distorted hands, watermark, text overlay"
                    className="resize-none px-3 text-sm"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="video-seed" className="text-xs font-medium text-muted-foreground">
                    Seed
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="video-seed"
                      inputMode="numeric"
                      value={seed}
                      onChange={(event) => setSeed(event.target.value.replace(/\D/g, '').slice(0, 9))}
                      placeholder="Random"
                      className="h-10"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-10 w-10 shrink-0"
                      aria-label="Randomise seed"
                      onClick={() => setSeed(String(Math.floor(Math.random() * 999999)))}
                    >
                      <Dices className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-pretty text-[11px] leading-relaxed text-muted-foreground">
                    Stored with the render so a shot can be reproduced.
                  </p>
                </div>

                <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3">
                  <div className="min-w-0">
                    <Label htmlFor="video-sound" className="text-xs font-medium">
                      Engine audio
                    </Label>
                    <p className="mt-0.5 text-pretty text-[11px] leading-relaxed text-muted-foreground">
                      Let the engine synthesise ambience and effects.
                    </p>
                  </div>
                  <Switch id="video-sound" checked={sound} onCheckedChange={setSound} />
                </div>
              </CollapsibleContent>
            </Collapsible>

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
                {running ? progress?.message ?? 'Submitting…' : 'Generate video'}
              </Button>
              {mode === 'image-to-video' && !firstFrame && (
                <p className="text-center text-[11px] text-muted-foreground">
                  Add a first frame to start the clip.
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

          <ResultPreview
            generation={preview}
            onSendToEditor={handleSendToEditor}
            onSavePrompt={handleSavePrompt}
            savingPrompt={savingPrompt}
          />

          <HistoryStrip
            items={history}
            activeId={preview?.id ?? null}
            onSelect={setSelected}
            loading={historyLoading}
            title="Recent video renders"
            emptyLabel="Your finished clips will appear here — generate one to start the strip."
          />
        </div>
      </div>
    </div>
  );
}
