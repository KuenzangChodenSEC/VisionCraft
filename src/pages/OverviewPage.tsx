import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Aperture,
  ArrowRight,
  Clapperboard,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Scissors,
  Sparkles,
  Users,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getStats, listGenerations, listProjects, listShowcase } from '@/services/api';
import { CREATIVE_TEMPLATES, STYLE_PRESETS } from '@/lib/constants';
import { truncate } from '@/lib/promptBuilder';
import { thumbnailUrl } from '@/services/storage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MediaCard } from '@/components/common/MediaCard';
import { EmptyState } from '@/components/common/EmptyState';
import type { Generation, Project, ShowcaseItem } from '@/types/types';

interface QuickAction {
  to: string;
  label: string;
  copy: string;
  icon: LucideIcon;
}

const QUICK_ACTIONS: QuickAction[] = [
  { to: '/video', label: 'Text to video', copy: 'Prompt a cinematic clip', icon: Clapperboard },
  { to: '/image', label: 'Generate image', copy: 'Stills, edits and upscales', icon: ImageIcon },
  { to: '/cinema', label: 'Camera move', copy: '16 cinematic movements', icon: Aperture },
  { to: '/animation', label: 'Animate a photo', copy: 'Bring a still to life', icon: Wand2 },
  { to: '/characters', label: 'Character studio', copy: 'Keep a face consistent', icon: Users },
  { to: '/editor', label: 'Video editor', copy: 'Cut, caption, export', icon: Scissors },
];

