import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Fingerprint, ImageIcon, Loader2, Pencil, Plus, Sparkles, Trash2, Users, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { UploadDropzone } from '@/components/common/UploadDropzone';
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
import { Card, CardContent } from '@/components/ui/card';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/db/supabase';
import { describeCharacter, truncate } from '@/lib/promptBuilder';
import { createCharacter, deleteCharacter, listCharacters, updateCharacter } from '@/services/api';
import { thumbnailUrl } from '@/services/storage';
import type { Character } from '@/types/types';

interface CharacterForm {
  name: string;
  description: string;
  appearance: string;
  clothing: string;
  facialFeatures: string;
  referenceImageUrl: string | null;
}

const EMPTY_FORM: CharacterForm = {
  name: '',
  description: '',
  appearance: '',
  clothing: '',
  facialFeatures: '',
  referenceImageUrl: null,
};

const CONSISTENCY_TIPS = [
  {
    title: 'Attach a reference image',
    body: 'The engine receives the actual pixels of the portrait, not just a written description.',
  },
  {
    title: 'Write the descriptors',
    body: 'Appearance, clothing and facial features are sent alongside the image to lock the identity.',
  },
  {
    title: 'Reuse the same character',
    body: 'Every generation started from this card carries the same identity block into the new scene.',
  },
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  const letters = parts.map((part) => part.charAt(0).toUpperCase()).join('');
  return letters || '?';
}

async function loadUsageCounts(): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from('generations')
    .select('character_id')
    .not('character_id', 'is', null)
    .limit(1000);
  if (error) throw error;
  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    if (!row.character_id) continue;
    counts[row.character_id] = (counts[row.character_id] ?? 0) + 1;
  }
  return counts;
}

