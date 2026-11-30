-- 0003_storage_and_helpers.sql: Storage bucket word-media and security policies

-- 1. Create storage bucket for word-media if not exists
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'word-media',
  'word-media',
  true,
  1048576, -- 1MB limit
  array['image/jpeg', 'image/png', 'image/webp', 'audio/webm', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 1048576,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'audio/webm', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg'];

-- 2. Storage RLS Policies
-- Path format: {owner_id}/{filename}

-- Public can read word-media
create policy "word_media_public_read" on storage.objects for select to public
  using (bucket_id = 'word-media');

-- Teacher can insert into own folder {owner_id}/*
create policy "word_media_teacher_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'word-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Teacher can update own files
create policy "word_media_teacher_update" on storage.objects for update to authenticated
  using (
    bucket_id = 'word-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Teacher can delete own files
create policy "word_media_teacher_delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'word-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Helper RPC to regenerate class code
create or replace function public.regenerate_class_code(p_class_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new_code text;
begin
  if not exists (
    select 1 from public.classes
    where id = p_class_id and (owner_id = auth.uid() or public.is_admin())
  ) then
    raise exception 'Unauthorized or class not found' using errcode = '42501';
  end if;

  v_new_code := public.generate_class_code();

  update public.classes
  set code = v_new_code
  where id = p_class_id;

  return v_new_code;
end;
$$;

grant execute on function public.regenerate_class_code(uuid) to authenticated;
