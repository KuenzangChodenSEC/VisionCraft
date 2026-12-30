import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  Dices,
  Download,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { UploadDropzone } from '@/components/common/UploadDropzone';
import { PromptAssistant } from '@/components/common/PromptAssistant';
import { ImageResultTile } from '@/components/image/ImageResultTile';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { IMAGE_ASPECT_RATIOS, IMAGE_MODELS, RESOLUTIONS, STYLE_PRESETS } from '@/lib/constants';
import { describeCharacter, truncate } from '@/lib/promptBuilder';
import { createSavedPrompt, listCharacters, listGenerations } from '@/services/api';
import { runGenerationBatch, type GenerationInput } from '@/services/generation';
import { thumbnailUrl } from '@/services/storage';
import type { Generation, GenerationStatus } from '@/types/types';

type Mode = 'text' | 'image' | 'edit';

interface EditOperation {
  id: string;
  label: string;
  prompt: string;
  helper: string;
  placeholder: string;
}

const EDIT_OPERATIONS: EditOperation[] = [
  {
    id: 'background-removal',
    label: 'Background removal',
    prompt:
      'Remove the background completely, keep the subject with clean edges on a transparent-looking neutral backdrop',
    helper: 'Cuts the subject out and drops the backdrop.',
    placeholder: 'the subject is a woman in a red coat',
  },
  {
    id: 'enhance',
    label: 'Enhance',
    prompt: 'Enhance detail, sharpness and dynamic range while keeping the original composition',
    helper: 'Recovers detail, sharpness and dynamic range.',
    placeholder: 'keep the original grade, lift the shadows',
  },
  {
    id: 'upscale',
    label: 'Upscale',
    prompt: 'Upscale to high resolution, restore fine texture and micro detail, no artefacts',
    helper: 'Raises resolution and rebuilds fine texture.',
    placeholder: 'restore fabric texture and skin detail',
  },
  {
    id: 'inpaint',
    label: 'Inpaint',
    prompt: 'Repaint only the region described below, keep everything else pixel-identical',
    helper: 'Repaints only the region you describe.',
    placeholder: 'the sky above the skyline, replace with a violet storm',
  },
  {
    id: 'outpaint',
    label: 'Outpaint',
    prompt: 'Extend the canvas outward, continue the scene naturally beyond the original frame',
    helper: 'Extends the scene past the original frame.',
    placeholder: 'continue the street and buildings to the left',
  },
  {
    id: 'character',
    label: 'Character creation',
    prompt: 'Create a consistent character portrait, neutral studio lighting, full facial detail',
    helper: 'Builds a consistent character portrait.',
    placeholder: 'a courier in a frayed flight jacket',
  },
];

const RATIO_DIMENSIONS: Record<string, { width: number; height: number }> = {
  '1:1': { width: 14, height: 14 },
  '16:9': { width: 18, height: 10 },
  '9:16': { width: 10, height: 18 },
  '4:3': { width: 17, height: 13 },
  '3:4': { width: 13, height: 17 },
};

const PROGRESS_VALUE: Record<GenerationStatus, number> = {
  queued: 18,
  processing: 62,
  succeeded: 100,
  failed: 100,
};

interface StudioNavState {
  characterId?: string;
  characterPrompt?: string;
}

