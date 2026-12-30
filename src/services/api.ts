import { supabase } from '@/db/supabase';
import type {
  Character,
  Generation,
  Project,
  SavedPrompt,
  ShowcaseItem,
  TablesInsert,
  TablesUpdate,
} from '@/types/types';

const PAGE_SIZE = 24;

export interface ListGenerationsOptions {
  kind?: 'video' | 'image';
  search?: string;
  favorite?: boolean;
  limit?: number;
  before?: string;
}

export async function listGenerations(options: ListGenerationsOptions = {}): Promise<Generation[]> {
  const { kind, search, favorite, limit = PAGE_SIZE, before } = options;
  let query = supabase
    .from('generations')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (kind) query = query.eq('kind', kind);
  if (favorite) query = query.eq('is_favorite', true);
  if (search?.trim()) query = query.ilike('prompt', `%${search.trim()}%`);
  if (before) query = query.lt('created_at', before);

  const { data, error } = await query;
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function getGeneration(id: string): Promise<Generation | null> {
  const { data, error } = await supabase.from('generations').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createGeneration(payload: TablesInsert<'generations'>): Promise<Generation> {
  const { data, error } = await supabase.from('generations').insert(payload).select('*').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Could not create the generation record');
  return data;
}

export async function updateGeneration(id: string, patch: TablesUpdate<'generations'>): Promise<void> {
  const { error } = await supabase.from('generations').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteGeneration(id: string): Promise<void> {
  const { error } = await supabase.from('generations').delete().eq('id', id);
  if (error) throw error;
}

export async function listPublicGenerations(options: { limit?: number; before?: string; style?: string } = {}): Promise<Generation[]> {
  const { limit = PAGE_SIZE, before, style } = options;
  let query = supabase
    .from('generations')
    .select('*')
    .eq('is_public', true)
    .eq('status', 'succeeded')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (before) query = query.lt('created_at', before);
  if (style) query = query.eq('style', style);

  const { data, error } = await query;
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function listShowcase(): Promise<ShowcaseItem[]> {
  const { data, error } = await supabase
    .from('showcase_items')
    .select('*')
    .order('sort_order', { ascending: true })
    .limit(12);
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function listLikedIds(): Promise<string[]> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return [];
  const { data, error } = await supabase
    .from('likes')
    .select('generation_id')
    .eq('user_id', auth.user.id)
    .limit(500);
  if (error) throw error;
  return (data ?? []).map((row) => row.generation_id);
}

export async function setLike(generationId: string, liked: boolean): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Sign in to like creations');
  if (liked) {
    const { error } = await supabase.from('likes').insert({ generation_id: generationId, user_id: auth.user.id });
    if (error && error.code !== '23505') throw error;
    return;
  }
  const { error } = await supabase
    .from('likes')
    .delete()
    .eq('generation_id', generationId)
    .eq('user_id', auth.user.id);
  if (error) throw error;
}

export async function listCharacters(): Promise<Character[]> {
  const { data, error } = await supabase
    .from('characters')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function createCharacter(payload: TablesInsert<'characters'>): Promise<Character> {
  const { data, error } = await supabase.from('characters').insert(payload).select('*').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Could not save the character');
  return data;
}

export async function updateCharacter(id: string, patch: TablesUpdate<'characters'>): Promise<void> {
  const { error } = await supabase.from('characters').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteCharacter(id: string): Promise<void> {
  const { error } = await supabase.from('characters').delete().eq('id', id);
  if (error) throw error;
}

export async function listProjects(limit = 30): Promise<Project[]> {
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function getProject(id: string): Promise<Project | null> {
  const { data, error } = await supabase.from('projects').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createProject(payload: TablesInsert<'projects'>): Promise<Project> {
  const { data, error } = await supabase.from('projects').insert(payload).select('*').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Could not create the project');
  return data;
}

export async function updateProject(id: string, patch: TablesUpdate<'projects'>): Promise<void> {
  const { error } = await supabase.from('projects').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteProject(id: string): Promise<void> {
  const { error } = await supabase.from('projects').delete().eq('id', id);
  if (error) throw error;
}

export async function listSavedPrompts(limit = 60): Promise<SavedPrompt[]> {
  const { data, error } = await supabase
    .from('saved_prompts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function createSavedPrompt(payload: TablesInsert<'saved_prompts'>): Promise<SavedPrompt> {
  const { data, error } = await supabase.from('saved_prompts').insert(payload).select('*').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Could not save the prompt');
  return data;
}

export async function deleteSavedPrompt(id: string): Promise<void> {
  const { error } = await supabase.from('saved_prompts').delete().eq('id', id);
  if (error) throw error;
}

export async function updateProfile(id: string, patch: TablesUpdate<'profiles'>): Promise<void> {
  const { error } = await supabase.from('profiles').update(patch).eq('id', id);
  if (error) throw error;
}

export async function getStats(): Promise<{ videos: number; images: number; projects: number; favorites: number }> {
  const [videos, images, projects, favorites] = await Promise.all([
    supabase.from('generations').select('id', { count: 'exact', head: true }).eq('kind', 'video'),
    supabase.from('generations').select('id', { count: 'exact', head: true }).eq('kind', 'image'),
    supabase.from('projects').select('id', { count: 'exact', head: true }),
    supabase.from('generations').select('id', { count: 'exact', head: true }).eq('is_favorite', true),
  ]);
  return {
    videos: videos.count ?? 0,
    images: images.count ?? 0,
    projects: projects.count ?? 0,
    favorites: favorites.count ?? 0,
  };
}
