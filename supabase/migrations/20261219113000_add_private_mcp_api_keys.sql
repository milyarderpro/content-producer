-- CR-064. No secrets, login roles or production keys are provisioned by migrations.
create role cp_key_admin nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant cp_key_admin to postgres;
grant usage on schema internal to cp_key_admin;

create table internal.mcp_api_keys (
  public_id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  label text not null check (label ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,47}$' and label !~* '^cp_'),
  key_digest bytea not null unique check (octet_length(key_digest) = 32),
  access_profile text not null check (access_profile in ('read','owner')),
  created_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz check (isfinite(expires_at) and expires_at > created_at),
  revoked_at timestamptz check (isfinite(revoked_at) and revoked_at >= created_at)
);
create index mcp_api_keys_owner_idx on internal.mcp_api_keys(owner_user_id);
alter table internal.mcp_api_keys enable row level security;
revoke all on internal.mcp_api_keys from public, anon, authenticated, service_role, content_producer_api_owner;
grant select(public_id,owner_user_id,label,access_profile,created_at,expires_at,revoked_at),
  insert(owner_user_id,label,access_profile,key_digest,expires_at),update(revoked_at)
  on internal.mcp_api_keys to cp_key_admin;
create policy key_metadata on internal.mcp_api_keys for select to cp_key_admin using (true);
create policy key_issue on internal.mcp_api_keys for insert to cp_key_admin
  with check (revoked_at is null);
create policy key_revoke on internal.mcp_api_keys for update to cp_key_admin
  using (revoked_at is null) with check (revoked_at = statement_timestamp());
