-- FitCheck schema (docs/PLAN.md §5). Only the server, using the secret key, touches these
-- tables: row-level security is on with no policies, so publishable/anon keys see nothing.

create table installs (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  consent_version text not null,
  consent_at timestamptz not null default now(),
  live_remaining integer not null default 0 check (live_remaining >= 0),
  is_judge boolean not null default false,
  created_at timestamptz not null default now()
);

-- Clothsy upload ids for the shopper photo. The photo itself is never stored.
create table person_images (
  install_id uuid not null references installs (id) on delete cascade,
  person_hash text not null,
  clothsy_image_id text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (install_id, person_hash)
);

create table garment_images (
  install_id uuid not null references installs (id) on delete cascade,
  garment_key text not null,
  title text not null,
  storage_path text not null,
  clothsy_image_id text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (install_id, garment_key)
);

create table tryon_jobs (
  id uuid primary key default gen_random_uuid(),
  install_id uuid not null references installs (id) on delete cascade,
  person_hash text not null,
  garment_key text not null,
  mode text not null check (mode in ('mock', 'live')),
  cached boolean not null default false,
  clothsy_id text,
  status text not null check (status in ('pending', 'success', 'failed')),
  message text,
  storage_path text,
  last_polled_at timestamptz,
  latency_ms integer,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index tryon_jobs_pending on tryon_jobs (install_id, person_hash, garment_key) where status = 'pending';

-- Live results only: a mock placeholder must never be served as a cached real result.
create table tryon_cache (
  person_hash text not null,
  garment_key text not null,
  storage_path text not null,
  created_at timestamptz not null default now(),
  primary key (person_hash, garment_key)
);

alter table installs enable row level security;
alter table person_images enable row level security;
alter table garment_images enable row level security;
alter table tryon_jobs enable row level security;
alter table tryon_cache enable row level security;

-- Takes one live try-on from the install's quota; false when none are left.
create function consume_live_try_on(p_install uuid) returns boolean
language sql as $$
  with taken as (
    update installs set live_remaining = live_remaining - 1
    where id = p_install and live_remaining > 0
    returning 1
  )
  select exists (select 1 from taken);
$$;

create function refund_live_try_on(p_install uuid) returns void
language sql as $$
  update installs set live_remaining = live_remaining + 1 where id = p_install;
$$;

-- Lets exactly one caller poll Clothsy for a job per interval; the others reuse the stored status.
create function claim_tryon_poll(p_job uuid, p_min_interval_ms integer) returns boolean
language sql as $$
  with claimed as (
    update tryon_jobs set last_polled_at = now()
    where id = p_job
      and status = 'pending'
      and (last_polled_at is null
           or last_polled_at < now() - make_interval(secs => p_min_interval_ms / 1000.0))
    returning 1
  )
  select exists (select 1 from claimed);
$$;

revoke execute on function consume_live_try_on(uuid) from public, anon, authenticated;
revoke execute on function refund_live_try_on(uuid) from public, anon, authenticated;
revoke execute on function claim_tryon_poll(uuid, integer) from public, anon, authenticated;
grant execute on function consume_live_try_on(uuid) to service_role;
grant execute on function refund_live_try_on(uuid) to service_role;
grant execute on function claim_tryon_poll(uuid, integer) to service_role;

-- One private bucket: garments/<install>/… and results/<person hash>/…, read via signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fitcheck', 'fitcheck', false, 5242880, array['image/jpeg', 'image/png', 'image/svg+xml'])
on conflict (id) do nothing;
