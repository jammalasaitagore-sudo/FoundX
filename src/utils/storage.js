import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';
import { ApiError } from './ApiError.js';

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Pulls the object path back out of a Supabase public URL. */
export function storagePathFromUrl(url) {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${env.storageBucket}/`;
  const index = url.indexOf(marker);
  if (index === -1) return null;
  return decodeURIComponent(url.slice(index + marker.length).split('?')[0]);
}

/**
 * Uploads a buffer to the item-images bucket under the owner's folder
 * (the bucket policy requires the first path segment to be the user id)
 * and returns the public URL.
 */
export async function uploadItemImage({ userId, file }) {
  if (!file) return null;

  const extension = EXTENSIONS[file.mimetype] ?? 'jpg';
  const objectPath = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;

  const { error } = await supabaseAdmin.storage
    .from(env.storageBucket)
    .upload(objectPath, file.buffer, {
      contentType: file.mimetype,
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new ApiError(500, `Image upload failed: ${error.message}`, 'upload_failed');
  }

  const { data } = supabaseAdmin.storage.from(env.storageBucket).getPublicUrl(objectPath);
  return data?.publicUrl ?? null;
}

/** Deletes an object by its public URL. Failures are logged, never thrown. */
export async function deleteItemImage(url) {
  const objectPath = storagePathFromUrl(url);
  if (!objectPath) return false;

  const { error } = await supabaseAdmin.storage.from(env.storageBucket).remove([objectPath]);
  if (error) {
    console.warn('[FoundX] Could not delete image', objectPath, error.message);
    return false;
  }
  return true;
}
