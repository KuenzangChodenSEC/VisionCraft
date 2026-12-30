import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Eye, Globe, Heart, Loader2, Sparkles, UserRound, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/common/EmptyState';
import { LikeButton } from '@/components/common/MediaCard';
import { PageHeader } from '@/components/common/PageHeader';
import { Param } from '@/components/library/Param';
import { CardGridSkeleton } from '@/components/library/Skeletons';
import { copyText } from '@/components/library/clipboard';
import { formatDate, styleLabel } from '@/components/library/format';
import { STYLE_PRESETS } from '@/lib/constants';
import { truncate } from '@/lib/promptBuilder';
import { listLikedIds, listPublicGenerations, listShowcase, setLike } from '@/services/api';
import { thumbnailUrl } from '@/services/storage';
import type { Generation, ShowcaseItem } from '@/types/types';

const PAGE_SIZE = 24;

type SortKey = 'newest' | 'liked';

const STYLE_CHIPS = [{ id: 'all', label: 'All styles' }, ...STYLE_PRESETS.map(({ id, label }) => ({ id, label }))];

export default function CommunityPage() {
  const navigate = useNavigate();

  const [showcase, setShowcase] = useState<ShowcaseItem[]>([]);
  const [showcaseLoading, setShowcaseLoading] = useState(true);

  const [items, setItems] = useState<Generation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [style, setStyle] = useState('all');
  const [sort, setSort] = useState<SortKey>('newest');
  const [likedIds, setLikedIds] = useState<string[]>([]);

  const [promptItem, setPromptItem] = useState<Generation | null>(null);
  const [promptOpen, setPromptOpen] = useState(false);

  useEffect(() => {
    let active = true;
    listShowcase()
      .then((rows) => {
        if (active) setShowcase(rows);
      })
      .catch((error: Error) => {
        if (active) toast.error(error.message);
      })
      .finally(() => {
        if (active) setShowcaseLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    listLikedIds()
      .then((ids) => {
        if (active) setLikedIds(ids);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setItems([]);
    setCursor(null);
    setHasMore(false);

    listPublicGenerations({ limit: PAGE_SIZE, style: style === 'all' ? undefined : style })
      .then((rows) => {
        if (!active) return;
        setItems(rows);
        setCursor(rows.length ? rows[rows.length - 1].created_at : null);
        setHasMore(rows.length === PAGE_SIZE);
      })
      .catch((error: Error) => {
        if (active) toast.error(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [style]);

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const rows = await listPublicGenerations({
        limit: PAGE_SIZE,
        before: cursor,
        style: style === 'all' ? undefined : style,
      });
      setItems((prev) => [...prev, ...rows]);
      setCursor(rows.length ? rows[rows.length - 1].created_at : null);
      setHasMore(rows.length === PAGE_SIZE);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleLike = async (generation: Generation) => {
    const wasLiked = likedIds.includes(generation.id);
    const nextLiked = !wasLiked;

    setLikedIds((prev) => (nextLiked ? [...prev, generation.id] : prev.filter((id) => id !== generation.id)));
    setItems((prev) =>
      prev.map((item) =>
        item.id === generation.id
          ? { ...item, likes_count: Math.max(0, item.likes_count + (nextLiked ? 1 : -1)) }
          : item,
      ),
    );

    try {
      await setLike(generation.id, nextLiked);
    } catch (error) {
      setLikedIds((prev) => (nextLiked ? prev.filter((id) => id !== generation.id) : [...prev, generation.id]));
      setItems((prev) =>
        prev.map((item) =>
          item.id === generation.id
            ? { ...item, likes_count: Math.max(0, item.likes_count + (nextLiked ? -1 : 1)) }
            : item,
        ),
      );
      toast.error((error as Error).message);
    }
  };

  const remix = (prompt: string, itemStyle: string | null) => {
    navigate('/image', { state: { prompt, style: itemStyle } });
  };

  const openPrompt = (generation: Generation) => {
    setPromptItem(generation);
    setPromptOpen(true);
  };

  const visible = useMemo(
    () => (sort === 'liked' ? [...items].sort((a, b) => b.likes_count - a.likes_count) : items),
    [items, sort],
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Community"
        title="Community gallery"
        description="Curated highlights from the studio plus everything creators have chosen to share."
        actions={
          <Button asChild>
            <Link to="/creations">
              <Sparkles className="mr-2 h-4 w-4" />
              Share your work
            </Link>
          </Button>
        }
      />

      {/* ------------------------------------------------------------ curated */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-balance text-base font-semibold tracking-tight">Curated by VisionCraft</h2>
            <p className="mt-1 text-pretty text-xs leading-relaxed text-muted-foreground">
              Hand-picked prompts that show what the engines can do.
            </p>
          </div>
          <Badge variant="secondary" className="shrink-0 text-[10px] uppercase tracking-wide">
            {showcase.length} picks
          </Badge>
        </div>

        {showcaseLoading ? (
          <CardGridSkeleton count={3} />
        ) : showcase.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No curated picks yet"
            description="The editorial showcase is empty right now. Community shares below are still worth a look."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {showcase.map((item) => (
              <article key={item.id} className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card">
                <div className="relative aspect-[4/3] overflow-hidden bg-muted">
                  {item.media_type === 'video' ? (
                    <video
                      src={item.media_url}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <img
                      src={thumbnailUrl(item.media_url, 640)}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  )}
                  <Badge
                    variant="secondary"
                    className="absolute left-2 top-2 bg-background/80 text-[10px] uppercase tracking-wide backdrop-blur"
                  >
                    {styleLabel(item.style)}
                  </Badge>
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="min-w-0 text-balance text-sm font-medium">{item.title}</h3>
                    <span className="flex shrink-0 items-center gap-1 text-[11px] tabular-nums text-muted-foreground">
                      <Heart className="h-3 w-3" />
                      {item.likes_count}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-pretty text-xs leading-relaxed text-muted-foreground">
                    {truncate(item.prompt, 120)}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-auto h-10 w-full md:h-8"
                    onClick={() => remix(item.prompt, item.style)}
                  >
                    <Wand2 className="mr-1.5 h-3.5 w-3.5" />
                    Remix prompt
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* ---------------------------------------------------------- community */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-balance text-base font-semibold tracking-tight">Shared by the community</h2>
            <p className="mt-1 text-pretty text-xs leading-relaxed text-muted-foreground">
              Public renders from other creators. Like what you see or remix the prompt.
            </p>
          </div>
          <Select value={sort} onValueChange={(value) => setSort(value as SortKey)}>
            <SelectTrigger className="h-12 w-full md:h-9 md:w-40" aria-label="Sort community creations">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest</SelectItem>
              <SelectItem value="liked">Most liked</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {STYLE_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStyle(chip.id)}
              aria-pressed={style === chip.id}
              className={`h-10 shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                style === chip.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {loading ? (
          <CardGridSkeleton />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Globe}
            title="Nothing shared yet"
            description="No public creations match this filter. Share one of your own renders and it will show up here for everyone."
            action={
              <Button asChild>
                <Link to="/creations">
                  <Sparkles className="mr-2 h-4 w-4" />
                  Share a creation
                </Link>
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {visible.map((generation) => {
                const preview = generation.thumbnail_url || generation.output_url || '';
                return (
                  <article
                    key={generation.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-border bg-card"
                  >
                    <button
                      type="button"
                      onClick={() => openPrompt(generation)}
                      className="relative block aspect-[4/3] w-full overflow-hidden bg-muted"
                      aria-label="View the full prompt"
                    >
                      {preview ? (
                        generation.kind === 'video' ? (
                          <video
                            src={preview}
                            muted
                            playsInline
                            preload="metadata"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <img
                            src={thumbnailUrl(preview, 480)}
                            alt={truncate(generation.prompt, 80)}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        )
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                          No preview
                        </span>
                      )}
                      <Badge
                        variant="secondary"
                        className="absolute left-2 top-2 bg-background/80 text-[10px] uppercase tracking-wide backdrop-blur"
                      >
                        {styleLabel(generation.style)}
                      </Badge>
                    </button>

                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                          <UserRound className="h-3 w-3 shrink-0" />
                          <span className="truncate">Community creator</span>
                        </span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {formatDate(generation.created_at)}
                        </span>
                      </div>

                      <p className="line-clamp-2 text-pretty text-xs leading-relaxed text-muted-foreground">
                        {truncate(generation.prompt, 120)}
                      </p>

                      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                        <LikeButton
                          count={generation.likes_count}
                          liked={likedIds.includes(generation.id)}
                          onToggle={() => void toggleLike(generation)}
                        />
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-9 px-2"
                            onClick={() => openPrompt(generation)}
                          >
                            <Eye className="mr-1.5 h-3.5 w-3.5" />
                            Prompt
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-9 px-2"
                            onClick={() => remix(generation.prompt, generation.style)}
                          >
                            <Wand2 className="mr-1.5 h-3.5 w-3.5" />
                            Remix
                          </Button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {hasMore && (
              <div className="flex justify-center pt-2">
                <Button variant="outline" className="h-12 md:h-10" onClick={() => void loadMore()} disabled={loadingMore}>
                  {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Load more
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      <Dialog open={promptOpen} onOpenChange={setPromptOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>Shared prompt</DialogTitle>
            <DialogDescription>Copy it as-is or remix it in the image studio.</DialogDescription>
          </DialogHeader>

          {promptItem && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <p className="whitespace-pre-wrap text-pretty text-sm leading-relaxed">{promptItem.prompt}</p>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Param label="Style" value={styleLabel(promptItem.style)} />
                <Param label="Aspect ratio" value={promptItem.aspect_ratio ?? '—'} />
                <Param label="Model" value={promptItem.model ?? '—'} />
                <Param label="Resolution" value={promptItem.resolution ?? '—'} />
                <Param label="Duration" value={promptItem.duration ? `${promptItem.duration}s` : '—'} />
                <Param label="Shared" value={formatDate(promptItem.created_at)} />
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => void copyText(promptItem.prompt, 'Prompt copied')}
                >
                  <Copy className="mr-2 h-4 w-4" />
                  Copy prompt
                </Button>
                <Button
                  onClick={() => {
                    setPromptOpen(false);
                    remix(promptItem.prompt, promptItem.style);
                  }}
                >
                  <Wand2 className="mr-2 h-4 w-4" />
                  Remix
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
