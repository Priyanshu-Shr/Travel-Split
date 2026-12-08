-- TripSplit PostgreSQL / Supabase Migration
-- Covers Section 7 Data Model, Section 9 Concurrency RPCs, and Section 10.1 Extras

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url text null,
  upi_id text null,
  created_at timestamptz not null default now()
);

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  origin text not null,
  destination text not null,
  start_date date not null,
  end_date date not null,
  currency char(3) not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  join_code text not null unique,
  status text not null check (status in ('planning', 'ongoing', 'closed')) default 'ongoing',
  closed_at timestamptz null,
  budget bigint null check (budget is null or budget > 0),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  version int not null default 1
);

create table if not exists public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('admin', 'member')) default 'member',
  joined_at timestamptz not null default now(),
  left_at timestamptz null,
  unique (trip_id, user_id)
);

create table if not exists public.stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  position int not null,
  name text not null,
  lat double precision null,
  lng double precision null,
  arrival_at timestamptz null,
  departure_at timestamptz null,
  stay_minutes int null,
  notes text null,
  mode_to_next text null check (mode_to_next in ('car', 'bus', 'train', 'flight', 'bike', 'walk')),
  version int not null default 1,
  updated_at timestamptz not null default now(),
  constraint stops_trip_position_unique unique (trip_id, position) deferrable initially deferred
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  amount bigint not null check (amount > 0),
  category text not null check (category in ('stay', 'food', 'transport', 'activities', 'shopping', 'other')),
  expense_date date not null,
  paid_by uuid not null references public.trip_members(id),
  split_type text not null check (split_type in ('equal', 'exact', 'percentage', 'shares')),
  is_fixed_cost boolean not null default false,
  stop_id uuid null references public.stops(id) on delete set null,
  notes text null,
  receipt_url text null,
  original_amount bigint null,
  original_currency char(3) null,
  fx_rate numeric(18, 8) null,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz null
);

create table if not exists public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.trip_members(id),
  share bigint not null check (share >= 0),
  force_included boolean not null default false,
  unique (expense_id, member_id)
);

create table if not exists public.transfers (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_member uuid not null references public.trip_members(id),
  to_member uuid not null references public.trip_members(id),
  amount bigint not null check (amount > 0),
  transfer_date date not null,
  note text null,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz null
);

create table if not exists public.category_budgets (
  trip_id uuid not null references public.trips(id) on delete cascade,
  category text not null check (category in ('stay', 'food', 'transport', 'activities', 'shopping', 'other')),
  amount bigint not null check (amount > 0),
  primary key (trip_id, category)
);

create table if not exists public.settlement_payments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_member uuid not null references public.trip_members(id),
  to_member uuid not null references public.trip_members(id),
  amount bigint not null check (amount > 0),
  status text not null check (status in ('pending', 'paid')) default 'pending',
  paid_at timestamptz null
);

