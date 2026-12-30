import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bookmark,
  Clapperboard,
  Copy,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/common/EmptyState';
import { MediaCard } from '@/components/common/MediaCard';
import { PageHeader } from '@/components/common/PageHeader';
import { GenerationDetailDialog } from '@/components/library/GenerationDetailDialog';
import { CardGridSkeleton, ListSkeleton } from '@/components/library/Skeletons';
import { copyText } from '@/components/library/clipboard';
import { formatDate, formatDuration } from '@/components/library/format';
import { PROMPT_CATEGORIES } from '@/lib/constants';
import {
  createSavedPrompt,
  deleteGeneration,
  deleteProject,
  deleteSavedPrompt,
  getStats,
  listGenerations,
  listProjects,
  listSavedPrompts,
  updateGeneration,
} from '@/services/api';
import type { Generation, Project, SavedPrompt } from '@/types/types';

type TabKey = 'all' | 'videos' | 'images' | 'prompts' | 'projects' | 'favourites';
type SortKey = 'newest' | 'oldest';

const PAGE_SIZE = 24;

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'videos', label: 'Videos' },
  { key: 'images', label: 'Images' },
  { key: 'prompts', label: 'Prompts' },
  { key: 'projects', label: 'Projects' },
  { key: 'favourites', label: 'Favourites' },
];

const ASSET_TABS: TabKey[] = ['all', 'videos', 'images', 'favourites'];

const STAT_ITEMS: Array<{ key: 'videos' | 'images' | 'projects' | 'favorites'; label: string; icon: LucideIcon }> = [
  { key: 'videos', label: 'Videos', icon: Clapperboard },
  { key: 'images', label: 'Images', icon: ImageIcon },
  { key: 'projects', label: 'Projects', icon: FolderOpen },
  { key: 'favorites', label: 'Favourites', icon: Star },
];

type ConfirmTarget =
  | { type: 'generation'; item: Generation }
  | { type: 'prompt'; item: SavedPrompt }
  | { type: 'project'; item: Project };

function assetQuery(tab: TabKey, search: string) {
  return {
    kind: tab === 'videos' ? ('video' as const) : tab === 'images' ? ('image' as const) : undefined,
    favorite: tab === 'favourites' ? true : undefined,
    search: search.trim() || undefined,
  };
}

