import { Copy, Download, Eye, EyeOff, Scissors, Star, Wand2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Param } from '@/components/library/Param';
import { copyText } from '@/components/library/clipboard';
import { formatDateTime, humanize, styleLabel } from '@/components/library/format';
import { truncate } from '@/lib/promptBuilder';
import type { Generation } from '@/types/types';

interface GenerationDetailDialogProps {
  generation: Generation | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggleFavorite: (generation: Generation) => void;
  onTogglePublic: (generation: Generation) => void;
  onRemix: (generation: Generation) => void;
  onSendToEditor: (generation: Generation) => void;
}

export function GenerationDetailDialog({
  generation,
  open,
  onOpenChange,
  onToggleFavorite,
  onTogglePublic,
  onRemix,
  onSendToEditor,
}: GenerationDetailDialogProps) {
  const mediaUrl = generation?.output_url ?? generation?.thumbnail_url ?? '';
  const isVideo = generation?.kind === 'video';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-3xl">
        {generation && (
          <>
            <DialogHeader>
              <div className="flex items-start justify-between gap-3 pr-6">
                <div className="min-w-0">
                  <DialogTitle className="text-balance">Creation details</DialogTitle>
                  <DialogDescription>{formatDateTime(generation.created_at)}</DialogDescription>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={generation.is_favorite ? 'Remove from favourites' : 'Add to favourites'}
                    onClick={() => onToggleFavorite(generation)}
                  >
                    <Star className={generation.is_favorite ? 'h-4 w-4 fill-primary text-primary' : 'h-4 w-4'} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={generation.is_public ? 'Make private' : 'Share to community'}
                    onClick={() => onTogglePublic(generation)}
                  >
                    {generation.is_public ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </DialogHeader>

            <div className="overflow-hidden rounded-lg border border-border bg-muted">
              {mediaUrl ? (
                isVideo ? (
                  <video
                    src={mediaUrl}
                    controls
                    playsInline
                    className="max-h-[45dvh] w-full bg-background object-contain"
                  />
                ) : (
                  <img
                    src={mediaUrl}
                    alt={truncate(generation.prompt, 90)}
                    className="max-h-[45dvh] w-full object-contain"
                  />
                )
              ) : (
                <div className="flex aspect-video items-center justify-center px-4 text-center text-xs leading-relaxed text-muted-foreground">
                  {generation.status === 'failed'
                    ? generation.error_message ?? 'This render failed before producing media.'
                    : 'This render has no media yet.'}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">
                {generation.kind}
              </Badge>
              <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
                {generation.status}
              </Badge>
              {generation.is_public && (
                <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">
                  shared
                </Badge>
              )}
              {generation.is_favorite && (
                <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">
                  favourite
                </Badge>
              )}
            </div>

            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Prompt</p>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1.5 px-2"
                  onClick={() => void copyText(generation.prompt, 'Prompt copied')}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </Button>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-pretty text-sm leading-relaxed">{generation.prompt}</p>
            </div>

            {generation.negative_prompt && (
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Negative prompt
                </p>
                <p className="mt-1 whitespace-pre-wrap text-pretty text-xs leading-relaxed text-muted-foreground">
                  {generation.negative_prompt}
                </p>
              </div>
            )}

            <Separator />

            <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-3">
              <Param label="Model" value={generation.model ?? '—'} />
              <Param label="Aspect ratio" value={generation.aspect_ratio ?? '—'} />
              <Param label="Resolution" value={generation.resolution ?? '—'} />
              <Param label="Duration" value={generation.duration ? `${generation.duration}s` : '—'} />
              <Param label="Seed" value={generation.seed !== null ? String(generation.seed) : '—'} />
              <Param label="Style" value={styleLabel(generation.style)} />
              <Param label="Camera motion" value={humanize(generation.camera_motion)} />
              <Param label="Created" value={formatDateTime(generation.created_at)} />
            </div>

            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-end">
              {mediaUrl && (
                <Button asChild variant="outline" className="h-12 md:h-9">
                  <a href={mediaUrl} download target="_blank" rel="noreferrer">
                    <Download className="mr-2 h-4 w-4" />
                    Download
                  </a>
                </Button>
              )}
              <Button
                variant="outline"
                className="h-12 md:h-9"
                onClick={() => onSendToEditor(generation)}
                disabled={!generation.output_url}
              >
                <Scissors className="mr-2 h-4 w-4" />
                Send to editor
              </Button>
              <Button className="h-12 md:h-9" onClick={() => onRemix(generation)}>
                <Wand2 className="mr-2 h-4 w-4" />
                Remix
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