export default function OverviewPage() {
  const navigate = useNavigate();
  const { profile, user } = useAuth();
  const [recent, setRecent] = useState<Generation[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [showcase, setShowcase] = useState<ShowcaseItem[]>([]);
  const [stats, setStats] = useState({ videos: 0, images: 0, projects: 0, favorites: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      listGenerations({ limit: 6 }),
      listProjects(4),
      listShowcase(),
      getStats(),
    ])
      .then(([generations, projectList, curated, counts]) => {
        if (!active) return;
        setRecent(generations);
        setProjects(projectList);
        setShowcase(curated);
        setStats(counts);
      })
      .catch(() => {
        /* the dashboard degrades gracefully when a query fails */
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const displayName = profile?.display_name || user?.email?.split('@')[0] || 'creator';

  return (
    <div className="space-y-8 md:space-y-10">
      <section className="relative overflow-hidden rounded-2xl border border-border bg-card p-6 md:p-10">
        <div className="glow-orb -right-16 -top-24 h-64 w-64 bg-primary/30" />
        <div className="glow-orb -bottom-24 left-1/3 h-56 w-56 bg-accent/20" />
        <div className="relative z-10 max-w-2xl">
          <Badge variant="secondary" className="gap-1.5 bg-primary/15 text-primary">
            <Sparkles className="h-3 w-3" />
            Free studio · no credits
          </Badge>
          <h1 className="mt-4 text-balance text-2xl font-semibold leading-tight tracking-tight md:text-4xl">
            Welcome back, {displayName}.
          </h1>
          <p className="mt-3 max-w-prose text-pretty text-sm leading-relaxed text-muted-foreground md:text-base">
            Describe a shot and VisionCraft renders it. Video, images, camera moves and animation — every tool is
            unlocked, and nothing is watermarked.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild>
              <Link to="/video">
                <Clapperboard className="mr-2 h-4 w-4" />
                Start a video
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/image">
                <ImageIcon className="mr-2 h-4 w-4" />
                Generate an image
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: 'Videos', value: stats.videos },
            { label: 'Images', value: stats.images },
            { label: 'Projects', value: stats.projects },
            { label: 'Favourites', value: stats.favorites },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums">{loading ? '—' : item.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-balance text-lg font-semibold tracking-tight">Quick create</h2>
            <p className="mt-1 text-pretty text-sm text-muted-foreground">Jump straight into a workspace.</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
          {QUICK_ACTIONS.map((action) => (
            <Link
              key={action.to}
              to={action.to}
              className="group flex min-h-24 flex-col justify-between rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/60"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-muted">
                <action.icon className="h-4 w-4 text-primary" />
              </span>
              <span className="mt-3 block">
                <span className="block truncate text-sm font-medium">{action.label}</span>
                <span className="mt-0.5 block truncate text-xs text-muted-foreground">{action.copy}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-balance text-lg font-semibold tracking-tight">Recent creations</h2>
            <p className="mt-1 text-pretty text-sm text-muted-foreground">Your latest renders across every tool.</p>
          </div>
          <Button asChild variant="ghost" size="sm" className="shrink-0">
            <Link to="/creations">
              View all
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
        <div className="mt-4">
          {loading ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {[0, 1, 2].map((key) => (
                <Skeleton key={key} className="aspect-[4/3] w-full rounded-xl" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="Nothing rendered yet"
              description="Your first generation will appear here. Start with a prompt in the video or image studio."
              action={
                <Button asChild size="sm">
                  <Link to="/video">Open the video studio</Link>
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {recent.map((generation) => (
                <MediaCard
                  key={generation.id}
                  generation={generation}
                  onOpen={() => navigate('/creations')}
                  showOwnerActions={false}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-balance text-lg font-semibold tracking-tight">Creative templates</h2>
            <p className="mt-1 text-pretty text-sm text-muted-foreground">
              One click loads the prompt and style into the right studio.
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
          {CREATIVE_TEMPLATES.map((template) => {
            const style = STYLE_PRESETS.find((preset) => preset.id === template.style);
            return (
              <button
                key={template.id}
                type="button"
                onClick={() =>
                  navigate(template.kind === 'video' ? '/video' : '/image', {
                    state: { prompt: template.prompt, style: template.style },
                  })
                }
                className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card text-left transition-colors hover:border-primary/60"
              >
                <span className={`block h-20 w-full bg-gradient-to-br ${template.swatch}`} />
                <span className="flex flex-1 flex-col gap-1 p-3">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium">{template.title}</span>
                    <Badge variant="secondary" className="shrink-0 text-[10px] uppercase">
                      {template.kind}
                    </Badge>
                  </span>
                  <span className="line-clamp-2 text-pretty text-xs leading-relaxed text-muted-foreground">
                    {truncate(template.prompt, 90)}
                  </span>
                  <span className="mt-auto pt-1 text-[11px] text-primary">{style?.label ?? 'Custom'}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {projects.length > 0 && (
        <section>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-balance text-lg font-semibold tracking-tight">Editor projects</h2>
              <p className="mt-1 text-pretty text-sm text-muted-foreground">Pick up where you left off.</p>
            </div>
            <Button asChild variant="ghost" size="sm" className="shrink-0">
              <Link to="/editor">
                Open editor
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {projects.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => navigate('/editor', { state: { projectId: project.id } })}
                className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/60"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted">
                  <FolderOpen className="h-4 w-4 text-primary" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{project.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {Math.round(Number(project.duration))}s · updated{' '}
                    {new Date(project.updated_at).toLocaleDateString()}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-balance text-lg font-semibold tracking-tight">Community inspiration</h2>
            <p className="mt-1 text-pretty text-sm text-muted-foreground">Curated prompts you can remix instantly.</p>
          </div>
          <Button asChild variant="ghost" size="sm" className="shrink-0">
            <Link to="/community">
              <Globe className="mr-1.5 h-3.5 w-3.5" />
              Explore
            </Link>
          </Button>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {loading
            ? [0, 1, 2].map((key) => <Skeleton key={key} className="aspect-[4/3] w-full rounded-xl" />)
            : showcase.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate('/image', { state: { prompt: item.prompt, style: item.style } })}
                  className="group relative overflow-hidden rounded-xl border border-border bg-card text-left"
                >
                  <span className="block aspect-[4/3] w-full overflow-hidden bg-muted">
                    <img
                      src={thumbnailUrl(item.media_url, 640)}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </span>
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background via-background/80 to-transparent p-3">
                    <span className="block truncate text-sm font-medium">{item.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {item.style} · {item.likes_count} likes
                    </span>
                  </span>
                </button>
              ))}
        </div>
      </section>
    </div>
  );
}
