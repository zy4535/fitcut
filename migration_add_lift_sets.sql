-- Run once in Supabase (SQL Editor -> New query -> clear the box -> paste -> Run).
-- Saves strength sets to your account so they show in History on every device.
-- Safe to run more than once, and safe if an older lift_sets table already exists:
-- nothing is dropped, missing columns are added.

create table if not exists public.lift_sets (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade,
  lift         text not null,              -- "squat", "bench", ... or an exercise name
  weight       numeric,                    -- pounds; empty = bodyweight
  reps         integer not null default 0, -- reps counted
  ok_reps      integer,                    -- reps the coach judged complete
  created_at   timestamptz default now()
);

-- (these three only matter if an older lift_sets table is missing them)
alter table public.lift_sets add column if not exists weight       numeric;
alter table public.lift_sets add column if not exists reps         integer not null default 0;
alter table public.lift_sets add column if not exists ok_reps      integer;
alter table public.lift_sets add column if not exists good_reps    integer;                      -- reps you confirmed
alter table public.lift_sets add column if not exists source       text default 'coach';         -- 'coach' (camera) or 'manual' (typed in)
alter table public.lift_sets add column if not exists details      jsonb;                        -- per-rep tempo / bar path from the coach
alter table public.lift_sets add column if not exists performed_at timestamptz;                  -- when the set was done
update public.lift_sets set performed_at = coalesce(created_at, now()) where performed_at is null;
alter table public.lift_sets alter column performed_at set default now();

alter table public.lift_sets enable row level security;

drop policy if exists "own lift_sets" on public.lift_sets;
create policy "own lift_sets" on public.lift_sets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Signed-in users may use the table (row-level security still limits them to their own rows).
grant select, insert, update, delete on public.lift_sets to authenticated;

create index if not exists lift_sets_user_time on public.lift_sets (user_id, performed_at desc);

-- Make the new table/columns visible to the app straight away.
notify pgrst, 'reload schema';
