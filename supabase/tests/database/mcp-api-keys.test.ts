import { expect, it } from 'vitest';
import { localQuery } from './helpers/local-query.js';

it('denies direct key access to all public and business roles', () => {
  expect(
    localQuery(`select count(*) from pg_roles where rolname in
    ('anon','authenticated','service_role','content_producer_api_owner')
    and not has_any_column_privilege(rolname,'internal.mcp_api_keys','SELECT,INSERT,UPDATE,REFERENCES')
    and not has_table_privilege(rolname,'internal.mcp_api_keys','DELETE,TRUNCATE,TRIGGER')`),
  ).toBe('4');
  expect(
    localQuery(`select relrowsecurity from pg_class where oid='internal.mcp_api_keys'::regclass`),
  ).toBe('t');
});

it('allows issuance and irreversible revocation with no digest read or privilege escalation', () => {
  expect(
    localQuery(`begin;
    insert into auth.users(id) values ('11111111-2222-4333-8444-555555555555');
    set local role cp_key_admin;
    insert into internal.mcp_api_keys(owner_user_id,label,key_digest,access_profile)
      values ('11111111-2222-4333-8444-555555555555','fixture',decode(repeat('aa',32),'hex'),'read');
    select count(*) from internal.mcp_api_keys where label='fixture' and expires_at is null;
    do $$ begin
      begin perform key_digest from internal.mcp_api_keys; raise exception 'digest leak';
      exception when insufficient_privilege then null; end;
      begin update internal.mcp_api_keys set access_profile='owner'; raise exception 'escalation';
      exception when insufficient_privilege then null; end;
    end $$;
    update internal.mcp_api_keys set revoked_at=statement_timestamp() where label='fixture';
    update internal.mcp_api_keys set revoked_at=null where label='fixture';
    select count(*) from internal.mcp_api_keys where label='fixture' and revoked_at is not null;
    rollback;`),
  ).toBe('1\n1');
});
