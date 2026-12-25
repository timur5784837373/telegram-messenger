-- Snow Global: shared profiles + group descriptions
alter table public.user_profiles
  add column if not exists avatar_url text,
  add column if not exists banner_url text;

alter table public.chat_groups
  add column if not exists description text not null default '';

-- Allow each signed-in user to update only their own public profile.
drop policy if exists "snow_profiles_update_own" on public.user_profiles;
create policy "snow_profiles_update_own"
on public.user_profiles for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

-- Public profile images; writes are restricted to the owner's folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('snow-profiles', 'snow-profiles', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "snow_profile_images_read" on storage.objects;
create policy "snow_profile_images_read"
on storage.objects for select
to public
using (bucket_id = 'snow-profiles');

drop policy if exists "snow_profile_images_insert_own" on storage.objects;
create policy "snow_profile_images_insert_own"
on storage.objects for insert
to authenticated
with check (bucket_id = 'snow-profiles' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "snow_profile_images_update_own" on storage.objects;
create policy "snow_profile_images_update_own"
on storage.objects for update
to authenticated
using (bucket_id = 'snow-profiles' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'snow-profiles' and (storage.foldername(name))[1] = auth.uid()::text);

-- Only the creator can change the group's description.
drop policy if exists "snow_group_creator_update" on public.chat_groups;
create policy "snow_group_creator_update"
on public.chat_groups for update
to authenticated
using (created_by = auth.uid())
with check (created_by = auth.uid());
