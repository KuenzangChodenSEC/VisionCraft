import { BookmarkPlus, Clapperboard, Download, ImagePlus, Maximize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { thumbnailUrl } from '@/services/storage';
import { truncate } from '@/lib/promptBuilder';
import type { Generation } from '@/types/types';

interface ImageResultTileProps {
  generation: Generation;
  onPreview: (generation: Generation) => void;
  onSendToVideo: (generation: Generation) => void;
  onSavePrompt: (generation: Generation) => void;
  onUseAsReference: (generation: Generation) => void;
  savingPrompt?: boolean;
}

export function ImageResultTile({
  generation,
  onPreview,
  onSendToVideo,
  onSavePrompt,
  onUseAsReference,
  savingPrompt = false,
}: ImageResultTileProps) {
  const url = generation.output_url ?? '';

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/50">
      <button
        type="button"
        onClick={() => onPreview(generation)}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-muted"
        aria-label="Open full-size preview"
      >
        {url ? (
          <img
            src={thumbnailUrl(url, 720)}
            alt={truncate(generation.prompt, 80)}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
            No preview
          </span>
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-background/60 opacity-0 transition-opacity group-hover:opacity-100">
          <Maximize2 className="h-5 w-5 text-foreground" />
        </span>
      </button>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <p className="line-clamp-2 text-pretty text-xs leading-relaxed text-muted-foreground">
          {truncate(generation.prompt, 110)}
        </p>
        <div className="mt-auto flex items-center justify-between gap-1 pt-1">
          <span className="truncate text-[11px] tabular-nums text-muted-foreground/70">
            {generation.aspect_ratio ?? '1:1'} · {generation.resolution ?? 'pro'}
          </span>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => onPreview(generation)}
              aria-label="Preview image"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Button>
            {url && (
              <Button asChild variant="ghost" size="icon" className="h-9 w-9">
                <a href={url} download target="_blank" rel="noreferrer" aria-label="Download image">
                  <Download className="h-3.5 w-3.5" />
                </a>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => onSendToVideo(generation)}
              aria-label="Send to video"
            >
              <Clapperboard className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => onSavePrompt(generation)}
              disabled={savingPrompt}
              aria-label="Save prompt"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => onUseAsReference(generation)}
              aria-label="Use as reference"
            >
              <ImagePlus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
