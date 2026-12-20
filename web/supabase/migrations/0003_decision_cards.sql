-- Day 6: cached Decision Cards and verdicts. Product facts only: no shopper photo or try-on result.
create table decision_cards (
  cache_key text primary key,
  kind text not null check (kind in ('card', 'verdict')),
  payload jsonb not null,
  model text not null,
  prompt_version text not null,
  created_at timestamptz not null default now()
);

alter table decision_cards enable row level security;
