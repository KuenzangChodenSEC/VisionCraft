import { useRef, type RefObject } from 'react';
import { Film, Image as ImageIcon, Music2, Plus, Trash2, Upload, Sparkles, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { Generation } from '@/types/types';
import { formatTime, type MediaAsset, type MediaKind } from './model';

interface MediaBinProps {
  assets: MediaAsset[];
  uploading: MediaKind | null;
  generations: Generation[];
  generationsLoading: boolean;
  importOpen: boolean;
  onImportOpenChange: (open: boolean) => void;
  onUpload: (kind: MediaKind, file: File) => void;
  onAddToTimeline: (asset: MediaAsset) => void;
  onRemove: (assetId: string) => void;
  onImportGeneration: (generation: Generation) => void;
}

const KIND_META: Record<MediaKind, { label: string; icon: typeof Film; accept: string }> = {
  video: { label: 'Video', icon: Film, accept: 'video/*' },
  image: { label: 'Image', icon: ImageIcon, accept: 'image/*' },
  audio: { label: 'Audio', icon: Music2, accept: 'audio/*' },
};

export function MediaBin({
  assets,
  uploading,
  generations,
  generationsLoading,
  importOpen,
  onImportOpenChange,
  onUpload,
  onAddToTimeline,
  onRemove,
  onImportGeneration,
}: MediaBinProps) {
  const videoInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);

  const inputs: Record<MediaKind, RefObject<HTMLInputElement | null>> = {
    video: videoInput,
    image: imageInput,
    audio: audioInput,
  };

  const pick = (kind: MediaKind) => inputs[kind].current?.click();

  return (
    <section className="rounded-xl border border-border bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Film className="h-4 w-4 shrink-0 text-primary" />
          <h2 className="truncate text-sm font-semibold">Media bin</h2>
          <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {assets.length}
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-[11px]"
          onClick={() => onImportOpenChange(true)}
        >
          <Sparkles className="h-3 w-3" />
          Import
        </Button>
      </header>

      <div className="space-y-3 p-3">
        <div className="grid grid-cols-3 gap-1.5">
          {(Object.keys(KIND_META) as MediaKind[]).map((kind) => {
            const meta = KIND_META[kind];
            const Icon = meta.icon;
            const busy = uploading === kind;
            return (
              <Button
                key={kind}
                type="button"
                variant="secondary"
                size="sm"
                className="h-8 gap-1 px-1.5 text-[11px]"
                disabled={busy}
                onClick={() => pick(kind)}
              >
                {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Icon className="h-3 w-3" />}
                {meta.label}
              </Button>
            );
          })}
        </div>

        <input
          ref={videoInput}
          type="file"
          accept={KIND_META.video.accept}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onUpload('video', file);
            event.target.value = '';
          }}
        />
        <input
          ref={imageInput}
          type="file"
          accept={KIND_META.image.accept}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onUpload('image', file);
            event.target.value = '';
          }}
        />
        <input
          ref={audioInput}
          type="file"
          accept={KIND_META.audio.accept}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onUpload('audio', file);
            event.target.value = '';
          }}
        />

        {assets.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border px-3 py-6 text-center">
            <Upload className="mx-auto h-4 w-4 text-muted-foreground" />
            <p className="mt-2 text-pretty text-[11px] leading-relaxed text-muted-foreground">
              Upload a video, image or audio file, or import one of your AI creations.
            </p>
          </div>
        ) : (
          <ul className="max-h-[22rem] space-y-1.5 overflow-y-auto pr-0.5">
            {assets.map((asset) => {
              const meta = KIND_META[asset.kind];
              const Icon = meta.icon;
              return (
                <li
                  key={asset.id}
                  className="group flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-1.5"
                >
                  <div className="relative h-9 w-14 shrink-0 overflow-hidden rounded-md border border-border bg-background">
                    {asset.kind === 'image' ? (
                      <img src={asset.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : asset.kind === 'video' ? (
                      <video
                        src={asset.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center">
                        <Music2 className="h-3.5 w-3.5 text-muted-foreground" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-medium leading-tight">{asset.name}</p>
                    <div className="mt-0.5 flex items-center gap-1">
                      <Badge variant="secondary" className="h-4 gap-0.5 px-1 text-[9px] font-normal">
                        <Icon className="h-2.5 w-2.5" />
                        {meta.label}
                      </Badge>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {formatTime(asset.duration)}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      aria-label={`Add ${asset.name} to timeline`}
                      onClick={() => onAddToTimeline(asset)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      aria-label={`Remove ${asset.name}`}
                      onClick={() => onRemove(asset.id)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog open={importOpen} onOpenChange={onImportOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-balance">Import from My Creations</DialogTitle>
            <DialogDescription className="text-pretty">
              Pick a finished generation to drop straight into your media bin.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto pr-1">
            {generationsLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading your creations
              </div>
            ) : generations.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                No finished generations yet. Create a video or image first.
              </p>
            ) : (
              <ul className="grid grid-cols-2 gap-2 md:grid-cols-3">
                {generations.map((generation) => {
                  const url = generation.output_url ?? generation.thumbnail_url ?? '';
                  const isVideo = generation.kind === 'video';
                  return (
                    <li key={generation.id}>
                      <button
                        type="button"
                        onClick={() => onImportGeneration(generation)}
                        className={cn(
                          'group w-full overflow-hidden rounded-lg border border-border bg-muted/30 text-left transition-colors',
                          'hover:border-primary/60 hover:bg-muted',
                        )}
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-background">
                          {url ? (
                            isVideo ? (
                              <video
                                src={url}
                                muted
                                playsInline
                                preload="metadata"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
                            )
                          ) : (
                            <span className="flex h-full w-full items-center justify-center">
                              <Film className="h-4 w-4 text-muted-foreground" />
                            </span>
                          )}
                          <Badge
                            variant="secondary"
                            className="absolute left-1.5 top-1.5 h-4 px-1 text-[9px] font-normal"
                          >
                            {isVideo ? 'Video' : 'Image'}
                          </Badge>
                        </div>
                        <p className="line-clamp-2 px-2 py-1.5 text-[11px] leading-snug text-muted-foreground">
                          {generation.prompt}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
