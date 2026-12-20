import { expect, it } from 'vitest';
import { createFixture, sql, cleanup, row, session } from './helpers/plan-lifecycle.js';

import { randomUUID, randomBytes } from 'node:crypto';

it('keeps the verified owner, account, workspace and key bound under RLS', () => {
  const f = createFixture();
  const digest = randomBytes(32).toString('hex');
  const verify = (owner = f.owner, d = digest) =>
    sql(`begin; set local role cp_mcp_edge;
 set local search_path=pg_temp,public;
 set local "request.jwt.claim.sub"='${f.other}';
 select internal.mcp_verify_v1(decode('${d}','hex'),'${owner}'); rollback;`);
  try {
    sql(`insert into internal.mcp_api_keys(owner_user_id,label,key_digest,access_profile)
 values ('${f.owner}','fixture',decode('${digest}','hex'),'read')`);
    expect(JSON.parse(verify())).toMatchObject({
      owner: f.owner,
      workspace: f.workspace,
      profile: 'read',
    });
    // Even valid, unexpired owner claims no longer authorize direct SQL calls.
    for (const role of ['anon', 'authenticated', 'service_role', 'cp_mcp_edge']) {
      expect(sql(`select count(*) from pg_proc where pronamespace='api'::regnamespace
        and has_function_privilege('${role}',oid,'execute')`)).toBe('0');
      sql(`begin; set local role ${role};
        do $$ begin
          perform set_config('request.jwt.claims',jsonb_build_object('sub','${f.owner}',
            'role','authenticated','client_id','${randomUUID()}','exp',extract(epoch from now())+3600)::text,true);
          perform api.get_account_profile(1);
          raise exception 'UNEXPECTED_DIRECT_ACCESS';
        exception when insufficient_privilege then null; end $$; rollback;`);
    }
    expect(() => sql(`begin; set local role cp_mcp_edge;
      select internal.mcp_dispatch_v1(null,'${f.owner}','get_account_profile','{}'); rollback;`))
      .toThrow('AUTH_REQUIRED');
    const profile = sql(`begin; set local role cp_mcp_edge;
      select internal.mcp_dispatch_v1(decode('${digest}','hex'),'${f.owner}',
        'get_account_profile','{"p_request_schema_version":1}'); rollback;`);
    expect(profile).toContain(f.owner);
    expect(() => verify(f.other)).toThrow('OWNER_ACCESS_REQUIRED');
    expect(() => verify(f.owner, '00')).toThrow('AUTH_REQUIRED');
    for (const q of [
      'select * from internal.mcp_api_keys',
      'select * from auth.users',
      'select * from public.workspaces',
      'select internal.mcp_account_active_v1()',
      'select api.get_account_profile(1)',
    ]) {
      expect(() => sql('begin; set local role cp_mcp_edge; ' + q + '; rollback;')).toThrow();
    }
    for (const state of [
      "banned_until=now()+interval '1 day'",
      'banned_until=null,deleted_at=now()',
    ]) {
      sql(`update auth.users set ${state} where id='${f.owner}'`);
      expect(() => verify()).toThrow('OWNER_ACCESS_REQUIRED');
    }
    sql(`update auth.users set deleted_at=null where id='${f.owner}';
 update public.workspaces set is_active=false where owner_user_id='${f.owner}'`);
    expect(() => verify()).toThrow('OWNER_ACCESS_REQUIRED');
    sql(`update public.workspaces set is_active=true where owner_user_id='${f.owner}';
 update internal.mcp_api_keys set revoked_at=statement_timestamp() where owner_user_id='${f.owner}'`);
    expect(() => verify()).toThrow('AUTH_REQUIRED');
  } finally {
    cleanup(f);
  }
}, 20000);

