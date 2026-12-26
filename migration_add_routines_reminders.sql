-- Run once in Supabase (SQL Editor -> New query -> clear the box -> paste -> Run).
-- Adds workout routines and reminder settings. Safe to run more than once.

-- A routine: a named list of exercises, optionally planned for certain weekdays.
create table if not exists public.routines (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  name       text not null,
  days       integer[] not null default '{}',       -- 0 = Sunday ... 6 = Saturday
  items      jsonb not null default '[]'::jsonb,    -- [{ lift, sets, reps }]
  last_done  date,
  created_at timestamptz default now()
);
alter table public.routines enable row level security;
drop policy if exists "own routines" on public.routines;
create policy "own routines" on public.routines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.routines to authenticated;
create index if not exists routines_user on public.routines (user_id, created_at);

-- When to remind someone, in their own time zone ('HH:MM', empty = off).
create table if not exists public.reminders (
  user_id    uuid primary key references auth.users on delete cascade,
  tz         text not null default 'UTC',
  lang       text not null default 'en',
  weigh_at   text,
  food_at    text,
  workout_at text,
  sent       jsonb not null default '{}'::jsonb     -- the last day each kind was sent
);
alter table public.reminders enable row level security;
drop policy if exists "own reminders" on public.reminders;
create policy "own reminders" on public.reminders
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.reminders to authenticated;

-- The devices that asked for notifications (the address the browser gives us).
create table if not exists public.push_subs (
  user_id    uuid not null references auth.users on delete cascade,
  endpoint   text not null,
  keys       jsonb not null,
  created_at timestamptz default now(),
  primary key (user_id, endpoint)
);
alter table public.push_subs enable row level security;
drop policy if exists "own push_subs" on public.push_subs;
create policy "own push_subs" on public.push_subs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.push_subs to authenticated;

-- The reminder job runs with the service role.
grant select, insert, update, delete on public.reminders, public.push_subs, public.routines to service_role;

-- Make the new tables visible to the app straight away.
notify pgrst, 'reload schema';
