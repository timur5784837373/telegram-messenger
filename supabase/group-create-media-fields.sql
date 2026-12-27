-- Snow Global: group creation media and type fields
-- Run once in Supabase SQL Editor before creating groups with cover/avatar uploads.

alter table public.chat_groups
  add column if not exists cover_url text,
  add column if not exists group_type text not null default 'community';

alter table public.chat_groups
  drop constraint if exists chat_groups_group_type_check;

alter table public.chat_groups
  add constraint chat_groups_group_type_check
  check (group_type in ('community','gaming','friends'));

-- The creator can save group metadata. This does not grant members admin rights.
drop policy if exists snow_group_creator_update on public.chat_groups;
create policy snow_group_creator_update
on public.chat_groups for update
to authenticated
using (created_by = auth.uid())
with check (created_by = auth.uid());

-- Reuse the existing public group image bucket. The first folder segment is
-- the group UUID, and only that group's creator may upload or replace images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('snow-group-images','snow-group-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=5242880,
  allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists snow_group_images_public_read on storage.objects;
create policy snow_group_images_public_read on storage.objects
for select using (bucket_id='snow-group-images');

drop policy if exists snow_group_images_creator_upload on storage.objects;
create policy snow_group_images_creator_upload on storage.objects
for insert to authenticated
with check (
  bucket_id='snow-group-images'
  and exists (
    select 1 from public.chat_groups g
    where g.id::text=(storage.foldername(name))[1]
      and g.created_by=auth.uid()
  )
);

drop policy if exists snow_group_images_creator_update on storage.objects;
create policy snow_group_images_creator_update on storage.objects
for update to authenticated
using (
  bucket_id='snow-group-images'
  and exists (
    select 1 from public.chat_groups g
    where g.id::text=(storage.foldername(name))[1]
      and g.created_by=auth.uid()
  )
)
with check (
  bucket_id='snow-group-images'
  and exists (
    select 1 from public.chat_groups g
    where g.id::text=(storage.foldername(name))[1]
      and g.created_by=auth.uid()
  )
);
