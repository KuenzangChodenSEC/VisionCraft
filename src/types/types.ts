import type { Database } from './database.types';

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row'];
export type TablesInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update'];

export type Profile = Tables<'profiles'>;
export type Generation = Tables<'generations'>;
export type Character = Tables<'characters'>;
export type Project = Tables<'projects'>;
export type SavedPrompt = Tables<'saved_prompts'>;
export type Like = Tables<'likes'>;
export type ShowcaseItem = Tables<'showcase_items'>;

export type GenerationKind = 'video' | 'image';
export type GenerationStatus = 'queued' | 'processing' | 'succeeded' | 'failed';
