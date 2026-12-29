-- ASTRA v1 — Minimal Supabase Schema for Cloud Saves & Non-PII Lifecycle Analytics.
-- Paste into Supabase SQL Editor when enabling VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY.

create table if not exists public.player_saves (
  player_id text primary key,
  schema_version integer not null default 2,
  renown_points integer not null default 0,
  updated_at timestamptz not null default now(),
  envelope jsonb not null
);

create index if not exists idx_player_saves_updated_at
  on public.player_saves (updated_at desc);

create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  player_id text not null,
  event_name text not null,
  event_ts timestamptz not null default now(),
  props jsonb not null default '{}'::jsonb
);

create index if not exists idx_analytics_events_name_ts
  on public.analytics_events (event_name, event_ts desc);

-- Row Level Security (enable and tighten with Supabase Auth JWTs before public launch)
alter table public.player_saves enable row level security;
alter table public.analytics_events enable row level security;

-- Guest-mode policies (replace with auth.uid() matching once account linking is enabled)
create policy "guest_upsert_own_save" on public.player_saves
  for all using (true) with check (true);

create policy "guest_insert_analytics" on public.analytics_events
  for insert with check (true);