export default function CharacterStudioPage() {
  const navigate = useNavigate();

  const [characters, setCharacters] = useState<Character[]>([]);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Character | null>(null);
  const [form, setForm] = useState<CharacterForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Character | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (showSkeleton = false) => {
    if (showSkeleton) setLoading(true);
    try {
      const [rows, counts] = await Promise.all([listCharacters(), loadUsageCounts()]);
      setCharacters(rows);
      setUsage(counts);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (character: Character) => {
    setEditing(character);
    setForm({
      name: character.name,
      description: character.description ?? '',
      appearance: character.appearance ?? '',
      clothing: character.clothing ?? '',
      facialFeatures: character.facial_features ?? '',
      referenceImageUrl: character.reference_image_url,
    });
    setDialogOpen(true);
  };

  const handleDialogChange = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setEditing(null);
      setForm(EMPTY_FORM);
    }
  };

  const handleSave = async () => {
    const name = form.name.trim();
    if (!name) {
      toast.error('Give the character a name first');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name,
        description: form.description.trim() || null,
        appearance: form.appearance.trim() || null,
        clothing: form.clothing.trim() || null,
        facial_features: form.facialFeatures.trim() || null,
        reference_image_url: form.referenceImageUrl,
      };
      if (editing) {
        await updateCharacter(editing.id, payload);
        toast.success('Character updated');
      } else {
        await createCharacter(payload);
        toast.success('Character created');
      }
      setDialogOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCharacter(deleteTarget.id);
      toast.success('Character deleted');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  const openInImageStudio = (character: Character) => {
    navigate('/image', {
      state: { characterId: character.id, characterPrompt: describeCharacter(character) },
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Character Studio"
        title="Character library"
        description="Keep a cast of consistent identities. Each character carries a reference portrait and written descriptors into every new scene."
        actions={
          <Button type="button" onClick={openCreate} className="h-12 gap-2">
            <Plus className="h-4 w-4" />
            New character
          </Button>
        }
      />

      <Card>
        <CardContent className="p-4 md:p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-muted">
              <Fingerprint className="h-4 w-4 text-primary" />
            </span>
            <h2 className="text-balance text-sm font-semibold tracking-tight">Consistency tips</h2>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {CONSISTENCY_TIPS.map((tip, index) => (
              <div key={tip.title} className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="flex items-center gap-1.5 text-xs font-medium">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary/15 text-[10px] tabular-nums text-primary">
                    {index + 1}
                  </span>
                  {tip.title}
                </p>
                <p className="mt-1.5 text-pretty text-[11px] leading-relaxed text-muted-foreground">{tip.body}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="overflow-hidden rounded-xl border border-border bg-card">
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-2 p-3">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : characters.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No characters yet"
          description="Create a character with a reference portrait and written descriptors, then reuse it across every scene you generate."
          action={
            <Button type="button" onClick={openCreate} className="gap-2">
              <Plus className="h-4 w-4" />
              Create your first character
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
          {characters.map((character) => (
            <Card key={character.id} className="flex h-full flex-col overflow-hidden">
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
                {character.reference_image_url ? (
                  <img
                    src={thumbnailUrl(character.reference_image_url, 480)}
                    alt={character.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="gradient-primary flex h-full w-full items-center justify-center">
                    <span className="text-2xl font-semibold tracking-tight text-primary-foreground">
                      {initials(character.name)}
                    </span>
                  </div>
                )}
                <Badge
                  variant="secondary"
                  className="absolute left-2 top-2 gap-1 bg-background/80 text-[10px] backdrop-blur"
                >
                  <ImageIcon className="h-3 w-3" />
                  {character.reference_image_url ? 'Reference' : 'No reference'}
                </Badge>
              </div>

              <CardContent className="flex flex-1 flex-col gap-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 truncate text-sm font-semibold tracking-tight">{character.name}</h3>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => openEdit(character)}
                      aria-label={`Edit ${character.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => setDeleteTarget(character)}
                      aria-label={`Delete ${character.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <p className="line-clamp-2 text-pretty text-xs leading-relaxed text-muted-foreground">
                  {character.description ? truncate(character.description, 120) : 'No description yet.'}
                </p>

                <p className="flex items-center gap-1.5 text-[11px] tabular-nums text-muted-foreground/80">
                  <ImageIcon className="h-3 w-3" />
                  {usage[character.id] ?? 0} generation{(usage[character.id] ?? 0) === 1 ? '' : 's'} used this character
                </p>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="mt-auto w-full gap-1.5"
                  onClick={() => openInImageStudio(character)}
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Use in generation
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={handleDialogChange}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit character' : 'New character'}</DialogTitle>
            <DialogDescription className="text-pretty text-xs leading-relaxed">
              The reference portrait and these descriptors are both sent to the engine to hold the identity.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="character-name" className="text-xs font-medium text-muted-foreground">
                Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="character-name"
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Mara Voss"
                className="h-11"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="character-description" className="text-xs font-medium text-muted-foreground">
                Description
              </Label>
              <Textarea
                id="character-description"
                value={form.description}
                onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                rows={2}
                placeholder="A weathered deep-space courier in her late thirties"
                className="px-3 text-sm"
              />
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="character-appearance" className="text-xs font-medium text-muted-foreground">
                  Appearance
                </Label>
                <Textarea
                  id="character-appearance"
                  value={form.appearance}
                  onChange={(event) => setForm((prev) => ({ ...prev, appearance: event.target.value }))}
                  rows={2}
                  placeholder="Tall, lean build, cropped silver hair"
                  className="px-3 text-sm"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="character-clothing" className="text-xs font-medium text-muted-foreground">
                  Clothing
                </Label>
                <Textarea
                  id="character-clothing"
                  value={form.clothing}
                  onChange={(event) => setForm((prev) => ({ ...prev, clothing: event.target.value }))}
                  rows={2}
                  placeholder="Frayed flight jacket, utility harness"
                  className="px-3 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="character-face" className="text-xs font-medium text-muted-foreground">
                Facial features
              </Label>
              <Textarea
                id="character-face"
                value={form.facialFeatures}
                onChange={(event) => setForm((prev) => ({ ...prev, facialFeatures: event.target.value }))}
                rows={2}
                placeholder="Sharp cheekbones, a scar through the left brow, grey eyes"
                className="px-3 text-sm"
              />
            </div>

            <UploadDropzone
              label="Reference image"
              hint="A clear, front-facing portrait works best"
              value={form.referenceImageUrl}
              onChange={(url) => setForm((prev) => ({ ...prev, referenceImageUrl: url }))}
            />
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => handleDialogChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || !form.name.trim()}
              className="gap-2"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {editing ? 'Save changes' : 'Create character'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.name ?? 'this character'}?</AlertDialogTitle>
            <AlertDialogDescription className="text-pretty text-xs leading-relaxed">
              This removes the character and its descriptors. Generations that already used it stay in your library.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'Deleting…' : 'Delete character'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
