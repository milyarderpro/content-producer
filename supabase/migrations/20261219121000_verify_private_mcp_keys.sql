-- CR-064: only a dedicated server login may assume cp_mcp_edge.
create role cp_mcp_edge nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role cp_mcp_guard nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant cp_mcp_edge, cp_mcp_guard to postgres;
grant usage on schema internal to cp_mcp_edge, cp_mcp_guard;
grant usage on schema public to cp_mcp_guard;

-- Auth owns its schema (CR-009). Only this argument-free boolean crosses
-- that boundary. Neither the login nor the guard can query auth.users.
create function internal.mcp_account_active_v1() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where id = auth.uid()
    and deleted_at is null and (banned_until is null or banned_until <= statement_timestamp()));
$$;
revoke all on function internal.mcp_account_active_v1() from public,anon,authenticated,service_role,cp_mcp_edge;
grant execute on function internal.mcp_account_active_v1(), internal.current_auth_uid_v1() to cp_mcp_guard;

grant select(owner_user_id,public_id,is_active) on public.workspaces to cp_mcp_guard;
create policy mcp_active_workspace on public.workspaces for select to cp_mcp_guard
  using (is_active and owner_user_id=(select internal.current_auth_uid_v1()));
grant select(public_id,owner_user_id,key_digest,access_profile,expires_at,revoked_at)
  on internal.mcp_api_keys to cp_mcp_guard;
create policy key_verify on internal.mcp_api_keys for select to cp_mcp_guard
  using (revoked_at is null and (expires_at is null or expires_at > statement_timestamp()));
-- FOR SHARE requires UPDATE privilege. No updated row can pass WITH CHECK.
grant update(label) on internal.mcp_api_keys to cp_mcp_guard;
create policy key_lock on internal.mcp_api_keys for update to cp_mcp_guard
  using (revoked_at is null) with check (false);

grant create on schema internal to cp_mcp_guard;
create function internal.mcp_verify_v1(p_digest bytea,p_expected_owner uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  k record;
  workspace uuid;
begin
  select public_id,owner_user_id,access_profile into k
    from internal.mcp_api_keys where key_digest=p_digest
      and revoked_at is null and (expires_at is null or expires_at > clock_timestamp())
    for share;
  if not found then raise exception 'AUTH_REQUIRED'; end if;
  if k.owner_user_id is distinct from p_expected_owner then raise exception 'OWNER_ACCESS_REQUIRED'; end if;
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims',jsonb_build_object(
    'sub',k.owner_user_id,'role','authenticated','client_id',k.public_id)::text,true);
  if internal.current_auth_uid_v1() is distinct from k.owner_user_id or not internal.mcp_account_active_v1()
    then raise exception 'OWNER_ACCESS_REQUIRED'; end if;
  select public_id into strict workspace from public.workspaces
    where owner_user_id=k.owner_user_id and is_active;
  return jsonb_build_object('owner',k.owner_user_id,'workspace',workspace,
    'key_id',k.public_id,'profile',k.access_profile);
exception when no_data_found or too_many_rows then
  raise exception 'OWNER_ACCESS_REQUIRED';
end;
$$;
alter function internal.mcp_verify_v1(bytea,uuid) owner to cp_mcp_guard;
revoke create on schema internal from cp_mcp_guard;
revoke all on function internal.mcp_verify_v1(bytea,uuid) from public,anon,authenticated,service_role;
grant execute on function internal.mcp_verify_v1(bytea,uuid) to cp_mcp_edge;