export default function ImageStudioPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const startedAtRef = useRef(0);
  const appliedStateRef = useRef(false);

  const [mode, setMode] = useState<Mode>('text');
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [seed, setSeed] = useState('');
  const [style, setStyle] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [resolution, setResolution] = useState('pro');
  const [variations, setVariations] = useState(1);
  const [referenceUrl, setReferenceUrl] = useState<string | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [operation, setOperation] = useState('enhance');
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [characterId, setCharacterId] = useState<string | null>(null);
  const [characterName, setCharacterName] = useState<string | null>(null);
  const [characterRefUrl, setCharacterRefUrl] = useState<string | null>(null);

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ status: GenerationStatus; message: string; index: number } | null>(
    null,
  );
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Generation[]>([]);
  const [recent, setRecent] = useState<Generation[]>([]);
  const [preview, setPreview] = useState<Generation | null>(null);
  const [savingPromptId, setSavingPromptId] = useState<string | null>(null);

  const activeOperation = EDIT_OPERATIONS.find((item) => item.id === operation) ?? EDIT_OPERATIONS[0];

  const loadRecent = useCallback(async () => {
    try {
      const rows = await listGenerations({ kind: 'image', limit: 12 });
      setRecent(rows.filter((row) => row.status === 'succeeded' && row.output_url).slice(0, 8));
    } catch {
      /* the recent strip is optional */
    }
  }, []);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  useEffect(() => {
    if (appliedStateRef.current) return;
    appliedStateRef.current = true;
    const state = location.state as StudioNavState | null;
    if (!state?.characterId) return;

    const incomingId = state.characterId;
    setCharacterId(incomingId);
    if (state.characterPrompt) setPrompt(state.characterPrompt);

    void listCharacters()
      .then((characters) => {
        const found = characters.find((item) => item.id === incomingId);
        if (!found) return;
        setCharacterName(found.name);
        if (found.reference_image_url) setCharacterRefUrl(found.reference_image_url);
        if (!state.characterPrompt) setPrompt(describeCharacter(found));
      })
      .catch(() => {
        /* the character chip still shows the id-based reference */
      });

    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const needsSource = mode !== 'text';
  const sourceReady = mode === 'image' ? Boolean(referenceUrl) : mode === 'edit' ? Boolean(sourceUrl) : true;
  const canGenerate = prompt.trim().length > 0 && sourceReady && !running;

  const buildInput = (): GenerationInput => {
    const trimmed = prompt.trim();
    const finalPrompt =
      mode === 'edit'
        ? `${activeOperation.prompt}. ${trimmed}`
        : mode === 'image'
          ? `Transform the reference image: ${trimmed}`
          : trimmed;

    const references: string[] = [];
    if (mode === 'image' && referenceUrl) references.push(referenceUrl);
    if (mode === 'edit' && sourceUrl) references.push(sourceUrl);
    if (characterRefUrl && !references.includes(characterRefUrl)) references.push(characterRefUrl);

    const parsedSeed = Number(seed);
    const safeSeed = seed.trim() && Number.isFinite(parsedSeed) && parsedSeed > 0 ? parsedSeed : undefined;

    return {
      kind: 'image',
      mode: mode === 'text' ? 'text-to-image' : mode === 'image' ? 'image-to-image' : `edit-${activeOperation.id}`,
      prompt: finalPrompt,
      negativePrompt: negativePrompt.trim() || undefined,
      model: IMAGE_MODELS[0].id,
      aspectRatio,
      resolution,
      seed: safeSeed,
      style: style ?? undefined,
      characterId,
      referenceImageUrls: references,
      metadata: {
        operation: mode === 'edit' ? activeOperation.id : null,
        variations,
        sourceImage: mode === 'edit' ? sourceUrl : null,
      },
    };
  };

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setError(null);
    setRunning(true);
    setElapsed(0);
    startedAtRef.current = Date.now();
    setProgress({ status: 'queued', message: 'Sending the request to the engine', index: 0 });

    const input = buildInput();

    try {
      const created = await runGenerationBatch(input, variations, (index, update) => {
        setProgress({ status: update.status, message: update.message, index });
        if (update.status === 'succeeded' && update.generation.output_url) {
          setResults((prev) =>
            prev.some((item) => item.id === update.generation.id) ? prev : [update.generation, ...prev],
          );
        }
      });

      setResults((prev) => {
        const merged = [...prev];
        for (const item of created) {
          if (!merged.some((row) => row.id === item.id)) merged.unshift(item);
        }
        return merged;
      });
      setProgress({
        status: 'succeeded',
        message: variations > 1 ? `${created.length} variations rendered` : 'Image rendered',
        index: variations - 1,
      });
      toast.success(variations > 1 ? `${created.length} variations ready` : 'Image ready');
      void loadRecent();
    } catch (err) {
      const message = (err as Error).message || 'Generation failed';
      setError(message);
      setProgress({ status: 'failed', message, index: 0 });
      void loadRecent();
    } finally {
      setRunning(false);
    }
  };

  const handleSavePrompt = async (generation: Generation) => {
    setSavingPromptId(generation.id);
    try {
      await createSavedPrompt({
        title: truncate(generation.prompt, 60),
        prompt: generation.prompt,
        category: generation.style ?? 'cinematic',
      });
      toast.success('Prompt saved to your library');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingPromptId(null);
    }
  };

  const handleSendToVideo = (generation: Generation) => {
    if (!generation.output_url) return;
    navigate('/video', { state: { mediaUrl: generation.output_url, mediaType: 'image' } });
  };

  const handleUseAsReference = (generation: Generation) => {
    if (!generation.output_url) return;
    if (mode === 'edit') {
      setSourceUrl(generation.output_url);
      toast.success('Loaded as the edit source');
    } else {
      setReferenceUrl(generation.output_url);
      if (mode === 'text') setMode('image');
      toast.success('Loaded as the reference image');
    }
    setPreview(null);
  };

  const detachCharacter = () => {
    setCharacterId(null);
    setCharacterName(null);
    setCharacterRefUrl(null);
  };

  const promptLabel =
    mode === 'edit'
      ? activeOperation.id === 'inpaint'
        ? 'Region to repaint'
        : 'Extra direction'
      : mode === 'image'
        ? 'Describe the transformation'
        : 'Prompt';

  const promptPlaceholder =
    mode === 'edit'
      ? activeOperation.placeholder
      : mode === 'image'
        ? 'turn this photo into a cinematic night scene with neon reflections'
        : 'a lone astronaut standing in a violet nebula, volumetric light, 85mm lens';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="AI Image"
        title="Image Studio"
        description="Generate stills from text, transform a reference, or retouch an existing frame. Every render is a real engine call."
        actions={
          <Badge variant="secondary" className="gap-1.5 px-3 py-1.5 text-xs">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            {IMAGE_MODELS[0].label}
          </Badge>
        }
      />

      <div className="grid gap-6 md:grid-cols-[380px_minmax(0,1fr)] md:items-start">
        <Card className="h-fit">
          <CardContent className="space-y-5 p-4 md:p-5">
            <Tabs value={mode} onValueChange={(value) => setMode(value as Mode)}>
              <TabsList className="grid h-auto w-full grid-cols-3 gap-1 p-1">
                <TabsTrigger value="text" className="min-h-11 whitespace-normal px-1 py-2 text-[11px] leading-tight">
                  Text to Image
                </TabsTrigger>
                <TabsTrigger value="image" className="min-h-11 whitespace-normal px-1 py-2 text-[11px] leading-tight">
                  Image to Image
                </TabsTrigger>
                <TabsTrigger value="edit" className="min-h-11 whitespace-normal px-1 py-2 text-[11px] leading-tight">
                  Edit
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {mode === 'image' && (
              <UploadDropzone
                label="Reference image"
                hint="Drop the image you want to transform"
                value={referenceUrl}
                onChange={setReferenceUrl}
              />
            )}

            {mode === 'edit' && (
              <div className="space-y-3">
                <UploadDropzone
                  label="Source image"
                  hint="Drop the image you want to edit"
                  value={sourceUrl}
                  onChange={setSourceUrl}
                />
                <div className="space-y-2">
                  <span className="text-xs font-medium text-muted-foreground">Operation</span>
                  <div className="grid grid-cols-2 gap-2">
                    {EDIT_OPERATIONS.map((item) => {
                      const active = item.id === operation;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setOperation(item.id)}
                          aria-pressed={active}
                          className={`min-h-12 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'border-primary bg-primary/10'
                              : 'border-border bg-muted/30 hover:border-primary/50'
                          }`}
                        >
                          <span
                            className={`block text-[11px] font-medium leading-tight ${
                              active ? 'text-foreground' : 'text-muted-foreground'
                            }`}
                          >
                            {item.label}
                          </span>
                          <span className="mt-0.5 block text-[10px] font-normal leading-snug text-muted-foreground">
                            {item.helper}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {characterId && (
              <div className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2">
                <UserRound className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 truncate text-[11px] text-foreground">
                  {characterName ? `Character: ${characterName}` : 'Character reference attached'}
                </span>
                <button
                  type="button"
                  onClick={detachCharacter}
                  className="shrink-0 text-muted-foreground transition-colors hover:text-destructive"
                  aria-label="Detach character reference"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="image-prompt" className="text-xs font-medium text-muted-foreground">
                  {promptLabel}
                </Label>
                <PromptAssistant value={prompt} onApply={setPrompt} />
              </div>
              <Textarea
                id="image-prompt"
                ref={promptRef}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={4}
                placeholder={promptPlaceholder}
                className="px-3 text-sm"
              />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground">Aspect ratio</span>
              <div className="grid grid-cols-5 gap-1.5">
                {IMAGE_ASPECT_RATIOS.map((ratio) => {
                  const active = ratio.id === aspectRatio;
                  const dims = RATIO_DIMENSIONS[ratio.id] ?? { width: 14, height: 14 };
                  return (
                    <button
                      key={ratio.id}
                      type="button"
                      onClick={() => setAspectRatio(ratio.id)}
                      aria-pressed={active}
                      title={ratio.hint}
                      className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg border text-[10px] tabular-nums transition-colors ${
                        active
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-muted/30 text-muted-foreground hover:border-primary/50 hover:text-foreground'
                      }`}
                    >
                      <span
                        className="rounded-[2px] border border-current"
                        style={{ width: dims.width, height: dims.height }}
                        aria-hidden
                      />
                      {ratio.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground">Resolution</span>
              <div className="grid grid-cols-3 gap-1.5">
                {RESOLUTIONS.map((item) => {
                  const active = item.id === resolution;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setResolution(item.id)}
                      aria-pressed={active}
                      className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg border text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-muted/30 text-muted-foreground hover:border-primary/50 hover:text-foreground'
                      }`}
                    >
                      {item.label}
                      <span className="text-[10px] font-normal text-muted-foreground">{item.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Style preset</span>
                {style && (
                  <button
                    type="button"
                    onClick={() => setStyle(null)}
                    className="text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {STYLE_PRESETS.map((preset) => {
                  const active = style === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setStyle(active ? null : preset.id)}
                      aria-pressed={active}
                      className={`flex min-h-10 items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-muted/30 text-muted-foreground hover:border-primary/50 hover:text-foreground'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-primary' : 'bg-muted-foreground/50'}`}
                      />
                      <span className="truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Variations</span>
                <span className="text-[11px] tabular-nums text-muted-foreground/70">
                  {variations} render{variations > 1 ? 's' : ''}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((count) => {
                  const active = variations === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setVariations(count)}
                      aria-pressed={active}
                      className={`min-h-12 rounded-lg border text-xs font-medium tabular-nums transition-colors ${
                        active
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-muted/30 text-muted-foreground hover:border-primary/50 hover:text-foreground'
                      }`}
                    >
                      {count}
                    </button>
                  );
                })}
              </div>
              {variations > 1 && (
                <p className="text-pretty text-[11px] leading-relaxed text-muted-foreground">
                  Each variation is a separate engine render, so this takes {variations}× longer.
                </p>
              )}
            </div>

            <div className="rounded-lg border border-border">
              <button
                type="button"
                onClick={() => setAdvancedOpen((open) => !open)}
                aria-expanded={advancedOpen}
                className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-xs font-medium"
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
                  Advanced
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-muted-foreground transition-transform ${advancedOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {advancedOpen && (
                <div className="space-y-3 border-t border-border p-3">
                  <div className="space-y-2">
                    <Label htmlFor="negative-prompt" className="text-xs font-medium text-muted-foreground">
                      Negative prompt
                    </Label>
                    <Textarea
                      id="negative-prompt"
                      value={negativePrompt}
                      onChange={(event) => setNegativePrompt(event.target.value)}
                      rows={2}
                      placeholder="blurry, extra fingers, watermark, text"
                      className="px-3 text-xs"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="seed" className="text-xs font-medium text-muted-foreground">
                      Seed
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="seed"
                        type="number"
                        min={1}
                        value={seed}
                        onChange={(event) => setSeed(event.target.value)}
                        placeholder="Random"
                        className="h-10"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-10 w-10 shrink-0"
                        onClick={() => setSeed(String(Math.floor(Math.random() * 999999) + 1))}
                        aria-label="Randomise seed"
                      >
                        <Dices className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={!canGenerate}
                className="h-12 w-full gap-2 text-sm"
              >
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {running ? 'Rendering…' : variations > 1 ? `Generate ${variations} variations` : 'Generate image'}
              </Button>
              {!prompt.trim() && (
                <p className="text-center text-[11px] text-muted-foreground">Add a prompt to start.</p>
              )}
              {needsSource && !sourceReady && (
                <p className="text-center text-[11px] text-muted-foreground">
                  Upload a {mode === 'image' ? 'reference' : 'source'} image to continue.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Generation failed</AlertTitle>
              <AlertDescription>
                <p className="text-pretty text-xs leading-relaxed">{error}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleGenerate()}
                  disabled={!canGenerate}
                  className="mt-3 gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {progress && (
            <Card>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    {progress.status === 'succeeded' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                    ) : progress.status === 'failed' ? (
                      <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
                    ) : (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                    )}
                    <span className="truncate text-xs font-medium capitalize">{progress.status}</span>
                  </div>
                  <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{elapsed}s</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${
                      progress.status === 'failed' ? 'bg-destructive' : 'bg-primary'
                    } ${running ? 'animate-pulse' : ''}`}
                    style={{ width: `${PROGRESS_VALUE[progress.status]}%` }}
                  />
                </div>
                <p className="text-pretty text-[11px] leading-relaxed text-muted-foreground">
                  {progress.message}
                  {variations > 1 && running
                    ? ` · variation ${Math.min(progress.index + 1, variations)} of ${variations}`
                    : ''}
                </p>
              </CardContent>
            </Card>
          )}

          {results.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {results.map((generation) => (
                <ImageResultTile
                  key={generation.id}
                  generation={generation}
                  onPreview={setPreview}
                  onSendToVideo={handleSendToVideo}
                  onSavePrompt={(item) => void handleSavePrompt(item)}
                  onUseAsReference={handleUseAsReference}
                  savingPrompt={savingPromptId === generation.id}
                />
              ))}
            </div>
          ) : running ? (
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: Math.min(variations, 4) }).map((_, index) => (
                <Skeleton key={index} className="aspect-[4/3] w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={ImageIcon}
              title="No images yet"
              description="Describe a scene, pick a ratio and a style, then generate. Results land here with download, video and reference actions."
              action={
                <Button type="button" variant="outline" onClick={() => promptRef.current?.focus()}>
                  Write your first prompt
                </Button>
              }
            />
          )}
        </div>
      </div>

      {recent.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-balance text-sm font-semibold tracking-tight">Recent images</h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigate('/creations')}
              className="gap-1.5 text-xs"
            >
              View all
            </Button>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {recent.map((generation) => (
              <button
                key={generation.id}
                type="button"
                onClick={() => setPreview(generation)}
                className="group w-32 shrink-0 overflow-hidden rounded-lg border border-border bg-muted transition-colors hover:border-primary/50"
                aria-label="Open recent image"
              >
                <img
                  src={thumbnailUrl(generation.output_url ?? '', 320)}
                  alt={truncate(generation.prompt, 60)}
                  loading="lazy"
                  className="aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </button>
            ))}
          </div>
        </section>
      )}

      <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Generated image</DialogTitle>
            <DialogDescription className="text-pretty text-xs leading-relaxed">
              {preview ? truncate(preview.prompt, 220) : ''}
            </DialogDescription>
          </DialogHeader>

          {preview?.output_url && (
            <img
              src={preview.output_url}
              alt={truncate(preview.prompt, 80)}
              className="w-full rounded-lg border border-border bg-muted object-contain"
            />
          )}

          {preview && (
            <div className="flex flex-wrap gap-2">
              {preview.output_url && (
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <a href={preview.output_url} download target="_blank" rel="noreferrer">
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => handleSendToVideo(preview)}
              >
                <Clapperboard className="h-3.5 w-3.5" />
                Send to video
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => void handleSavePrompt(preview)}
                disabled={savingPromptId === preview.id}
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                Save prompt
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => handleUseAsReference(preview)}
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Use as reference
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
