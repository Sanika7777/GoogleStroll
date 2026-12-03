create extension if not exists pgcrypto;

create table if not exists public.stations (
  id text primary key,
  name text not null,
  exit_label text not null,
  line text not null,
  neighborhood text,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now(),
  constraint stations_latitude_range check (lat is null or lat between -90 and 90),
  constraint stations_longitude_range check (lng is null or lng between -180 and 180)
);

create table if not exists public.audits (
  id uuid primary key default gen_random_uuid(),
  station_id text references public.stations(id) on delete set null,
  station_name text not null,
  exit_label text not null,
  line text not null,
  video_path text not null,
  lat double precision,
  lng double precision,
  walkability_score integer not null check (walkability_score between 0 and 100),
  summary text not null,
  focus_areas text[] not null default '{}',
  notes text not null default '',
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  status text not null default 'Draft',
  constraint audits_latitude_range check (lat is null or lat between -90 and 90),
  constraint audits_longitude_range check (lng is null or lng between -180 and 180)
);

create table if not exists public.hazards (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits(id) on delete cascade,
  type text not null,
  severity integer not null check (severity between 1 and 5),
  timestamp_sec double precision not null check (timestamp_sec >= 0 and timestamp_sec <= 30),
  description text not null,
  affects text[] not null default '{}',
  lat double precision,
  lng double precision,
  confirmations integer not null default 0 check (confirmations >= 0),
  status text not null default 'Open',
  created_at timestamptz not null default now(),
  constraint hazards_latitude_range check (lat is null or lat between -90 and 90),
  constraint hazards_longitude_range check (lng is null or lng between -180 and 180),
  constraint hazards_allowed_groups check (
    affects <@ array['wheelchair', 'elderly', 'pram', 'visually_impaired']::text[]
  )
);

create index if not exists audits_created_at_idx on public.audits (created_at desc);
create index if not exists audits_station_id_idx on public.audits (station_id);
create index if not exists hazards_audit_id_idx on public.hazards (audit_id);
create index if not exists hazards_severity_idx on public.hazards (severity);

alter table public.stations enable row level security;
alter table public.audits enable row level security;
alter table public.hazards enable row level security;

drop policy if exists "deny direct station access" on public.stations;
create policy "deny direct station access"
  on public.stations for all to anon, authenticated
  using (false) with check (false);

drop policy if exists "deny direct audit access" on public.audits;
create policy "deny direct audit access"
  on public.audits for all to anon, authenticated
  using (false) with check (false);

drop policy if exists "deny direct hazard access" on public.hazards;
create policy "deny direct hazard access"
  on public.hazards for all to anon, authenticated
  using (false) with check (false);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'videos',
  'videos',
  false,
  52428800,
  array['video/mp4', 'video/quicktime', 'video/webm']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "deny direct video access" on storage.objects;
create policy "deny direct video access"
  on storage.objects for all to anon, authenticated
  using (false) with check (false);
