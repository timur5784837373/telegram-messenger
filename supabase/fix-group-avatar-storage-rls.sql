-- Fix group avatar Storage RLS and group invitations.
-- Allows the creator/current member to upload or replace the group's avatar.
create or replace function public.can_manage_group_avatar(p_group_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_groups g
    where g.id::text = p_group_id
      and (
        g.created_by = auth.uid()
        or exists (
          select 1 from public.group_members gm
          where gm.group_id = g.id and gm.user_id = auth.uid()
        )
      )
  );
$$;

grant execute on function public.can_manage_group_avatar(text) to authenticated;

drop policy if exists snow_group_images_creator_upload on storage.objects;
drop policy if exists snow_group_images_creator_update on storage.objects;
drop policy if exists snow_group_images_creator_delete on storage.objects;
drop policy if exists snow_group_images_public_read on storage.objects;

create policy snow_group_images_public_read
on storage.objects for select
using (bucket_id = 'snow-group-images');

create policy snow_group_images_creator_upload
on storage.objects for insert to authenticated
with check (
  bucket_id = 'snow-group-images'
  and public.can_manage_group_avatar((storage.foldername(name))[1])
);

create policy snow_group_images_creator_update
on storage.objects for update to authenticated
using (
  bucket_id = 'snow-group-images'
  and public.can_manage_group_avatar((storage.foldername(name))[1])
)
with check (
  bucket_id = 'snow-group-images'
  and public.can_manage_group_avatar((storage.foldername(name))[1])
);

create policy snow_group_images_creator_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'snow-group-images'
  and public.can_manage_group_avatar((storage.foldername(name))[1])
);
