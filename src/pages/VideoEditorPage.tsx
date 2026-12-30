import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Clapperboard,
  Download,
  Image as ImageIcon,
  Keyboard,
  Loader2,
  Pause,
  Play,
  Plus,
  Save,
  SkipBack,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Progress } from '@/components/ui/progress';
import { Kbd } from '@/components/ui/kbd';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import {
  createProject,
  deleteProject,
  getProject,
  listGenerations,
  listProjects,
  updateProject,
} from '@/services/api';
import { uploadImage, uploadMedia } from '@/services/storage';
import type { Generation, Project } from '@/types/types';
import { Timeline } from '@/components/editor/Timeline';
import { Inspector } from '@/components/editor/Inspector';
import { MediaBin } from '@/components/editor/MediaBin';
import { PREVIEW_HEIGHT, PREVIEW_WIDTH, PreviewStage } from '@/components/editor/PreviewStage';
import { drawFrame, getVideoElement, pauseAllVideos, releaseMedia, syncVideo } from '@/components/editor/render';
import {
  IMAGE_DEFAULT_DURATION,
  audioDuration,
  clamp,
  emptyTimeline,
  fileNameFromUrl,
  formatTime,
  inferKind,
  layoutClips,
  parseTimeline,
  probeDuration,
  round,
  serializeTimeline,
  timelineDuration,
  uid,
  type AudioClip,
  type MediaAsset,
  type MediaKind,
  type Selection,
  type TextOverlay,
  type TimelineState,
  type VideoClip,
} from '@/components/editor/model';

interface ExportState {
  status: 'idle' | 'rendering' | 'done' | 'error';
  progress: number;
  elapsed: number;
  url: string | null;
  message: string | null;
}

interface RouterState {
  projectId?: string;
  mediaUrl?: string;
  mediaType?: string;
}

const IDLE_EXPORT: ExportState = { status: 'idle', progress: 0, elapsed: 0, url: null, message: null };

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'visioncraft-timeline';
}

