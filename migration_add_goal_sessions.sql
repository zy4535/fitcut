-- Run once in Supabase (SQL Editor -> New query -> clear the box -> paste -> Run).
-- Adds goal sessions. Safe to run more than once. Nothing existing is changed:
-- your weigh-ins, food and cardio rows are untouched.

create table if not exists public.goal_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade,
  mode         text not null default 'cut',
  start_date   date not null,
  start_weight numeric not null,
  goal_weight  numeric,
  goal_date    date,
  end_date     date,            -- empty while the session is in progress
  end_weight   numeric,
  created_at   timestamptz default now()
);

alter table public.goal_sessions enable row level security;

drop policy if exists "own goal_sessions" on public.goal_sessions;
create policy "own goal_sessions" on public.goal_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Signed-in users may use the table (row-level security still limits them to their own rows).
grant select, insert, update, delete on public.goal_sessions to authenticated;

create index if not exists goal_sessions_user_start on public.goal_sessions (user_id, start_date);
-- At most one session in progress per person.
create unique index if not exists goal_sessions_one_active on public.goal_sessions (user_id) where end_date is null;
