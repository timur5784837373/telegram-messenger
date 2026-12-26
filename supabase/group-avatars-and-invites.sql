-- Snow Global: group avatars and safe friend invitations
alter table public.chat_groups
  add column if not exists avatar_url text;

-- Public bucket: images are visible to group members and guests with the public URL.
insert into storage.buckets (id, name, public)
values ('snow-group-images', 'snow-group-images', true)
on conflict (id) do update set public = true;

create or replace function public.add_group_member(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Необходимо войти в аккаунт.';
  end if;
  if p_user_id is null or p_user_id = auth.uid() then
    raise exception 'Нельзя добавить этот аккаунт.';
  end if;
  if not exists (
    select 1 from public.chat_groups
    where id = p_group_id and created_by = auth.uid()
  ) then
    raise exception 'Добавлять участников может только создатель группы.';
  end if;
  if not exists (
    select 1 from public.friend_requests
    where status = 'accepted'
      and ((requester_id = auth.uid() and addressee_id = p_user_id)
        or (requester_id = p_user_id and addressee_id = auth.uid()))
  ) then
    raise exception 'Добавить можно только подтверждённого друга.';
  end if;
  if not exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = p_user_id
  ) then
    insert into public.group_members (group_id, user_id)
    values (p_group_id, p_user_id);
  end if;
end;
$$;

create or replace function public.set_group_avatar_url(p_group_id uuid, p_avatar_url text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Необходимо войти в аккаунт.';
  end if;
  update public.chat_groups
  set avatar_url = p_avatar_url
  where id = p_group_id and created_by = auth.uid();
  if not found then
    raise exception 'Изменять фотографию может только создатель группы.';
  end if;
end;
$$;

grant execute on function public.add_group_member(uuid, uuid) to authenticated;
grant execute on function public.set_group_avatar_url(uuid, text) to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='snow_group_images_public_read') then
    create policy snow_group_images_public_read on storage.objects
      for select using (bucket_id = 'snow-group-images');
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='snow_group_images_creator_upload') then
    create policy snow_group_images_creator_upload on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'snow-group-images'
        and exists (
          select 1 from public.chat_groups g
          where g.id::text = (storage.foldername(name))[1]
            and g.created_by = auth.uid()
        )
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='snow_group_images_creator_update') then
    create policy snow_group_images_creator_update on storage.objects
      for update to authenticated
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
  end if;
end $$;