export default function VideoEditorPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState('Untitled project');
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [timeline, setTimeline] = useState<TimelineState>(emptyTimeline);
  const [selection, setSelection] = useState<Selection>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [pps, setPps] = useState(56);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<MediaKind | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [generations, setGenerations] = useState<Generation[]>([]);
  const [generationsLoading, setGenerationsLoading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportState, setExportState] = useState<ExportState>(IDLE_EXPORT);
  const [exportSupported, setExportSupported] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const emptyInputRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef(0);
  const durationRef = useRef(1);
  const exportUrlRef = useRef<string | null>(null);
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const selectionRef = useRef<Selection>(null);
  selectionRef.current = selection;

  const duration = useMemo(() => timelineDuration(timeline), [timeline]);
  const isEmpty = timeline.clips.length === 0 && timeline.textOverlays.length === 0 && timeline.audio.length === 0;

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    const supported =
      typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function';
    setExportSupported(supported);
  }, []);

  const seek = useCallback((value: number) => {
    const next = clamp(value, 0, durationRef.current);
    timeRef.current = next;
    setCurrentTime(next);
  }, []);

  const resetEditor = useCallback(() => {
    setProjectId(null);
    setProjectName('Untitled project');
    setTimeline(emptyTimeline());
    setAssets([]);
    setSelection(null);
    setPlaying(false);
    timeRef.current = 0;
    setCurrentTime(0);
  }, []);

  const loadProject = useCallback((project: Project) => {
    const parsed = parseTimeline(project.timeline);
    setProjectId(project.id);
    setProjectName(project.name);
    setTimeline(parsed.timeline);
    setAssets(parsed.assets);
    setSelection(null);
    setPlaying(false);
    timeRef.current = 0;
    setCurrentTime(0);
  }, []);

  const addAsset = useCallback((asset: MediaAsset) => {
    setAssets((prev) => [...prev, asset]);
  }, []);

  // Initial load: projects + router state (projectId / mediaUrl).
  useEffect(() => {
    const routerState = (location.state ?? null) as RouterState | null;
    let cancelled = false;

    const bootstrap = async () => {
      try {
        const list = await listProjects();
        if (cancelled) return;
        setProjects(list);
        const targetId = routerState?.projectId;
        const project = targetId
          ? (list.find((item) => item.id === targetId) ?? (await getProject(targetId)))
          : list[0];
        if (project && !cancelled) loadProject(project);
      } catch (error) {
        console.error('Could not load projects', error);
      }

      if (routerState?.mediaUrl && !cancelled) {
        const url = routerState.mediaUrl;
        const kind = inferKind(url, routerState.mediaType);
        const length = kind === 'image' ? IMAGE_DEFAULT_DURATION : await probeDuration(url, kind);
        if (!cancelled) {
          addAsset({ id: uid(), name: fileNameFromUrl(url), url, kind, duration: length });
          toast.success('Media imported into the bin');
        }
      }

      if (routerState && !cancelled) {
        navigate(location.pathname, { replace: true, state: null });
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Playback clock.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      const next = timeRef.current + delta;
      if (next >= durationRef.current) {
        timeRef.current = durationRef.current;
        setCurrentTime(durationRef.current);
        setPlaying(false);
        return;
      }
      timeRef.current = next;
      setCurrentTime(next);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  // Audio elements for the audio track.
  useEffect(() => {
    const map = audioElsRef.current;
    const ids = new Set(timeline.audio.map((clip) => clip.id));
    map.forEach((element, id) => {
      if (!ids.has(id)) {
        element.pause();
        element.removeAttribute('src');
        map.delete(id);
      }
    });
    for (const clip of timeline.audio) {
      if (map.has(clip.id)) continue;
      const asset = assets.find((item) => item.id === clip.assetId);
      if (!asset) continue;
      const element = new Audio();
      element.crossOrigin = 'anonymous';
      element.preload = 'auto';
      element.src = asset.url;
      map.set(clip.id, element);
    }
  }, [timeline.audio, assets]);

  // Keep audio playback aligned with the playhead.
  useEffect(() => {
    const map = audioElsRef.current;
    const master = muted ? 0 : volume;
    for (const clip of timeline.audio) {
      const element = map.get(clip.id);
      if (!element) continue;
      const length = audioDuration(clip);
      const active = playing && currentTime >= clip.start && currentTime < clip.start + length;
      if (active) {
        const target = clip.trimStart + (currentTime - clip.start);
        if (Math.abs(element.currentTime - target) > 0.35) {
          try {
            element.currentTime = target;
          } catch {
            /* ignore seek errors while loading */
          }
        }
        element.volume = clamp(clip.volume * master, 0, 1);
        if (element.paused) void element.play().catch(() => undefined);
      } else if (!element.paused) {
        element.pause();
      }
    }
  }, [currentTime, playing, timeline.audio, volume, muted]);

  useEffect(
    () => () => {
      audioElsRef.current.forEach((element) => {
        element.pause();
        element.removeAttribute('src');
      });
      audioElsRef.current.clear();
      pauseAllVideos();
      if (exportUrlRef.current) URL.revokeObjectURL(exportUrlRef.current);
    },
    [],
  );

  const togglePlay = useCallback(() => {
    setPlaying((prev) => {
      if (prev) return false;
      if (timeRef.current >= durationRef.current - 0.02) {
        timeRef.current = 0;
        setCurrentTime(0);
      }
      return true;
    });
  }, []);

  const deleteSelection = useCallback(() => {
    const current = selectionRef.current;
    if (!current) return;
    setTimeline((prev) => {
      if (current.type === 'clip') {
        return { ...prev, clips: prev.clips.filter((clip) => clip.id !== current.id) };
      }
      if (current.type === 'text') {
        return { ...prev, textOverlays: prev.textOverlays.filter((item) => item.id !== current.id) };
      }
      return { ...prev, audio: prev.audio.filter((item) => item.id !== current.id) };
    });
    setSelection(null);
  }, []);

  const splitAtPlayhead = useCallback(() => {
    const current = selectionRef.current;
    if (!current || current.type !== 'clip') {
      toast.error('Select a video clip to split');
      return;
    }
    const laid = layoutClips(timeline.clips);
    const item = laid.find((entry) => entry.clip.id === current.id);
    if (!item) return;
    const local = timeRef.current - item.start;
    if (local <= 0.05 || local >= item.duration - 0.05) {
      toast.error('Move the playhead inside the selected clip to split it');
      return;
    }
    const cut = round(item.clip.trimStart + local * item.clip.speed);
    const first: VideoClip = { ...item.clip, trimEnd: cut };
    const second: VideoClip = { ...item.clip, id: uid(), trimStart: cut, transition: 'none' };
    setTimeline((prev) => {
      const index = prev.clips.findIndex((clip) => clip.id === item.clip.id);
      if (index < 0) return prev;
      const next = [...prev.clips];
      next.splice(index, 1, first, second);
      return { ...prev, clips: next };
    });
    setSelection({ type: 'clip', id: second.id });
    toast.success('Clip split at the playhead');
  }, [timeline.clips]);

  const handlersRef = useRef({ togglePlay, deleteSelection, splitAtPlayhead });
  handlersRef.current = { togglePlay, deleteSelection, splitAtPlayhead };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.code === 'Space') {
        event.preventDefault();
        handlersRef.current.togglePlay();
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        handlersRef.current.deleteSelection();
        return;
      }
      if (event.key === 's' || event.key === 'S') {
        event.preventDefault();
        handlersRef.current.splitAtPlayhead();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const updateClip = (id: string, patch: Partial<VideoClip>) => {
    setTimeline((prev) => ({
      ...prev,
      clips: prev.clips.map((clip) => (clip.id === id ? { ...clip, ...patch } : clip)),
    }));
  };

  const updateText = (id: string, patch: Partial<TextOverlay>) => {
    setTimeline((prev) => ({
      ...prev,
      textOverlays: prev.textOverlays.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const updateAudio = (id: string, patch: Partial<AudioClip>) => {
    setTimeline((prev) => ({
      ...prev,
      audio: prev.audio.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const handleReorder = (from: number, to: number) => {
    setTimeline((prev) => {
      const next = [...prev.clips];
      const [moved] = next.splice(from, 1);
      if (!moved) return prev;
      next.splice(to, 0, moved);
      return { ...prev, clips: next };
    });
  };

  const addTextOverlay = () => {
    const overlay: TextOverlay = {
      id: uid(),
      content: 'Your headline',
      start: round(timeRef.current),
      duration: 3,
      fontSize: 56,
      color: 'foreground',
      position: 'bottom',
    };
    setTimeline((prev) => ({ ...prev, textOverlays: [...prev.textOverlays, overlay] }));
    setSelection({ type: 'text', id: overlay.id });
    toast.success('Text overlay added');
  };

  const handleUpload = async (kind: MediaKind, file: File) => {
    setUploading(kind);
    try {
      const url = kind === 'image' ? await uploadImage(file, 'editor') : await uploadMedia(file, 'editor');
      const length = kind === 'image' ? IMAGE_DEFAULT_DURATION : await probeDuration(url, kind);
      addAsset({ id: uid(), name: file.name, url, kind, duration: length });
      toast.success(`${file.name} added to the media bin`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setUploading(null);
    }
  };

  const handleAddToTimeline = (asset: MediaAsset) => {
    if (asset.kind === 'audio') {
      const clip: AudioClip = {
        id: uid(),
        assetId: asset.id,
        start: round(timeRef.current),
        trimStart: 0,
        trimEnd: asset.duration,
        volume: 0.8,
      };
      setTimeline((prev) => ({ ...prev, audio: [...prev.audio, clip] }));
      setSelection({ type: 'audio', id: clip.id });
      toast.success('Audio added to the audio track');
      return;
    }
    const clip: VideoClip = {
      id: uid(),
      assetId: asset.id,
      trimStart: 0,
      trimEnd: asset.duration,
      speed: 1,
      transition: 'none',
    };
    setTimeline((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
    setSelection({ type: 'clip', id: clip.id });
    toast.success('Clip added to the timeline');
  };

  const handleRemoveAsset = (assetId: string) => {
    const asset = assets.find((item) => item.id === assetId);
    setAssets((prev) => prev.filter((item) => item.id !== assetId));
    setTimeline((prev) => ({
      clips: prev.clips.filter((clip) => clip.assetId !== assetId),
      textOverlays: prev.textOverlays,
      audio: prev.audio.filter((clip) => clip.assetId !== assetId),
    }));
    setSelection(null);
    if (asset) releaseMedia(asset.url);
  };

  const openImport = async () => {
    setImportOpen(true);
    setGenerationsLoading(true);
    try {
      const list = await listGenerations({ limit: 36 });
      setGenerations(list.filter((item) => item.status === 'succeeded' && (item.output_url || item.thumbnail_url)));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not load your creations');
    } finally {
      setGenerationsLoading(false);
    }
  };

  const handleImportGeneration = async (generation: Generation) => {
    const url = generation.output_url ?? generation.thumbnail_url;
    if (!url) {
      toast.error('This creation has no media file');
      return;
    }
    const kind: MediaKind = generation.kind === 'video' ? 'video' : 'image';
    const length =
      kind === 'video'
        ? generation.duration && generation.duration > 0
          ? generation.duration
          : await probeDuration(url, 'video')
        : IMAGE_DEFAULT_DURATION;
    addAsset({
      id: uid(),
      name: generation.prompt.slice(0, 48) || 'AI creation',
      url,
      kind,
      duration: length,
    });
    setImportOpen(false);
    toast.success('Creation added to the media bin');
  };

  const captureThumbnail = async (): Promise<string | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (!blob) return null;
      return await uploadImage(new File([blob], 'thumbnail.jpg', { type: 'image/jpeg' }), 'projects');
    } catch {
      return null;
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const thumbnail = await captureThumbnail();
      const payload = {
        name: projectName.trim() || 'Untitled project',
        timeline: serializeTimeline(timeline, assets),
        duration,
        thumbnail_url: thumbnail,
      };
      if (projectId) {
        await updateProject(projectId, payload);
        toast.success('Project saved');
      } else {
        const created = await createProject(payload);
        setProjectId(created.id);
        toast.success('Project created');
      }
      setProjects(await listProjects());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the project');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectProject = async (value: string) => {
    if (value === 'new') {
      resetEditor();
      return;
    }
    const project = projects.find((item) => item.id === value) ?? (await getProject(value));
    if (!project) {
      toast.error('Project not found');
      return;
    }
    loadProject(project);
  };

  const handleNewProject = () => {
    resetEditor();
    toast.success('Started a new project');
  };

  const handleDeleteProject = async () => {
    if (!projectId) return;
    try {
      await deleteProject(projectId);
      toast.success('Project deleted');
      setProjects(await listProjects());
      resetEditor();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete the project');
    } finally {
      setDeleteOpen(false);
    }
  };

  const handleExportFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          toast.error('Could not capture the current frame');
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${slugify(projectName)}-frame.png`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
        toast.success('Frame exported as PNG');
      }, 'image/png');
    } catch {
      toast.error('This frame cannot be exported — the media may block canvas access.');
    }
  };

  const runExport = async () => {
    if (!exportSupported) {
      setExportOpen(true);
      setExportState({
        status: 'error',
        progress: 0,
        elapsed: 0,
        url: null,
        message: 'This browser does not expose MediaRecorder or canvas.captureStream.',
      });
      toast.error('Video export is not supported in this browser.');
      return;
    }
    if (isEmpty) {
      toast.error('Add a clip or a text overlay before exporting.');
      return;
    }

    if (exportUrlRef.current) {
      URL.revokeObjectURL(exportUrlRef.current);
      exportUrlRef.current = null;
    }
    setPlaying(false);
    setExportOpen(true);
    setExportState({ status: 'rendering', progress: 0, elapsed: 0, url: null, message: null });

    const canvas = document.createElement('canvas');
    canvas.width = PREVIEW_WIDTH;
    canvas.height = PREVIEW_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setExportState({
        status: 'error',
        progress: 0,
        elapsed: 0,
        url: null,
        message: 'Could not create a 2D rendering context.',
      });
      return;
    }

    const stream = canvas.captureStream(30);
    const audioElements: { element: HTMLAudioElement; clip: AudioClip }[] = [];
    const timers: number[] = [];
    let audioContext: AudioContext | null = null;

    if (timeline.audio.length > 0) {
      try {
        const AudioCtor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) {
          audioContext = new AudioCtor();
          const destination = audioContext.createMediaStreamDestination();
          for (const clip of timeline.audio) {
            const asset = assets.find((item) => item.id === clip.assetId);
            if (!asset) continue;
            const element = new Audio();
            element.crossOrigin = 'anonymous';
            element.preload = 'auto';
            element.src = asset.url;
            const source = audioContext.createMediaElementSource(element);
            const gain = audioContext.createGain();
            gain.gain.value = clip.volume;
            source.connect(gain);
            gain.connect(destination);
            audioElements.push({ element, clip });
          }
          destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
        }
      } catch (error) {
        console.warn('Audio mixing is unavailable for this export', error);
      }
    }

    const mimeType = pickMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 5_000_000,
      });
    } catch (error) {
      setExportState({
        status: 'error',
        progress: 0,
        elapsed: 0,
        url: null,
        message: error instanceof Error ? error.message : 'MediaRecorder could not start.',
      });
      return;
    }

    const chunks: BlobPart[] = [];
    const total = Math.max(0.5, duration);
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    const finished = new Promise<Blob>((resolve) => {
      const build = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
      recorder.onstop = build;
      // Safety net: never leave the dialog stuck if onstop never fires.
      window.setTimeout(build, (total + 8) * 1000);
    });

    for (const clip of timeline.clips) {
      const asset = assets.find((item) => item.id === clip.assetId);
      if (!asset || asset.kind !== 'video') continue;
      const element = getVideoElement(asset.url);
      element.muted = true;
      try {
        element.currentTime = clip.trimStart;
      } catch {
        /* ignore */
      }
    }

    recorder.start(250);
    const startedAt = performance.now();

    for (const { element, clip } of audioElements) {
      const length = audioDuration(clip);
      timers.push(
        window.setTimeout(() => {
          try {
            element.currentTime = clip.trimStart;
          } catch {
            /* ignore */
          }
          void element.play().catch(() => undefined);
          timers.push(window.setTimeout(() => element.pause(), length * 1000));
        }, clip.start * 1000),
      );
    }

    let lastReport = 0;
    await new Promise<void>((resolve) => {
      const step = () => {
        const elapsed = (performance.now() - startedAt) / 1000;
        const time = Math.min(elapsed, total);
        const laid = layoutClips(timeline.clips);
        const active = laid.find((item) => time >= item.start && time < item.start + item.duration);
        if (active) {
          const asset = assets.find((item) => item.id === active.clip.assetId);
          if (asset?.kind === 'video') {
            const element = getVideoElement(asset.url);
            const sourceTime = active.clip.trimStart + (time - active.start) * active.clip.speed;
            syncVideo(element, sourceTime, true, active.clip.speed);
          }
        }
        drawFrame(ctx, { timeline, assets, time, width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT });
        if (elapsed - lastReport > 0.12 || elapsed >= total) {
          lastReport = elapsed;
          setExportState((prev) => ({
            ...prev,
            progress: Math.min(99, Math.round((time / total) * 100)),
            elapsed,
          }));
        }
        if (elapsed >= total) {
          resolve();
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });

    recorder.stop();
    const blob = await finished;
    timers.forEach((id) => window.clearTimeout(id));
    audioElements.forEach(({ element }) => {
      element.pause();
      element.removeAttribute('src');
    });
    if (audioContext) void audioContext.close();
    pauseAllVideos();

    const url = URL.createObjectURL(blob);
    exportUrlRef.current = url;
    setExportState({ status: 'done', progress: 100, elapsed: total, url, message: null });
    toast.success('Export complete — download your WebM below.');
  };

  const handleEmptyUpload = (file: File) => {
    const kind: MediaKind = file.type.startsWith('video/')
      ? 'video'
      : file.type.startsWith('audio/')
        ? 'audio'
        : 'image';
    void handleUpload(kind, file);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Studio"
        title="Video Editor"
        description="Assemble clips, text and music on a real timeline, preview every frame, then render a WebM straight in your browser."
        actions={
          <>
            <Button type="button" variant="outline" onClick={handleExportFrame}>
              <ImageIcon className="h-4 w-4" />
              Export frame
            </Button>
            <Button type="button" onClick={() => void runExport()}>
              <Download className="h-4 w-4" />
              Export video
            </Button>
          </>
        }
      />

      <section className="rounded-xl border border-border bg-card p-3">
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 flex-col gap-2 md:flex-row md:items-center">
            <Select value={projectId ?? 'new'} onValueChange={(value) => void handleSelectProject(value)}>
              <SelectTrigger className="h-9 w-full md:w-52">
                <SelectValue placeholder="Select a project" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="new">Unsaved project</SelectItem>
                {projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={projectName}
              onChange={(event) => setProjectName(event.target.value)}
              placeholder="Project name"
              className="h-9 min-w-0 flex-1"
              aria-label="Project name"
            />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5" onClick={handleNewProject}>
              <Plus className="h-3.5 w-3.5" />
              New
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 gap-1.5"
              disabled={!projectId}
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
            <Button type="button" size="sm" className="h-9 gap-1.5" disabled={saving} onClick={() => void handleSave()}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save
            </Button>
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">
          <section className="space-y-3 rounded-xl border border-border bg-card p-3">
            <PreviewStage
              canvasRef={canvasRef}
              timeline={timeline}
              assets={assets}
              time={currentTime}
              playing={playing}
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9"
                aria-label="Back to start"
                onClick={() => seek(0)}
              >
                <SkipBack className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                className="h-9 w-9"
                aria-label={playing ? 'Pause' : 'Play'}
                onClick={togglePlay}
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </Button>
              <span className="font-mono text-xs text-muted-foreground">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
              <div className="ml-auto flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  onClick={() => setMuted((prev) => !prev)}
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </Button>
                <Slider
                  className="w-24"
                  value={[Math.round((muted ? 0 : volume) * 100)]}
                  min={0}
                  max={100}
                  step={1}
                  aria-label="Preview volume"
                  onValueChange={(values) => {
                    const next = (values[0] ?? 0) / 100;
                    setVolume(next);
                    setMuted(next === 0);
                  }}
                />
              </div>
            </div>

            <Slider
              value={[Math.min(currentTime, duration)]}
              min={0}
              max={duration}
              step={0.01}
              aria-label="Seek"
              onValueChange={(values) => seek(values[0] ?? 0)}
            />
          </section>

          {isEmpty ? (
            <EmptyState
              icon={Clapperboard}
              title="Your timeline is empty"
              description="Add a video or image to the media bin, then drop it on the timeline to start building your sequence."
              action={
                <Button type="button" onClick={() => emptyInputRef.current?.click()}>
                  <Plus className="h-4 w-4" />
                  Add media
                </Button>
              }
            />
          ) : (
            <Timeline
              timeline={timeline}
              assets={assets}
              currentTime={currentTime}
              duration={duration}
              selection={selection}
              pps={pps}
              onPpsChange={setPps}
              onSelect={setSelection}
              onSeek={seek}
              onReorder={handleReorder}
            />
          )}

          <input
            ref={emptyInputRef}
            type="file"
            accept="video/*,image/*,audio/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) handleEmptyUpload(file);
              event.target.value = '';
            }}
          />
        </div>

        <div className="min-w-0 space-y-4">
          <Inspector
            timeline={timeline}
            assets={assets}
            selection={selection}
            currentTime={currentTime}
            onUpdateClip={updateClip}
            onUpdateText={updateText}
            onUpdateAudio={updateAudio}
            onDelete={deleteSelection}
            onSplit={splitAtPlayhead}
            onAddText={addTextOverlay}
          />
          <MediaBin
            assets={assets}
            uploading={uploading}
            generations={generations}
            generationsLoading={generationsLoading}
            importOpen={importOpen}
            onImportOpenChange={(open) => {
              setImportOpen(open);
              if (open) void openImport();
            }}
            onUpload={(kind, file) => void handleUpload(kind, file)}
            onAddToTimeline={handleAddToTimeline}
            onRemove={handleRemoveAsset}
            onImportGeneration={(generation) => void handleImportGeneration(generation)}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-card px-3 py-2 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5 font-medium text-foreground">
          <Keyboard className="h-3.5 w-3.5" />
          Shortcuts
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Space</Kbd> Play / pause
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>S</Kbd> Split at playhead
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Del</Kbd> Delete selection
        </span>
      </div>

      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-balance">Export video</DialogTitle>
            <DialogDescription className="text-pretty">
              Rendering {formatTime(duration)} of timeline to WebM with canvas and MediaRecorder.
            </DialogDescription>
          </DialogHeader>

          {!exportSupported ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-destructive">
                <AlertTriangle className="h-3.5 w-3.5" />
                Export is not supported here
              </p>
              <p className="mt-1 text-pretty text-[11px] leading-relaxed text-muted-foreground">
                This browser does not expose MediaRecorder or canvas.captureStream. Try the latest Chrome, Edge or
                Firefox on desktop.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <Progress value={exportState.progress} />
              <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
                <span>{exportState.progress}%</span>
                <span>{formatTime(exportState.elapsed)} elapsed</span>
              </div>

              {exportState.status === 'rendering' && (
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Keep this tab in the foreground — the render runs in real time.
                </p>
              )}

              {exportState.status === 'error' && (
                <p className="text-pretty text-[11px] leading-relaxed text-destructive">{exportState.message}</p>
              )}

              {exportState.status === 'done' && exportState.url && (
                <Button asChild className="w-full">
                  <a href={exportState.url} download={`${slugify(projectName)}.webm`}>
                    <Download className="h-4 w-4" />
                    Download WebM
                  </a>
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-balance">Delete this project?</AlertDialogTitle>
            <AlertDialogDescription className="text-pretty">
              The saved timeline for “{projectName}” will be removed. Uploaded media stays in your storage.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleDeleteProject()}>Delete project</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
