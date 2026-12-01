import { supabase } from '@/lib/supabase';

const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AUDIO_TYPES = new Set(['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/ogg']);

export function mediaUrl(path?: string | null): string | undefined {
  if (!path || !validateMediaReference(path)) return undefined;
  if (/^https:\/\//i.test(path)) return path;
  if (!supabase || path.includes('..') || /^\w+:/.test(path) || path.startsWith('/')) return undefined;
  return supabase.storage.from('word-media').getPublicUrl(path).data.publicUrl;
}

export function validateMediaReference(value: string): boolean {
  const reference = value.trim();
  if (!reference) return true;
  if (reference.length > 2048 || [...reference].some(character => character.charCodeAt(0) < 32)) return false;
  if (/^https:\/\//i.test(reference)) {
    try {
      const url = new URL(reference);
      return !url.username && !url.password && !!url.hostname;
    } catch { return false; }
  }
  return !reference.startsWith('/') && !reference.includes('..') && !/^\w+:/.test(reference);
}

export async function uploadWordMedia(file: File): Promise<string> {
  if (!supabase) throw new Error('إعداد التخزين غير متاح الآن.');
  if (file.size > MAX_MEDIA_BYTES) throw new Error('حجم الملف لازم يكون 5 ميجابايت أو أقل.');
  const contentType = file.type.toLowerCase().split(';')[0];
  if (!ALLOWED_IMAGE_TYPES.has(contentType) && !ALLOWED_AUDIO_TYPES.has(contentType)) {
    throw new Error('الملف لازم يكون صورة PNG أو JPG أو WebP، أو ملف صوت مدعوم.');
  }
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) throw new Error('سجّل الدخول قبل رفع الملف.');
  const safeExtension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
  const path = `${user.id}/${crypto.randomUUID()}.${safeExtension}`;
  const { error } = await supabase.storage.from('word-media').upload(path, file, {
    contentType,
    upsert: false,
    cacheControl: '31536000',
  });
  if (error) throw new Error('فشل رفع الملف. جرّب صورة أو تسجيلًا أصغر.');
  return path;
}