create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  actor uuid not null,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Helper SQL functions for RLS
create or replace function public.is_trip_member(p_trip_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = p_trip_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_trip_admin(p_trip_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = p_trip_id and user_id = auth.uid() and role = 'admin'
  );
$$;

-- Invariant triggers
create or replace function public.guard_last_admin()
returns trigger
language plpgsql
as $$
declare
  remaining_admins int;
begin
  if (tg_op = 'DELETE' and old.role = 'admin')
     or (tg_op = 'UPDATE' and old.role = 'admin' and new.role <> 'admin') then
    select count(*) into remaining_admins
    from public.trip_members
    where trip_id = old.trip_id and id <> old.id and role = 'admin';
    if remaining_admins = 0 then
      raise exception 'A trip must always have at least one admin';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_guard_last_admin on public.trip_members;
create trigger trg_guard_last_admin
before update or delete on public.trip_members
for each row execute function public.guard_last_admin();

-- Transactional RPCs (Section 9)
create or replace function public.reorder_stops(p_trip_id uuid, p_ordered_ids uuid[])
returns void
language plpgsql
security definer
as $$
declare
  v_status text;
  v_idx int := 1;
  v_id uuid;
begin
  if not public.is_trip_member(p_trip_id) then
    raise exception 'Not a member of this trip';
  end if;
  select status into v_status from public.trips where id = p_trip_id;
  if v_status = 'closed' then
    raise exception 'Cannot modify stops on a closed trip';
  end if;

  foreach v_id in array p_ordered_ids loop
    update public.stops
    set position = v_idx, version = version + 1, updated_at = now()
    where id = v_id and trip_id = p_trip_id;
    v_idx := v_idx + 1;
  end loop;
end;
$$;

create or replace function public.insert_stop_after(
  p_trip_id uuid,
  p_after_stop_id uuid,
  p_name text,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
as $$
declare
  v_status text;
  v_after_pos int;
  v_inherited_mode text;
  v_new_id uuid;
begin
  if not public.is_trip_member(p_trip_id) then
    raise exception 'Not a member of this trip';
  end if;
  select status into v_status from public.trips where id = p_trip_id;
  if v_status = 'closed' then
    raise exception 'Cannot modify stops on a closed trip';
  end if;

  select position, coalesce(mode_to_next, 'car')
  into v_after_pos, v_inherited_mode
  from public.stops
  where id = p_after_stop_id and trip_id = p_trip_id;

  if v_after_pos is null then
    raise exception 'Reference stop not found';
  end if;

  update public.stops
  set position = position + 1, version = version + 1, updated_at = now()
  where trip_id = p_trip_id and position > v_after_pos;

  insert into public.stops(trip_id, position, name, notes, mode_to_next)
  values (p_trip_id, v_after_pos + 1, p_name, p_notes, v_inherited_mode)
  returning id into v_new_id;

  return v_new_id;
end;
$$;

create or replace function public.create_expense_with_splits(
  p_trip_id uuid,
  p_title text,
  p_amount bigint,
  p_category text,
  p_expense_date date,
  p_paid_by uuid,
  p_split_type text,
  p_is_fixed_cost boolean,
  p_stop_id uuid,
  p_notes text,
  p_splits jsonb
)
returns uuid
language plpgsql
security definer
as $$
declare
  v_status text;
  v_expense_id uuid;
  v_sum bigint := 0;
  v_item jsonb;
begin
  if not public.is_trip_member(p_trip_id) then
    raise exception 'Not a member of this trip';
  end if;
  select status into v_status from public.trips where id = p_trip_id;
  if v_status = 'closed' then
    raise exception 'Cannot add expenses to a closed trip';
  end if;

  for v_item in select * from jsonb_array_elements(p_splits) loop
    v_sum := v_sum + (v_item->>'share')::bigint;
  end loop;
  if v_sum <> p_amount then
    raise exception 'Split shares (%) do not sum to expense amount (%)', v_sum, p_amount;
  end if;

  insert into public.expenses(
    trip_id, title, amount, category, expense_date, paid_by,
    split_type, is_fixed_cost, stop_id, notes, created_by
  )
  values (
    p_trip_id, p_title, p_amount, p_category, p_expense_date, p_paid_by,
    p_split_type, p_is_fixed_cost, p_stop_id, p_notes, auth.uid()
  )
  returning id into v_expense_id;

  for v_item in select * from jsonb_array_elements(p_splits) loop
    insert into public.expense_splits(expense_id, member_id, share, force_included)
    values (
      v_expense_id,
      (v_item->>'member_id')::uuid,
      (v_item->>'share')::bigint,
      coalesce((v_item->>'force_included')::boolean, false)
    );
  end loop;

  return v_expense_id;
end;
$$;

-- Enable Row Level Security on all tables
alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.stops enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.transfers enable row level security;
alter table public.category_budgets enable row level security;
alter table public.settlement_payments enable row level security;
alter table public.activity_log enable row level security;

create policy "profiles_self_select" on public.profiles for select using (true);
create policy "profiles_self_upsert" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());

create policy "trips_member_read" on public.trips for select using (public.is_trip_member(id));
create policy "trips_admin_update" on public.trips for update using (public.is_trip_admin(id));
create policy "trips_admin_delete" on public.trips for delete using (public.is_trip_admin(id));
create policy "trips_auth_insert" on public.trips for insert with check (auth.uid() is not null);

create policy "members_read" on public.trip_members for select using (public.is_trip_member(trip_id));
create policy "members_admin_write" on public.trip_members for all using (public.is_trip_admin(trip_id));

create policy "stops_member_rw" on public.stops for all using (public.is_trip_member(trip_id));
create policy "expenses_member_rw" on public.expenses for all using (public.is_trip_member(trip_id));
create policy "splits_member_rw" on public.expense_splits for all using (
  exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id))
);
create policy "transfers_member_rw" on public.transfers for all using (public.is_trip_member(trip_id));
create policy "budgets_member_read" on public.category_budgets for select using (public.is_trip_member(trip_id));
create policy "budgets_admin_write" on public.category_budgets for all using (public.is_trip_admin(trip_id));
create policy "settlement_member_rw" on public.settlement_payments for all using (public.is_trip_member(trip_id));
create policy "activity_member_read" on public.activity_log for select using (public.is_trip_member(trip_id));

-- Enable Realtime publications
alter publication supabase_realtime add table public.trips, public.trip_members, public.stops, public.expenses, public.expense_splits, public.transfers, public.settlement_payments;