export default function MyCreationsPage() {
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabKey>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sort, setSort] = useState<SortKey>('newest');

  const [items, setItems] = useState<Generation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [stats, setStats] = useState<{ videos: number; images: number; projects: number; favorites: number } | null>(
    null,
  );

  const [prompts, setPrompts] = useState<SavedPrompt[]>([]);
  const [promptsLoading, setPromptsLoading] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);

  const [detail, setDetail] = useState<Generation | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmTarget | null>(null);

  const [savePromptOpen, setSavePromptOpen] = useState(false);
  const [promptTitle, setPromptTitle] = useState('');
  const [promptBody, setPromptBody] = useState('');
  const [promptCategory, setPromptCategory] = useState('cinematic');
  const [promptErrors, setPromptErrors] = useState<{ title?: string; body?: string }>({});
  const [savingPrompt, setSavingPrompt] = useState(false);

  const isAssetTab = ASSET_TABS.includes(tab);

  /* ---------------------------------------------------------------- data */

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    getStats()
      .then((next) => {
        if (active) setStats(next);
      })
      .catch(() => {
        if (active) setStats(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isAssetTab) return;
    let active = true;
    setLoading(true);
    setItems([]);
    setCursor(null);
    setHasMore(false);

    listGenerations({ ...assetQuery(tab, debouncedSearch), limit: PAGE_SIZE })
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
  }, [tab, debouncedSearch, isAssetTab]);

  useEffect(() => {
    if (tab !== 'prompts') return;
    let active = true;
    setPromptsLoading(true);
    listSavedPrompts()
      .then((rows) => {
        if (active) setPrompts(rows);
      })
      .catch((error: Error) => {
        if (active) toast.error(error.message);
      })
      .finally(() => {
        if (active) setPromptsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab]);

  useEffect(() => {
    if (tab !== 'projects') return;
    let active = true;
    setProjectsLoading(true);
    listProjects()
      .then((rows) => {
        if (active) setProjects(rows);
      })
      .catch((error: Error) => {
        if (active) toast.error(error.message);
      })
      .finally(() => {
        if (active) setProjectsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab]);

  /* ------------------------------------------------------------ handlers */

  const refreshStats = () => {
    getStats()
      .then(setStats)
      .catch(() => undefined);
  };

  const patchItem = (id: string, patch: Partial<Generation>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    setDetail((prev) => (prev && prev.id === id ? { ...prev, ...patch } : prev));
  };

  const toggleFavorite = async (generation: Generation) => {
    const next = !generation.is_favorite;
    patchItem(generation.id, { is_favorite: next });
    try {
      await updateGeneration(generation.id, { is_favorite: next });
      if (tab === 'favourites' && !next) {
        setItems((prev) => prev.filter((item) => item.id !== generation.id));
      }
      toast.success(next ? 'Added to favourites' : 'Removed from favourites');
      refreshStats();
    } catch (error) {
      patchItem(generation.id, { is_favorite: !next });
      toast.error((error as Error).message);
    }
  };

  const togglePublic = async (generation: Generation) => {
    const next = !generation.is_public;
    patchItem(generation.id, { is_public: next });
    try {
      await updateGeneration(generation.id, { is_public: next });
      toast.success(next ? 'Shared to the community gallery' : 'Removed from the community gallery');
    } catch (error) {
      patchItem(generation.id, { is_public: !next });
      toast.error((error as Error).message);
    }
  };

  const openDetail = (generation: Generation) => {
    setDetail(generation);
    setDetailOpen(true);
  };

  const sendToEditor = (generation: Generation) => {
    if (!generation.output_url) {
      toast.error('This creation has no media to edit yet');
      return;
    }
    navigate('/editor', { state: { mediaUrl: generation.output_url, mediaType: generation.kind } });
  };

  const remix = (generation: Generation) => {
    navigate(generation.kind === 'video' ? '/video' : '/image', {
      state: {
        prompt: generation.prompt,
        style: generation.style,
        aspectRatio: generation.aspect_ratio,
      },
    });
  };

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const rows = await listGenerations({
        ...assetQuery(tab, debouncedSearch),
        limit: PAGE_SIZE,
        before: cursor,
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

  const runConfirm = async () => {
    if (!confirm) return;
    const target = confirm;
    setConfirm(null);

    try {
      if (target.type === 'generation') {
        await deleteGeneration(target.item.id);
        setItems((prev) => prev.filter((item) => item.id !== target.item.id));
        setDetailOpen(false);
        refreshStats();
        toast.success('Creation deleted');
      } else if (target.type === 'prompt') {
        await deleteSavedPrompt(target.item.id);
        setPrompts((prev) => prev.filter((item) => item.id !== target.item.id));
        toast.success('Prompt deleted');
      } else {
        await deleteProject(target.item.id);
        setProjects((prev) => prev.filter((item) => item.id !== target.item.id));
        refreshStats();
        toast.success('Project deleted');
      }
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const handleSavePrompt = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next: { title?: string; body?: string } = {};
    if (!promptTitle.trim()) next.title = 'Give the prompt a title.';
    else if (promptTitle.trim().length > 80) next.title = 'Keep the title under 80 characters.';
    if (promptBody.trim().length < 10) next.body = 'Write at least 10 characters.';
    setPromptErrors(next);
    if (Object.keys(next).length) return;

    setSavingPrompt(true);
    try {
      const created = await createSavedPrompt({
        title: promptTitle.trim(),
        prompt: promptBody.trim(),
        category: promptCategory || null,
      });
      setPrompts((prev) => [created, ...prev]);
      setSavePromptOpen(false);
      setPromptTitle('');
      setPromptBody('');
      setPromptCategory('cinematic');
      setPromptErrors({});
      toast.success('Prompt saved');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSavingPrompt(false);
    }
  };

  /* -------------------------------------------------------------- derived */

  const visible = useMemo(() => (sort === 'oldest' ? [...items].reverse() : items), [items, sort]);

  const emptyCopy = useMemo(() => {
    if (debouncedSearch.trim()) {
      return {
        icon: Search,
        title: 'No matches',
        description: `Nothing in this tab matches “${debouncedSearch.trim()}”. Try another phrase or clear the search.`,
      };
    }
    switch (tab) {
      case 'videos':
        return {
          icon: Clapperboard,
          title: 'No videos yet',
          description: 'Render your first AI video and it will land here with its full prompt and settings.',
        };
      case 'images':
        return {
          icon: ImageIcon,
          title: 'No images yet',
          description: 'Generate a still frame and it will appear in this library automatically.',
        };
      case 'favourites':
        return {
          icon: Star,
          title: 'No favourites yet',
          description: 'Star a creation from its card menu to keep it close at hand.',
        };
      default:
        return {
          icon: Sparkles,
          title: 'Your library is empty',
          description: 'Every video and image you generate is saved here, ready to remix or edit.',
        };
    }
  }, [tab, debouncedSearch]);

  const confirmCopy = confirm
    ? confirm.type === 'generation'
      ? {
          title: 'Delete this creation?',
          description: 'The media file and its prompt will be removed from your library. This cannot be undone.',
        }
      : confirm.type === 'prompt'
        ? {
            title: 'Delete this prompt?',
            description: 'The saved prompt will be removed from your library. This cannot be undone.',
          }
        : {
            title: 'Delete this project?',
            description: 'The editor project and its timeline will be removed. This cannot be undone.',
          }
    : { title: '', description: '' };

  /* --------------------------------------------------------------- render */

  const renderAssets = () => (
    <>
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by prompt text…"
            aria-label="Search creations by prompt"
            className="h-12 pl-9 md:h-9"
          />
        </div>
        <Select value={sort} onValueChange={(value) => setSort(value as SortKey)}>
          <SelectTrigger className="h-12 w-full md:h-9 md:w-44" aria-label="Sort creations">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest first</SelectItem>
            <SelectItem value="oldest">Oldest first</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <CardGridSkeleton />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={emptyCopy.icon}
          title={emptyCopy.title}
          description={emptyCopy.description}
          action={
            debouncedSearch.trim() ? (
              <Button variant="outline" onClick={() => setSearch('')}>
                Clear search
              </Button>
            ) : (
              <Button asChild>
                <Link to="/video">
                  <Plus className="mr-2 h-4 w-4" />
                  Create a video
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {visible.map((generation) => (
              <MediaCard
                key={generation.id}
                generation={generation}
                onOpen={openDetail}
                onToggleFavorite={toggleFavorite}
                onTogglePublic={togglePublic}
                onDelete={(item) => setConfirm({ type: 'generation', item })}
                onSendToEditor={sendToEditor}
                showOwnerActions
              />
            ))}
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
    </>
  );

  const renderPrompts = () => (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {prompts.length} saved prompt{prompts.length === 1 ? '' : 's'}
        </p>
        <Button className="h-12 md:h-9" onClick={() => setSavePromptOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Save new prompt
        </Button>
      </div>

      {promptsLoading ? (
        <ListSkeleton />
      ) : prompts.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No saved prompts"
          description="Save the prompts that work so you can reuse them across the video and image studios."
          action={
            <Button variant="outline" onClick={() => setSavePromptOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Save your first prompt
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {prompts.map((prompt) => (
            <article key={prompt.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-medium">{prompt.title}</h3>
                  <p className="mt-1 line-clamp-3 text-pretty text-xs leading-relaxed text-muted-foreground">
                    {prompt.prompt}
                  </p>
                </div>
                {prompt.category && (
                  <Badge variant="secondary" className="shrink-0 text-[10px] uppercase tracking-wide">
                    {PROMPT_CATEGORIES.find((category) => category.id === prompt.category)?.label ?? prompt.category}
                  </Badge>
                )}
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-10 md:h-8"
                  onClick={() => void copyText(prompt.prompt, 'Prompt copied')}
                >
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                  Copy
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-10 md:h-8"
                  onClick={() => navigate('/image', { state: { prompt: prompt.prompt } })}
                >
                  <Wand2 className="mr-1.5 h-3.5 w-3.5" />
                  Use in studio
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-10 text-destructive md:h-8"
                  onClick={() => setConfirm({ type: 'prompt', item: prompt })}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );

  const renderProjects = () => (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {projects.length} editor project{projects.length === 1 ? '' : 's'}
        </p>
        <Button asChild variant="outline" className="h-12 md:h-9">
          <Link to="/editor">
            <Plus className="mr-2 h-4 w-4" />
            New project
          </Link>
        </Button>
      </div>

      {projectsLoading ? (
        <ListSkeleton count={3} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No projects yet"
          description="Projects hold your editor timelines. Open the video editor to start one from any creation."
          action={
            <Button asChild>
              <Link to="/editor">
                <Plus className="mr-2 h-4 w-4" />
                Open the editor
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {projects.map((project) => (
            <article
              key={project.id}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 md:flex-row md:items-center md:justify-between"
            >
              <div className="min-w-0">
                <h3 className="truncate text-sm font-medium">{project.name}</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Updated {formatDate(project.updated_at)} · {formatDuration(project.duration)} timeline
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-10 md:h-8"
                  onClick={() => navigate('/editor', { state: { projectId: project.id } })}
                >
                  <Clapperboard className="mr-1.5 h-3.5 w-3.5" />
                  Open
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-10 text-destructive md:h-8"
                  onClick={() => setConfirm({ type: 'project', item: project })}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Library"
        title="My creations"
        description="Every render, prompt and edit you have made, in one place."
        actions={
          <Button asChild>
            <Link to="/video">
              <Plus className="mr-2 h-4 w-4" />
              New generation
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {STAT_ITEMS.map((item) => (
          <div key={item.key} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted">
              <item.icon className="h-4 w-4 text-primary" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-semibold leading-none tabular-nums">{stats ? stats[item.key] : '—'}</p>
              <p className="mt-1 truncate text-[11px] uppercase tracking-wide text-muted-foreground">{item.label}</p>
            </div>
          </div>
        ))}
      </div>

      <Tabs value={tab} onValueChange={(value) => setTab(value as TabKey)} className="space-y-4">
        <TabsList className="flex w-full justify-start overflow-x-auto">
          {TABS.map((item) => (
            <TabsTrigger key={item.key} value={item.key} className="shrink-0">
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {ASSET_TABS.map((key) => (
          <TabsContent key={key} value={key} className="space-y-4">
            {renderAssets()}
          </TabsContent>
        ))}

        <TabsContent value="prompts" className="space-y-4">
          {renderPrompts()}
        </TabsContent>

        <TabsContent value="projects" className="space-y-4">
          {renderProjects()}
        </TabsContent>
      </Tabs>

      <GenerationDetailDialog
        generation={detail}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onToggleFavorite={toggleFavorite}
        onTogglePublic={togglePublic}
        onRemix={remix}
        onSendToEditor={sendToEditor}
      />

      <AlertDialog open={Boolean(confirm)} onOpenChange={(open) => (open ? undefined : setConfirm(null))}>
        <AlertDialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmCopy.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmCopy.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void runConfirm()}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={savePromptOpen} onOpenChange={setSavePromptOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>Save a prompt</DialogTitle>
            <DialogDescription>Keep a reusable prompt in your library.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePrompt} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="saved-prompt-title">Title</Label>
              <Input
                id="saved-prompt-title"
                value={promptTitle}
                onChange={(event) => setPromptTitle(event.target.value)}
                placeholder="Neon rooftop portrait"
                className="h-12 md:h-9"
              />
              {promptErrors.title && <p className="text-xs text-destructive">{promptErrors.title}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="saved-prompt-body">Prompt</Label>
              <Textarea
                id="saved-prompt-body"
                value={promptBody}
                onChange={(event) => setPromptBody(event.target.value)}
                placeholder="Describe the shot, lighting, lens and mood…"
                rows={5}
                className="min-h-28 resize-y"
              />
              {promptErrors.body && <p className="text-xs text-destructive">{promptErrors.body}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="saved-prompt-category">Category</Label>
              <Select value={promptCategory} onValueChange={setPromptCategory}>
                <SelectTrigger id="saved-prompt-category" className="h-12 md:h-9">
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  {PROMPT_CATEGORIES.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSavePromptOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingPrompt}>
                {savingPrompt && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save prompt
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
