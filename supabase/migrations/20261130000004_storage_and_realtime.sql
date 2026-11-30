-- =====================================================================
-- 04. FILE STORAGE AND REALTIME
-- =====================================================================

-- ---------- buckets ----------
-- Public buckets: anyone with the file URL can view the image.
-- chat-images is private: only the two people in the chat can view.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars',        'avatars',        true,  2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('store-assets',   'store-assets',   true,  5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('product-images', 'product-images', true,  5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('chat-images',    'chat-images',    false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Public buckets: files live under a folder named after the uploader's
-- user id, e.g.  product-images/<user id>/<file name>.jpg
create policy "Users see their own uploads"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('avatars', 'store-assets', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users upload into their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('avatars', 'store-assets', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users replace their own uploads"
  on storage.objects for update to authenticated
  using (
    bucket_id in ('avatars', 'store-assets', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('avatars', 'store-assets', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users delete their own uploads"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('avatars', 'store-assets', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Chat photos live under a folder named after the conversation id:
--   chat-images/<conversation id>/<file name>.jpg
create policy "Chat members view chat photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-images'
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (select auth.uid()) in (c.buyer_id, c.seller_id)
    )
  );

create policy "Chat members send chat photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-images'
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (select auth.uid()) in (c.buyer_id, c.seller_id)
    )
  );

-- ---------- realtime ----------
-- Lets the app receive new chat messages, unread badges and order
-- status changes instantly. Row Level Security still applies.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
    alter publication supabase_realtime add table public.conversations;
    alter publication supabase_realtime add table public.orders;
  end if;
end;
$$;
