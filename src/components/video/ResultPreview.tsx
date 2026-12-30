import { Bookmark, Clapperboard, Download, Loader2, Scissors } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { truncate } from '@/lib/promptBuilder';
import type { Generation } from '@/types/types';

interface ResultPreviewProps {
  generation: Generation | null;
  onSendToEditor: (generation: Generation) => void;
  onSavePrompt: (generation: Generation) => void;
  savingPrompt?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}

/** Video player plus the download / editor / save-prompt actions for a finished render. */
export function ResultPreview({
  generation,
  onSendToEditor,
  onSavePrompt,
  savingPrompt,
  emptyTitle = 'Your render appears here',
  emptyDescription = 'Describe a shot and generate — the finished clip streams into this panel.',
}: ResultPreviewProps) {
  if (!generation?.output_url) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 px-6 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-muted">
          <Clapperboard className="h-5 w-5 text-muted-foreground" />
        </span>
        <p className="text-balance text-sm font-medium">{emptyTitle}</p>
        <p className="max-w-sm text-pretty text-xs leading-relaxed text-muted-foreground">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="bg-black">
        <video
          key={generation.id}
          src={generation.output_url}
          poster={generation.thumbnail_url ?? undefined}
          controls
          playsInline
          preload="metadata"
          className="aspect-video w-full object-contain"
        />
      </div>
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">
            {generation.kind}
          </Badge>
          {generation.resolution && (
            <Badge variant="outline" className="text-[10px]">
              {generation.resolution}
            </Badge>
          )}
          {generation.aspect_ratio && (
            <Badge variant="outline" className="text-[10px]">
              {generation.aspect_ratio}
            </Badge>
          )}
          {generation.duration ? (
            <Badge variant="outline" className="text-[10px]">
              {generation.duration}s
            </Badge>
          ) : null}
          {generation.camera_motion && (
            <Badge variant="outline" className="text-[10px]">
              {generation.camera_motion}
            </Badge>
          )}
        </div>
        <p className="line-clamp-2 text-pretty text-xs leading-relaxed text-muted-foreground">
          {truncate(generation.prompt, 180)}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <a
              href={generation.output_url}
              download={`visioncraft-${generation.id}.mp4`}
              target="_blank"
              rel="noreferrer"
            >
              <Download className="h-3.5 w-3.5" />
              Download MP4
            </a>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="gap-1.5"
            onClick={() => onSendToEditor(generation)}
          >
            <Scissors className="h-3.5 w-3.5" />
            Send to editor
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5"
            onClick={() => onSavePrompt(generation)}
            disabled={savingPrompt}
          >
            {savingPrompt ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
            Save prompt
          </Button>
        </div>
      </div>
    </div>
  );
}
