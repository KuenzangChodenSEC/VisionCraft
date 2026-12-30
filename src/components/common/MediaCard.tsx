import { useState } from 'react';
import { Download, Eye, EyeOff, Heart, Loader2, MoreHorizontal, Scissors, Star, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { thumbnailUrl } from '@/services/storage';
import { truncate } from '@/lib/promptBuilder';
import type { Generation } from '@/types/types';

interface MediaCardProps {
  generation: Generation;
  onOpen?: (generation: Generation) => void;
  onToggleFavorite?: (generation: Generation) => void;
  onTogglePublic?: (generation: Generation) => void;
  onDelete?: (generation: Generation) => void;
  onSendToEditor?: (generation: Generation) => void;
  showOwnerActions?: boolean;
}

export function MediaCard({
  generation,
  onOpen,
  onToggleFavorite,
  onTogglePublic,
  onDelete,
  onSendToEditor,
  showOwnerActions = true,
}: MediaCardProps) {
  const [broken, setBroken] = useState(false);
  const isVideo = generation.kind === 'video';
  const preview = generation.thumbnail_url || generation.output_url || '';
  const pending = generation.status === 'queued' || generation.status === 'processing';

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/50">
      <button
        type="button"
        onClick={() => onOpen?.(generation)}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-muted"
      >
        {preview && !broken ? (
          isVideo ? (
            <video
              src={preview}
              muted
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
              onError={() => setBroken(true)}
            />
          ) : (
            <img
              src={thumbnailUrl(preview, 480)}
              alt={truncate(generation.prompt, 80)}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              onError={() => setBroken(true)}
            />
          )
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-muted to-card">
            {pending ? (
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            ) : (
              <span className="text-xs text-muted-foreground">No preview</span>
            )}
          </div>
        )}

        <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
          <Badge variant="secondary" className="bg-background/80 text-[10px] uppercase tracking-wide backdrop-blur">
            {generation.kind}
          </Badge>
          {generation.status === 'failed' && (
            <Badge variant="destructive" className="text-[10px]">
              failed
            </Badge>
          )}
          {pending && (
            <Badge variant="secondary" className="bg-background/80 text-[10px] backdrop-blur">
              {generation.status}
            </Badge>
          )}
        </div>

        {generation.is_public && (
          <span className="absolute right-2 top-2 rounded-full bg-background/80 p-1.5 backdrop-blur">
            <Eye className="h-3 w-3 text-primary" />
          </span>
        )}
      </button>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <p className="line-clamp-2 text-pretty text-xs leading-relaxed text-muted-foreground">
          {truncate(generation.prompt, 110)}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className="truncate text-[11px] text-muted-foreground/70">
            {new Date(generation.created_at).toLocaleDateString()}
          </span>
          <div className="flex shrink-0 items-center gap-0.5">
            {generation.output_url && (
              <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                <a href={generation.output_url} download target="_blank" rel="noreferrer" aria-label="Download">
                  <Download className="h-3.5 w-3.5" />
                </a>
              </Button>
            )}
            {showOwnerActions && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="More actions">
                    <MoreHorizontal className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={() => onToggleFavorite?.(generation)}>
                    <Star className="mr-2 h-4 w-4" />
                    {generation.is_favorite ? 'Remove favourite' : 'Add to favourites'}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onTogglePublic?.(generation)}>
                    {generation.is_public ? (
                      <EyeOff className="mr-2 h-4 w-4" />
                    ) : (
                      <Eye className="mr-2 h-4 w-4" />
                    )}
                    {generation.is_public ? 'Make private' : 'Share to community'}
                  </DropdownMenuItem>
                  {onSendToEditor && (
                    <DropdownMenuItem onClick={() => onSendToEditor(generation)}>
                      <Scissors className="mr-2 h-4 w-4" />
                      Send to editor
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive" onClick={() => onDelete?.(generation)}>
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LikeButton({ count, liked, onToggle }: { count: number; liked: boolean; onToggle: () => void }) {
  return (
    <Button variant="ghost" size="sm" onClick={onToggle} className="gap-1.5 px-2">
      <Heart className={liked ? 'h-4 w-4 fill-primary text-primary' : 'h-4 w-4'} />
      <span className="text-xs tabular-nums">{count}</span>
    </Button>
  );
}
