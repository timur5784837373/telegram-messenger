-- Snow Global: group avatars + safely inviting existing friends
alter table public.chat_groups
  add column if not exists avatar_url text;

create or replace function public.add_group_member(p_group_id text, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group_id public.chat_groups.id%TYPE;
begin
  if auth.uid() is null then
    raise exception 'Нужно войти в аккаунт.';
  end if;

  select id into v_group_id
  from public.chat_groups
  where id::text = p_group_id
    and created_by = auth.uid();

  if v_group_id is null then
    raise exception 'Добавлять участников может только создатель группы.';
  end if;

  if not exists (
    select 1
    from public.friend_requests fr
    where fr.status = 'accepted'
      and (
        (fr.requester_id = auth.uid() and fr.addressee_id = p_user_id)
        or
        (fr.addressee_id = auth.uid() and fr.requester_id = p_user_id)
      )
  ) then
    raise exception 'Добавить можно только подтверждённого друга.';
  end if;

  if not exists (
    select 1 from public.group_members
    where group_id = v_group_id and user_id = p_user_id
  ) then
    insert into public.group_members (group_id, user_id)
    values (v_group_id, p_user_id);
  end if;
end;
$$;

revoke all on function public.add_group_member(text, uuid) from public;
grant execute on function public.add_group_member(text, uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('snow-group-images', 'snow-group-images', true, 5242880,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "snow_group_images_read" on storage.objects;
create policy "snow_group_images_read"
on storage.objects for select
to public
using (bucket_id = 'snow-group-images');

drop policy if exists "snow_group_images_insert_creator" on storage.objects;
create policy "snow_group_images_insert_creator"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'snow-group-images'
  and exists (
    select 1 from public.chat_groups g
    where g.id::text = (storage.foldername(name))[1]
      and g.created_by = auth.uid()
  )
);

drop policy if exists "snow_group_images_update_creator" on storage.objects;
create policy "snow_group_images_update_creator"
on storage.objects for update
to authenticated
using (
  bucket_id = 'snow-group-images'
  and exists (
    select 1 from public.chat_groups g
    where g.id::text = (storage.foldername(name))[1]
      and g.created_by = auth.uid()
  )
)
with check (
  bucket_id = 'snow-group-images'
  and exists (
    select 1 from public.chat_groups g
    where g.id::text = (storage.foldername(name))[1]
      and g.created_by = auth.uid()
  )
);
