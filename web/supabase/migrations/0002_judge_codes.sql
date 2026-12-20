-- Day 5: judge and owner access codes, and WebP results.

-- Who redeemed which access code. Codes are stored as SHA-256 hashes, never in plain text.
create table judge_redemptions (
  code_hash text not null,
  install_id uuid not null references installs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (code_hash, install_id)
);

alter table judge_redemptions enable row level security;

-- Adds the code's live try-ons to the install and exempts it from the credit floor. Atomic per code.
-- Returns the install's live_remaining, or -1 when the code is already used on p_max_installs installs.
-- Redeeming the same code again on the same install changes nothing.
create function redeem_judge_code(p_install uuid, p_code_hash text, p_bonus integer, p_max_installs integer)
returns integer
language plpgsql as $$
declare
  remaining integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_code_hash));
  if not exists (select 1 from judge_redemptions where code_hash = p_code_hash and install_id = p_install) then
    if (select count(*) from judge_redemptions where code_hash = p_code_hash) >= p_max_installs then
      return -1;
    end if;
    insert into judge_redemptions (code_hash, install_id) values (p_code_hash, p_install);
    update installs set live_remaining = live_remaining + p_bonus, is_judge = true where id = p_install;
  end if;
  select live_remaining into remaining from installs where id = p_install;
  return remaining;
end;
$$;

revoke execute on function redeem_judge_code(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function redeem_judge_code(uuid, text, integer, integer) to service_role;

-- Clothsy's docs list WebP among result formats.
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
where id = 'fitcheck';
