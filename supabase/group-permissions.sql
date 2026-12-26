-- SNOW MESSENGER: group descriptions, administrator roles and granular permissions
-- Run this whole script once in Supabase -> SQL Editor.

alter table public.chat_groups
  add column if not exists description text not null default '';

create table if not exists public.group_admin_permissions (
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  is_admin boolean not null default true,
  can_edit_info boolean not null default false,
  can_add_members boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

alter table public.group_admin_permissions enable row level security;
revoke all on public.group_admin_permissions from anon, authenticated;

create or replace function public.sg_get_group_admin_permissions(p_group_id uuid)
returns table(user_id uuid, is_admin boolean, can_edit_info boolean, can_add_members boolean)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group_id and gm.user_id = auth.uid()
  ) then
    raise exception 'Нет доступа к участникам этой группы';
  end if;
  return query
    select a.user_id, a.is_admin, a.can_edit_info, a.can_add_members
    from public.group_admin_permissions a
    where a.group_id = p_group_id and a.is_admin = true;
end;
$$;

create or replace function public.sg_set_group_admin_permissions(
  p_group_id uuid, p_user_id uuid, p_is_admin boolean,
  p_can_edit_info boolean default false, p_can_add_members boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.chat_groups g
    where g.id = p_group_id and g.created_by = auth.uid()
  ) then
    raise exception 'Только создатель группы может назначать администраторов';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Создатель уже имеет все права';
  end if;
  if not exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group_id and gm.user_id = p_user_id
  ) then
    raise exception 'Этот пользователь не состоит в группе';
  end if;
  if p_is_admin then
    insert into public.group_admin_permissions
      (group_id,user_id,is_admin,can_edit_info,can_add_members,updated_at)
    values
      (p_group_id,p_user_id,true,coalesce(p_can_edit_info,false),coalesce(p_can_add_members,false),now())
    on conflict (group_id,user_id) do update set
      is_admin=true,
      can_edit_info=excluded.can_edit_info,
      can_add_members=excluded.can_add_members,
      updated_at=now();
  else
    delete from public.group_admin_permissions
    where group_id=p_group_id and user_id=p_user_id;
  end if;
end;
$$;

create or replace function public.sg_can_edit_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    exists(select 1 from public.chat_groups g where g.id=p_group_id and g.created_by=auth.uid())
    or exists(select 1 from public.group_admin_permissions a
      where a.group_id=p_group_id and a.user_id=auth.uid()
        and a.is_admin=true and a.can_edit_info=true)
  );
$$;

create or replace function public.sg_update_group_description(p_group_id uuid, p_description text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.sg_can_edit_group(p_group_id) then
    raise exception 'Нет разрешения менять описание группы';
  end if;
  update public.chat_groups
    set description=left(coalesce(p_description,''),500)
    where id=p_group_id;
  if not found then raise exception 'Группа не найдена'; end if;
end;
$$;

create or replace function public.sg_set_group_avatar_url(p_group_id uuid, p_avatar_url text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.sg_can_edit_group(p_group_id) then
    raise exception 'Нет разрешения менять аватар группы';
  end if;
  update public.chat_groups set avatar_url=p_avatar_url where id=p_group_id;
  if not found then raise exception 'Группа не найдена'; end if;
end;
$$;

create or replace function public.sg_add_group_member(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  allowed boolean;
begin
  if auth.uid() is null then raise exception 'Войдите в аккаунт'; end if;

  select (
    exists(select 1 from public.chat_groups g where g.id=p_group_id and g.created_by=auth.uid())
    or exists(select 1 from public.group_admin_permissions a
      where a.group_id=p_group_id and a.user_id=auth.uid()
        and a.is_admin=true and a.can_add_members=true)
  ) into allowed;

  if not coalesce(allowed,false) then
    raise exception 'Нет разрешения добавлять участников';
  end if;

  if not exists (
    select 1 from public.friend_requests f
    where f.status='accepted'
      and ((f.requester_id=auth.uid() and f.addressee_id=p_user_id)
        or (f.addressee_id=auth.uid() and f.requester_id=p_user_id))
  ) then
    raise exception 'Добавлять можно только друзей';
  end if;

  if not exists(select 1 from public.group_members gm where gm.group_id=p_group_id and gm.user_id=p_user_id) then
    insert into public.group_members(group_id,user_id) values(p_group_id,p_user_id);
  end if;
end;
$$;

-- Permit the group creator and explicitly authorized admins to upload/replace
-- the group's avatar in the existing snow-group-images bucket.
drop policy if exists sg_group_images_insert on storage.objects;
create policy sg_group_images_insert on storage.objects
for insert to authenticated
with check (
  bucket_id='snow-group-images'
  and public.sg_can_edit_group(((storage.foldername(name))[1])::uuid)
);

drop policy if exists sg_group_images_update on storage.objects;
create policy sg_group_images_update on storage.objects
for update to authenticated
using (
  bucket_id='snow-group-images'
  and public.sg_can_edit_group(((storage.foldername(name))[1])::uuid)
)
with check (
  bucket_id='snow-group-images'
  and public.sg_can_edit_group(((storage.foldername(name))[1])::uuid)
);

grant execute on function public.sg_get_group_admin_permissions(uuid) to authenticated;
grant execute on function public.sg_set_group_admin_permissions(uuid,uuid,boolean,boolean,boolean) to authenticated;
grant execute on function public.sg_can_edit_group(uuid) to authenticated;
grant execute on function public.sg_update_group_description(uuid,text) to authenticated;
grant execute on function public.sg_set_group_avatar_url(uuid,text) to authenticated;
grant execute on function public.sg_add_group_member(uuid,uuid) to authenticated;