it('rejects all writes under read, enforces workspace and preserves first-writer audit across retries', async () => {
  const f = createFixture();
  const d = randomBytes(32).toString('hex');
  const other = randomBytes(32).toString('hex');
  const read = randomBytes(32).toString('hex');
  const key = randomUUID(),
    op = randomUUID(),
    key2 = randomUUID();
  const query = (digest: string, name: string, args: object) =>
    `select internal.mcp_dispatch_v1(decode('${digest}','hex'),'${f.owner}','${name}','${JSON.stringify(args).replaceAll("'", "''")}')`;
  const run = (q: string) => sql('begin; set local role cp_mcp_edge; ' + q + '; commit;');
  const workspace = { p_workspace_public_id: f.workspace, p_request_schema_version: 1 };
  try {
    sql(`insert into internal.mcp_api_keys(public_id,owner_user_id,label,key_digest,access_profile)
 values ('${key}','${f.owner}','a',decode('${d}','hex'),'owner'),
 ('${key2}','${f.owner}','b',decode('${other}','hex'),'owner'),
 (gen_random_uuid(),'${f.owner}','c',decode('${read}','hex'),'read')`);
    const writes = [
      'approve_post',
      'archive_post',
      'cancel_content_plan',
      'claim_content_plan_items',
      'create_content_plan',
      'create_page',
      'discard_post',
      'mark_post_posted',
      'record_post_performance',
      'renew_content_plan_claim',
      'replace_discarded_plan_item',
      'report_content_plan_item_failure',
      'reschedule_post',
      'retry_content_plan_item',
      'revise_post_v2',
      'revoke_post_approval',
      'save_post_v2',
      'trivia_correct_fact',
      'trivia_reverify_fact',
      'update_page',
      'update_trivia_editorial_catalog',
    ];
    for (const name of writes) expect(() => run(query(read, name, workspace))).toThrow('FORBIDDEN');
    expect(() => run(query(d, 'unexpected', workspace))).toThrow('FORBIDDEN');
    expect(() =>
      run(query(d, 'list_pages', { ...workspace, p_workspace_public_id: randomUUID() })),
    ).toThrow('OWNER_ACCESS_REQUIRED');
    expect(() => run(query(d, 'list_pages', { ...workspace, p_owner_user_id: f.other }))).toThrow(
      'VALIDATION_FAILED',
    );
    expect(JSON.parse(run(query(read, 'get_workspace_context', workspace))).data).toBeTruthy();
    const config = row<{ c: unknown }>('select internal.default_trivia_config_v1() c').c;
    const params = {
      ...workspace,
      p_operation_key: op,
      p_name: 'Key fixture',
      p_slug: 'key-' + op,
      p_timezone: 'UTC',
      p_target_markets: ['US'],
      p_niche_key: 'trivia',
      p_config_schema_version: 1,
      p_config: config,
    };
    const call = query(d, 'create_page', params);
    const audit = () =>
      sql(`select mcp_key_id from internal.operation_ledger where operation_key='${op}'`);
    sql('begin; set local role cp_mcp_edge; ' + call + '; rollback;');
    expect(audit()).toBe('');
    run(call);
    run(query(other, 'create_page', params));
    expect(audit()).toBe(key);
    const concurrent = await Promise.all(
      [d, other].map((x) =>
        session(`begin; set local role cp_mcp_edge;
 select internal.mcp_verify_v1(decode('${x}','hex'),'${f.owner}')->>'key_id'; select pg_sleep(0.15);
 select current_setting('request.jwt.claims')::jsonb->>'client_id'; rollback;
 select coalesce(nullif(current_setting('request.jwt.claims',true),''),'clean');`),
      ),
    );
    concurrent.forEach(({ output, code }, i) => {
      expect(code).toBe(0);
      const id = i === 0 ? key : key2;
      expect(output.trim().split('\n').filter(Boolean)).toEqual([id, id, 'clean']);
    });
    sql(
      `update internal.mcp_api_keys set revoked_at=statement_timestamp() where public_id='${key}'`,
    );
    expect(() => run(call)).toThrow('AUTH_REQUIRED');
    expect(audit()).toBe(key);
  } finally {
    cleanup(f);
  }
}, 30000);
