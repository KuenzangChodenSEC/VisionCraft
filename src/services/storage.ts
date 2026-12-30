import { supabase } from '@/db/supabase';

const toHex = (value: string) =>
  Array.from(new TextEncoder().encode(value), (b) => b.toString(16).padStart(2, '0')).join('');

function safeName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot > 0 ? fileName.slice(dot).toLowerCase() : '';
  return `${toHex(stem)}${ext}`;
}

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Sign in to upload files');
  return data.user.id;
}

/** Downscale large images in the browser so uploads stay small and fast. */
export async function compressImage(file: File, maxEdge = 1600, quality = 0.85): Promise<Blob> {
  if (!file.type.startsWith('image/')) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  return blob ?? file;
}

export async function uploadImage(file: File, folder = 'references'): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Only PNG, JPG or WEBP images are supported');
  if (file.size > 20 * 1024 * 1024) throw new Error('Image must be smaller than 20MB');
  const userId = await currentUserId();
  const blob = await compressImage(file);
  const name = safeName(file.name.replace(/\.[^.]+$/, '.jpg'));
  const path = `${userId}/${folder}/${crypto.randomUUID()}-${name}`;
  const { data, error } = await supabase.storage
    .from('user-uploads')
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  const { data: urlData } = supabase.storage.from('user-uploads').getPublicUrl(data.path);
  return urlData.publicUrl;
}

export async function uploadMedia(file: File, folder = 'media'): Promise<string> {
  const isVideo = file.type.startsWith('video/');
  const isAudio = file.type.startsWith('audio/');
  if (!isVideo && !isAudio) throw new Error('Only video or audio files are supported here');
  if (file.size > 20 * 1024 * 1024) throw new Error('File must be smaller than 20MB');
  const userId = await currentUserId();
  const path = `${userId}/${folder}/${crypto.randomUUID()}-${safeName(file.name)}`;
  const { data, error } = await supabase.storage
    .from('user-uploads')
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  const { data: urlData } = supabase.storage.from('user-uploads').getPublicUrl(data.path);
  return urlData.publicUrl;
}

export function thumbnailUrl(url: string, width = 480): string {
  if (!url.includes('/storage/v1/object/public/')) return url;
  const [base, rest] = url.split('/storage/v1/object/public/');
  const [bucket, ...pathParts] = rest.split('/');
  const path = pathParts.join('/');
  const { data } = supabase.storage.from(bucket).getPublicUrl(path, {
    transform: { width, resize: 'cover', quality: 72 },
  });
  return data.publicUrl || `${base}/storage/v1/object/public/${rest}`;
}
