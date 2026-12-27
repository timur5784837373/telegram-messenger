-- Snow Global: daily streaks for one-to-one private chats only.
-- A streak day is counted only after BOTH participants send at least one private message
-- during the same UTC calendar day. Group chats are not involved.
create table if not exists public.private_chat_streak_activity (
  user_low uuid not null,
  user_high uuid not null,
  user_id uuid not null,
  activity_date date not null,
  created_at timestamptz not null default now(),
  primary key (user_low, user_high, user_id, activity_date),
  constraint private_chat_streak_activity_order check (user_low < user_high),
  constraint private_chat_streak_activity_member check (user_id = user_low or user_id = user_high)
);

create table if not exists public.private_chat_streaks (
  user_low uuid not null,
  user_high uuid not null,
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  last_counted_date date,
  updated_at timestamptz not null default now(),
  primary key (user_low, user_high),
  constraint private_chat_streaks_order check (user_low < user_high)
);

alter table public.private_chat_streak_activity enable row level security;
alter table public.private_chat_streaks enable row level security;

drop policy if exists "Participants can read private chat streaks" on public.private_chat_streaks;
create policy "Participants can read private chat streaks"
on public.private_chat_streaks for select to authenticated
using (auth.uid() = user_low or auth.uid() = user_high);

grant select on public.private_chat_streaks to authenticated;
revoke all on public.private_chat_streak_activity from anon, authenticated;
revoke insert, update, delete on public.private_chat_streaks from anon, authenticated;

create or replace function public.track_private_chat_streak()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_low uuid;
  v_high uuid;
  v_peer uuid;
  v_today date := (now() at time zone 'UTC')::date;
begin
  if new.sender_id is null or new.recipient_id is null or new.sender_id = new.recipient_id then
    return new;
  end if;

  v_low := least(new.sender_id, new.recipient_id);
  v_high := greatest(new.sender_id, new.recipient_id);
  v_peer := case when new.sender_id = v_low then v_high else v_low end;

  -- Serialize activity for this pair/day so simultaneous messages cannot miss each other.
  perform pg_advisory_xact_lock(hashtextextended(v_low::text || ':' || v_high::text || ':' || v_today::text, 0));

  insert into public.private_chat_streak_activity(user_low, user_high, user_id, activity_date)
  values (v_low, v_high, new.sender_id, v_today)
  on conflict do nothing;

  if exists (
    select 1 from public.private_chat_streak_activity a
    where a.user_low = v_low
      and a.user_high = v_high
      and a.user_id = v_peer
      and a.activity_date = v_today
  ) then
    insert into public.private_chat_streaks(user_low, user_high, current_streak, best_streak, last_counted_date)
    values (v_low, v_high, 1, 1, v_today)
    on conflict (user_low, user_high) do update
    set current_streak = case
          when public.private_chat_streaks.last_counted_date = v_today
            then public.private_chat_streaks.current_streak
          when public.private_chat_streaks.last_counted_date = v_today - 1
            then public.private_chat_streaks.current_streak + 1
          else 1
        end,
        best_streak = greatest(
          public.private_chat_streaks.best_streak,
          case
            when public.private_chat_streaks.last_counted_date = v_today
              then public.private_chat_streaks.current_streak
            when public.private_chat_streaks.last_counted_date = v_today - 1
              then public.private_chat_streaks.current_streak + 1
            else 1
          end
        ),
        last_counted_date = v_today,
        updated_at = now();
  end if;

  return new;
end;
$$;

drop trigger if exists private_messages_track_streak on public.private_messages;
create trigger private_messages_track_streak
after insert on public.private_messages
for each row execute function public.track_private_chat_streak();
