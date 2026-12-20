import * as ep from '../supabase/tests/database/helpers/editorial-post.js';
import { activeMcpToolNames } from './mcp-catalog-inventory.js';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  completeFixtureItem,
  createPlan,
  insertPost,
  localDatabaseContainerId,
  row,
  stateDigest,
} from '../supabase/tests/database/helpers/plan-lifecycle.js';
import { keyFixture } from './mcp-key-fixture.js';
import { cleanup as postCleanup } from '../supabase/tests/database/helpers/trivia-v2.js';
import { fixture, time } from '../supabase/tests/database/helpers/trivia-rpc.js';

async function freeLoopbackPort(): Promise<number> {
  const server = createServer();
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('LOCAL_GATE_PORT_UNAVAILABLE');
    return address.port;
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

// Validate the database container, network, volume and loopback binding before writes.
localDatabaseContainerId();
const hostPort = await freeLoopbackPort();
const resource = `http://127.0.0.1:${hostPort}/mcp`;
const dir = mkdtempSync(join(tmpdir(), 'phase-6-batch-a-'));
let f!: ReturnType<typeof fixture>;
let keys: ReturnType<typeof keyFixture> | undefined;
let fixtureCreated = false;
let bearer!: string;
let foreignBearer!: string;
function check(condition: unknown, label: string): asserts condition {
  if (!condition) throw new Error(label);
}
let logs = '';
let host: ReturnType<typeof spawn> | undefined;
const timings: number[] = [];
async function rpcHttp(method: string, params?: object, auth = bearer) {
  const started = performance.now();
  const response = await fetch(resource, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: 'Bearer ' + auth,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 66, method, ...(params ? { params } : {}) }),
  });
  timings.push(performance.now() - started);
  const raw = await response.text();
  check(
    !keys?.leaked(raw) &&
      !raw.includes(auth) &&
      !raw.includes(bearer) &&
      !raw.includes(foreignBearer),
    'BEARER_RESPONSE_LEAK',
  );
  const frame = raw.split('\n').find((line) => line.startsWith('data: '));
  return { status: response.status, body: JSON.parse(frame ? frame.slice(6) : raw) };
}
async function call(name: string, input: object, error?: string) {
  const response = await rpcHttp('tools/call', { name, arguments: input });
  check(response.status === 200, 'MCP_TOOL_HTTP_STATUS');
  const result = response.body.result;
  if (error) {
    const received = String(result?.structuredContent?.error?.code ?? 'NONE');
    const safeReceived = /^[A-Z_]{1,60}$/.test(received) ? received : 'NO_SAFE_ERROR';
    check(
      result?.isError === true && result.structuredContent?.error?.code === error,
      'EXPECTED_' + error + '_GOT_' + safeReceived,
    );
  } else
    check(
      result?.isError !== true && result?.structuredContent?.data,
      'TOOL_FAILED_' + name.toUpperCase(),
    );
  return result?.structuredContent?.data;
}
const common = () => ({ request_schema_version: 1, workspace_public_id: f.workspace });
const write = () => ({ ...common(), operation_key: randomUUID() });
const itemArgs = (id: string) => ({
  ...write(),
  plan_item_public_id: id,
  reason: 'The user requested recovery.',
});
async function inspector(method: string, name?: string, input?: object, expectedExit = 0) {
  const configPath = join(dir, 'inspector.json');
  writeFileSync(
    configPath,
    JSON.stringify({
      mcpServers: {
        local: {
          type: 'http',
          url: resource,
          headers: { Authorization: 'Bearer ' + bearer },
          suppressNotificationStream: true,
        },
      },
    }),
    { mode: 0o600 },
  );
  const argv = [
    '--yes',
    '@modelcontextprotocol/inspector@2.5.0',
    '--cli',
    '--config',
    configPath,
    '--server',
    'local',
    '--connect-timeout',
    '10000',
    '--stored-auth-only',
    '--format',
    'json',
    '--method',
    method,
  ];
  const inputPath = join(dir, 'tool-input.json');
  if (name) {
    argv.push('--tool-name', name);
    writeFileSync(inputPath, JSON.stringify(input), { mode: 0o600 });
  }
  const result = await new Promise<{ code: number; output: string }>((resolve, reject) => {
    const child = spawn('npx', argv, {
      env: {
        ...process.env,
        NODE_OPTIONS: [
          process.env.NODE_OPTIONS ?? '',
          '--import=' + pathToFileURL(join(process.cwd(), 'scripts/inspector-input.mjs')).href,
        ]
          .join(' ')
          .trim(),
        ...(name ? { CP_INSPECTOR_ARGUMENT_FILE: inputPath } : {}),
        MCP_STORAGE_DIR: dir,
        MCP_INSPECTOR_OAUTH_STATE_PATH: join(dir, 'oauth.json'),
        MCP_AUTO_OPEN_ENABLED: 'false',
      },
    });
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += String(chunk);
    });
    child.stderr.on('data', () => {}); // Never emit CLI payload/error output or tokens.
    child.on('error', () => reject(new Error('INSPECTOR_PROCESS_FAILED')));
    child.on('close', (code) => resolve({ code: code ?? 1, output }));
  });
  check(!keys?.leaked(result.output) && !result.output.includes(bearer), 'INSPECTOR_BEARER_LEAK');
  check(
    !/cp_[A-Za-z0-9_-]{32}|postgres(?:ql)?:\/\/[^\s/]+@/i.test(result.output),
    'INSPECTOR_PRIVATE_OUTPUT',
  );
  let parsed;
  try {
    parsed = result.output.trim() ? JSON.parse(result.output) : {};
  } catch {
    throw new Error('INSPECTOR_RESPONSE_INVALID');
  }
  const rawCode = String(parsed?.result?.structuredContent?.error?.code ?? 'UNKNOWN');
  const safeCode = /^[A-Z_]{1,60}$/.test(rawCode) ? rawCode : 'UNSAFE_ERROR';
  check(
    result.code === expectedExit,
    `INSPECTOR_EXIT_${method.replaceAll('/', '_').toUpperCase()}_${(name ?? 'handshake').toUpperCase()}_${result.code}_EXPECTED_${expectedExit}_${safeCode}`,
  );
  console.info(`Inspector 2.5.0 ${method} ${name ?? ''}: exit ${result.code}`);
  return parsed.result;
}
try {
  f = fixture();
  fixtureCreated = true;
  keys = keyFixture(f.owner, f.other);
  bearer = keys.bearer;
  foreignBearer = keys.foreign;
  host = spawn(
    'deno',
    [
      'run',
      '--allow-env',
      `--allow-net=127.0.0.1:${hostPort},127.0.0.1:${keys.port}`,
      '--config',
      'supabase/functions/deno.json',
      'supabase/functions/batch_a_server.ts',
      String(hostPort),
    ],
    {
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        NODE_ENV: 'test',
        AI_AGENT: 'none',
        APPVEYOR: '1',
        MCP_KEY_DB_URL: keys.url,
        MCP_OWNER_USER_ID: f.owner,
        MCP_RESOURCE_URL: resource,
      },
    },
  );
  host.stdout?.on('data', (chunk) => {
    logs += String(chunk);
  });
  host.stderr?.on('data', (chunk) => {
    logs += String(chunk);
  });
  let ready = false;
  for (let n = 0; n < 600; n++) {
    check(host.exitCode === null, 'LOCAL_HTTP_HOST_EXITED');
    try {
      ready = (await fetch(resource + '/health')).ok;
    } catch {
      /* starting */
    }
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  check(ready, 'LOCAL_HTTP_HOST_NOT_READY');
  check((await rpcHttp('tools/list', {}, 'invalid.jwt.token')).status === 401, 'JWT_DENIAL');
  const readOnly = await rpcHttp('tools/call', { name: 'create_page', arguments: {} }, keys.read);
  check(readOnly.status === 403, 'READ_KEY_WRITE_DENIAL');
  check(
    (
      await rpcHttp('initialize', {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'batch-a', version: '1' },
      })
    ).status === 200,
    'INITIALIZE',
  );
  const tools = (await rpcHttp('tools/list')).body.result.tools;
  check(tools.length === activeMcpToolNames().length, 'EXACT_TOOL_COUNT');
  {
    const names = tools.map((tool: { name: string }) => tool.name);
    const retired = [
      'trivia_find_similar_facts',
      'trivia_register_and_reserve_facts',
      'trivia_release_facts',
      'save_post',
      'revise_post',
    ];
    check(
      new Set(names).size === activeMcpToolNames().length &&
        activeMcpToolNames().every((name) => names.includes(name)) &&
        retired.every((name) => !names.includes(name)),
      'V2_CATALOG_CENSUS',
    );
    await inspector('initialize');
    const listed = await inspector('tools/list');
    check(
      listed.tools.length === names.length &&
        listed.tools.every((tool: { name: string }) => names.includes(tool.name)),
      'INSPECTOR_V2_CENSUS',
    );
    const validNames = new Set<string>();
    // Inspector JSON is dynamically typed; each response is checked before use.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const valid = async (name: string, input: object): Promise<any> => {
      const result = await inspector('tools/call', name, input);
      const data =
        name === 'get_account_profile'
          ? result?.structuredContent
          : result?.structuredContent?.data;
      if (result?.isError === true || !data) {
        const rawCode = String(result?.structuredContent?.error?.code ?? 'MISSING_DATA');
        const code = /^[A-Z_]{1,60}$/.test(rawCode) ? rawCode : 'UNSAFE_ERROR';
        throw new Error('INSPECTOR_V2_VALID_' + name.toUpperCase() + '_' + code);
      }
      check(!validNames.has(name), 'INSPECTOR_V2_DUPLICATE_VALID');
      validNames.add(name);
      return data;
    };
    await valid('get_account_profile', {});
    await valid('get_workspace_context', common());
    await valid('list_pages', common());
    // Config1 remains in production: validate its actual SQL response through
    // authenticated Inspector as well as the config2 valid-tool path below.
    const legacyResult = await inspector('tools/call', 'get_page_generation_context', {
      ...common(),
      page_public_id: f.page,
      niche_key: 'trivia',
      recent_post_limit: 1,
    });
    const legacyContext = legacyResult?.structuredContent?.data;
    check(legacyResult?.isError !== true && legacyContext, 'INSPECTOR_CONFIG1_CONTEXT_OUTPUT');
    check(
      legacyContext.page.page_public_id === f.page &&
        legacyContext.module.config_schema_version === 1 &&
        JSON.stringify(legacyContext.module.config_schema_versions) === '[1,2]' &&
        legacyContext.config_public_id ===
          row<{ public_id: string }>(
            `select c.public_id from public.page_niche_configs c join public.pages p on p.id=c.page_id where p.public_id='${f.page}'`,
          ).public_id,
      'INSPECTOR_CONFIG1_CONTEXT_IDENTITY',
    );
    console.info('CR-062 config1 database -> authenticated Inspector context: PASS');
    ep.privateCall(
      f,
      `internal.editorial_seed_profiles_v2((select id from public.workspaces where public_id='${f.workspace}'))`,
    );
    const catalog = await valid('get_trivia_editorial_catalog', {
      ...common(),
      filter: { kind: 'profile', key: 'dyk', version: 1 },
      include_examples: true,
    });
    const profile = catalog.definitions[0];
    const definition = ep.definition(f, 'format', 'themed_curiosity');
    const published = await valid('update_trivia_editorial_catalog', {
      ...write(),
      expected_editorial_catalog_version: catalog.editorial_catalog_version,
      change: {
        action: 'publish',
        kind: 'format',
        key: 'inspector_curiosity',
        expected_previous_version: null,
        payload: { ...definition.payload, display_name: 'Inspector curiosity' },
      },
    });
    const config = {
      config_schema_version: 2,
      editorial_profile_ref: profile.reference,
      allowed_format_refs: [...profile.payload.format_refs, published.reference],
      format_weights: { ...profile.payload.format_weights, inspector_curiosity: 0 },
    };
    const page = (
      await valid('create_page', {
        ...write(),
        name: 'V2 Inspector Page',
        slug: f.prefix + '-v2-inspector',
        timezone: 'UTC',
        target_markets: ['US'],
        niche_key: 'trivia',
        config_schema_version: 2,
        config,
      })
    ).page;
    await valid('update_page', {
      ...write(),
      page_public_id: page.page_public_id,
      expected_page_updated_at: page.updated_at,
      page_patch: { name: 'V2 Inspector Page updated' },
    });
    await valid('list_content_plans', common());
    const plan = await valid('create_content_plan', {
      ...write(),
      page_public_id: page.page_public_id,
      niche_key: 'trivia',
      config_schema_version: 2,
      plan_intent: 'Local config2 Inspector fixture; two drafts, not two facts.',
      items: [1, 2].map((position) => ({
        position,
        topic_key: 'nature_science',
        format_key: null,
        interaction_goal: null,
        item_config: { fact_count: { mode: 'fixed', value: 12 } },
        scheduled_at: null,
      })),
    });
    await valid('get_content_plan', { ...common(), plan_public_id: plan.plan.plan_public_id });
    const leased = (
      await valid('claim_content_plan_items', {
        ...write(),
        plan_public_id: plan.plan.plan_public_id,
        lease_minutes: 30,
        limit: 1,
      })
    ).claimed_items[0];
    const lease = {
      plan_item_public_id: leased.item.plan_item_public_id,
      claim_token: leased.claim_token,
    };
    await valid('renew_content_plan_claim', { ...write(), ...lease });
    await valid('report_content_plan_item_failure', {
      ...write(),
      ...lease,
      failure_code: 'FACT_SOURCE_INSUFFICIENT',
      failure_detail: 'Synthetic source was insufficient.',
      retry_recommended: true,
    });
    await valid('retry_content_plan_item', itemArgs(leased.item.plan_item_public_id));
    // Replacement retains the legacy fixture path as a compatibility control.
    const replacementItem = createPlan(f, 2).data.items[1]!.plan_item_public_id;
    completeFixtureItem(replacementItem);
    const replacementPost = insertPost(replacementItem);
    await valid('replace_discarded_plan_item', {
      ...itemArgs(replacementItem),
      discarded_post_public_id: replacementPost,
      explicit_replacement: true,
    });
    await valid('cancel_content_plan', {
      ...write(),
      plan_public_id: plan.plan.plan_public_id,
      reason: 'Close local fixture.',
      explicit_cancellation: true,
    });

    const activePlan = await call('create_content_plan', {
      ...write(),
      page_public_id: page.page_public_id,
      niche_key: 'trivia',
      config_schema_version: 2,
      plan_intent: 'Save one synthetic draft with twelve facts.',
      items: [
        {
          position: 1,
          topic_key: 'nature_science',
          format_key: null,
          interaction_goal: 'follow',
          item_config: {},
          scheduled_at: null,
        },
      ],
    });
    const activeClaim = (
      await call('claim_content_plan_items', {
        ...write(),
        plan_public_id: activePlan.plan.plan_public_id,
        lease_minutes: 30,
        limit: 1,
      })
    ).claimed_items[0];
    const context = await valid('get_page_generation_context', {
      ...common(),
      page_public_id: page.page_public_id,
      niche_key: 'trivia',
      plan_item_public_id: activeClaim.item.plan_item_public_id,
      intent: { format_key: 'inspector_curiosity' },
    });
    const editorialContext = {
      editorial_profile_ref: config.editorial_profile_ref,
      format_ref: published.reference,
      topic_ref: ep.definition(f, 'topic', 'nature_science').reference,
      architecture: 'themed',
      profile_key: null,
      effective_rules_hash: context.editorial_context.effective_rules_hash,
    };
    const facts = Array.from({ length: 12 }, (_, i) => ({
      position: i + 1,
      candidate_key: `v2_${i}`,
      claim_text: randomUUID().replaceAll('-', ''),
      source_url: 'https://example.org/fixture/inspector',
      dedup: {
        complete: true,
        decision: 'distinct',
        fact_public_id: null as string | null,
        reviews: [] as Array<{ fact_public_id: string; decision: string }>,
      },
    }));
    const readArgs = {
      request_schema_version: 2,
      workspace_public_id: f.workspace,
      page_public_id: page.page_public_id,
      candidates: facts
        .slice(0, 9)
        .map(({ candidate_key, claim_text }) => ({ candidate_key, claim_text })),
    };
    const similar = await valid('trivia_find_similar_facts_v2', readArgs);
    const tailArgs = {
      ...readArgs,
      candidates: facts
        .slice(9)
        .map(({ candidate_key, claim_text }) => ({ candidate_key, claim_text })),
    };
    const tail = await call('trivia_find_similar_facts_v2', tailArgs);
    check(tail.catalog_version === similar.catalog_version, 'EDITORIAL_BATCH_CATALOG_CONFLICT');
    similar.candidates.push(...tail.candidates);
    similar.candidates.forEach(
      (candidate: { complete: boolean; matches: Array<{ fact_public_id: string }> }, i: number) => {
        check(candidate.complete, 'V2_INSPECTOR_DEDUP_INCOMPLETE');
        facts[i]!.dedup.reviews = candidate.matches.map((match) => ({
          fact_public_id: match.fact_public_id,
          decision: 'distinct',
        }));
      },
    );
    const content: ep.Content = {
      schema_version: 2,
      hook: 'Synthetic local fixture',
      body: { facts: facts.map(({ position, claim_text }) => ({ position, text: claim_text })) },
      cta: 'Like the video.\nTag a friend, save it, and follow for more. ❤️',
      cta_placement: { kind: 'after_fact', position: 11 },
      canva_copy: '',
      caption: 'Synthetic local fixture.',
      hashtags: ['#Fixture'],
      render_style: 'plain_lines',
      text_metrics: {},
    };
    ep.assemble(content);
    const saveArgs = {
      request_schema_version: 2,
      workspace_public_id: f.workspace,
      operation_key: randomUUID(),
      page_public_id: page.page_public_id,
      niche_key: 'trivia',
      config_public_id: context.config_public_id,
      expected_config_updated_at: context.context_version.config_updated_at,
      expected_catalog_version: similar.catalog_version,
      content_schema_version: 2,
      format_key: 'inspector_curiosity',
      topic_key: 'nature_science',
      interaction_goal: null,
      scheduled_at: null,
      editorial_context: editorialContext,
      plan_item: {
        plan_item_public_id: activeClaim.item.plan_item_public_id,
        claim_token: activeClaim.claim_token,
      },
      facts,
      content_payload: content,
      editorial_checks: {
        meaning_preserved: 'pass',
        caption_no_new_claim: 'pass',
        no_known_substantive_issue: 'pass',
      },
    };
    const saved = (await valid('save_post_v2', saveArgs)).post;
    const postId = saved.post_public_id;
    const replay = await call('save_post_v2', saveArgs);
    check(
      replay.post.post_public_id === postId && replay.post.revision === saved.revision,
      'KEY_REPLAY',
    );
    const post = (
      await valid('get_post', {
        ...common(),
        post_public_id: postId,
        include_sources: true,
        include_checks: true,
      })
    ).post;
    check(
      post.content_schema_version === 2 &&
        post.fact_bindings.length === 12 &&
        post.interaction_goal === null &&
        post.generation_snapshot.schema_version === 3 &&
        post.content_payload.cta === content.cta,
      'V2_INSPECTOR_READBACK',
    );
    const listedPosts = await valid('list_posts', {
      ...common(),
      page_public_id: page.page_public_id,
      statuses: ['draft'],
      limit: 10,
    });
    check(
      listedPosts.items.some((item: { post_public_id: string }) => item.post_public_id === postId),
      'V2_INSPECTOR_LIST',
    );
    const progress = await call('get_content_plan', {
      ...common(),
      plan_public_id: activePlan.plan.plan_public_id,
    });
    check(progress.plan.progress.completed === 1, 'EDITORIAL_PLAN_COMPLETION');
    const again = await call('trivia_find_similar_facts_v2', readArgs);
    const againTail = await call('trivia_find_similar_facts_v2', tailArgs);
    check(againTail.catalog_version === again.catalog_version, 'EDITORIAL_REVISE_BATCH_CONFLICT');
    again.candidates.push(...againTail.candidates);
    again.candidates.forEach(
      (
        candidate: {
          complete: boolean;
          matches: Array<{ fact_public_id: string; claim_text: string }>;
        },
        i: number,
      ) => {
        check(candidate.complete, 'V2_INSPECTOR_REVISE_DEDUP');
        const selected = candidate.matches.find(
          (match) => match.claim_text === facts[i]!.claim_text,
        );
        check(selected, 'V2_INSPECTOR_FACT_IDENTITY');
        facts[i]!.dedup.fact_public_id = selected.fact_public_id;
        facts[i]!.dedup.decision = 'same';
        facts[i]!.dedup.reviews = candidate.matches.map((match) => ({
          fact_public_id: match.fact_public_id,
          decision: match.fact_public_id === selected.fact_public_id ? 'same' : 'distinct',
        }));
      },
    );
    const {
      page_public_id: _page,
      niche_key: _niche,
      scheduled_at: _schedule,
      plan_item: _plan,
      ...revision
    } = saveArgs;
    void [_page, _niche, _schedule, _plan];
    const revised = (
      await valid('revise_post_v2', {
        ...revision,
        operation_key: randomUUID(),
        post_public_id: postId,
        expected_revision: saved.revision,
        expected_content_hash: saved.content_hash,
        expected_catalog_version: again.catalog_version,
        revision_reason: 'Synthetic review.',
      })
    ).post;
    await call(
      'reschedule_post',
      {
        ...write(),
        post_public_id: postId,
        expected_revision: saved.revision,
        scheduled_at: null,
        reason: 'Stale fixture.',
      },
      'REVISION_CONFLICT',
    );
    const scheduled = await valid('reschedule_post', {
      ...write(),
      post_public_id: postId,
      expected_revision: revised.revision,
      scheduled_at: null,
      reason: 'Local fixture.',
    });
    const approval = await valid('approve_post', {
      ...write(),
      post_public_id: postId,
      expected_revision: scheduled.revision,
      expected_content_hash: revised.content_hash,
      explicit_approval: true,
      accepted_warning_ids: [],
    });
    const revocation = await valid('revoke_post_approval', {
      ...write(),
      post_public_id: postId,
      expected_revision: approval.revision,
      expected_content_hash: revised.content_hash,
      reason: 'Withdraw synthetic approval.',
      explicit_revocation: true,
    });
    const discarded = await valid('discard_post', {
      ...write(),
      post_public_id: postId,
      expected_revision: revocation.revision,
      reason: 'Discard local fixture.',
      explicit_discard: true,
    });
    check(discarded.released_fact_public_ids.length === 12, 'EDITORIAL_RELEASE_IDS');
    const factId = post.fact_bindings[0].fact_public_id;
    const maintenance = () => ({
      request_schema_version: 2,
      workspace_public_id: f.workspace,
      operation_key: randomUUID(),
    });
    const verified = await valid('trivia_reverify_fact', {
      ...maintenance(),
      fact_public_id: factId,
      expected_fact_updated_at: time(factId),
      confirmed_claim_text: facts[0]!.claim_text,
      source_url: facts[0]!.source_url,
    });
    await valid('trivia_correct_fact', {
      ...maintenance(),
      fact_public_id: factId,
      expected_fact_updated_at: verified.fact_updated_at,
      action: 'invalidate',
      correction_reason: 'Synthetic v2 correction.',
      explicit_correction: true,
      successor: null,
      expected_catalog_version: null,
    });
    // Owner-approved temporary local publication and metric fixture. No Facebook
    // request is made; postCleanup(f) removes every fixture row in finally.
    const publicationFacts = facts.map((fact, i) => ({
      ...fact,
      candidate_key: `publication_${i}`,
      claim_text: randomUUID().replaceAll('-', ''),
      dedup: {
        complete: true,
        decision: 'distinct',
        fact_public_id: null,
        reviews: [] as Array<{ fact_public_id: string; decision: string }>,
      },
    }));
    const publicationRead = await call('trivia_find_similar_facts_v2', {
      ...readArgs,
      candidates: publicationFacts
        .slice(0, 9)
        .map(({ candidate_key, claim_text }) => ({ candidate_key, claim_text })),
    });
    const publicationTail = await call('trivia_find_similar_facts_v2', {
      ...readArgs,
      candidates: publicationFacts
        .slice(9)
        .map(({ candidate_key, claim_text }) => ({ candidate_key, claim_text })),
    });
    check(
      publicationTail.catalog_version === publicationRead.catalog_version,
      'EDITORIAL_PUBLICATION_BATCH_CONFLICT',
    );
    publicationRead.candidates.push(...publicationTail.candidates);
    publicationRead.candidates.forEach(
      (candidate: { complete: boolean; matches: Array<{ fact_public_id: string }> }, i: number) => {
        check(candidate.complete, 'V2_INSPECTOR_PUBLICATION_DEDUP');
        publicationFacts[i]!.dedup.reviews = candidate.matches.map((match) => ({
          fact_public_id: match.fact_public_id,
          decision: 'distinct',
        }));
      },
    );
    const publicationContent = {
      ...content,
      body: {
        facts: publicationFacts.map(({ position, claim_text }) => ({ position, text: claim_text })),
      },
      canva_copy: '',
    };
    ep.assemble(publicationContent);
    const publicationSaved = (
      await call('save_post_v2', {
        ...saveArgs,
        plan_item: null,
        operation_key: randomUUID(),
        expected_catalog_version: publicationRead.catalog_version,
        facts: publicationFacts,
        content_payload: publicationContent,
      })
    ).post;
    const publication = publicationSaved.post_public_id;
    const publicationApproved = await call('approve_post', {
      ...write(),
      post_public_id: publication,
      expected_revision: publicationSaved.revision,
      expected_content_hash: publicationSaved.content_hash,
      explicit_approval: true,
      accepted_warning_ids: [],
    });
    const posted = await valid('mark_post_posted', {
      ...write(),
      post_public_id: publication,
      expected_revision: publicationApproved.revision,
      published_at: new Date().toISOString(),
      expected_content_hash: publicationSaved.content_hash,
      published_url: 'https://example.test/local-fixture-only',
      platform_post_id: null,
      explicit_publication_confirmation: true,
    });
    check(posted.published_fact_public_ids.length === 12, 'EDITORIAL_PUBLISHED_IDS');
    await valid('archive_post', {
      ...write(),
      post_public_id: publication,
      expected_revision: posted.revision,
      reason: 'Archive temporary local fixture.',
      explicit_archive: true,
    });
    await valid('record_post_performance', {
      ...write(),
      post_public_id: publication,
      captured_at: new Date(Date.parse(posted.published_at) + 60_000).toISOString(),
      metrics: { views: 0, reactions: 2, likes: 1 },
      source: { source_type: 'facebook_ui', metric_definition_version: 1 },
    });
    await valid('get_post_performance', { ...common(), post_public_id: publication, limit: 10 });
    await valid('get_performance_insights', {
      ...common(),
      page_public_id: page.page_public_id,
      niche_key: 'trivia',
      dimensions: ['format', 'interaction_goal', 'profile'],
      metric: 'views',
      minimum_sample_size: 1,
    });
    const beforeNegative = stateDigest(f);
    for (const name of names) {
      const invalid =
        name === 'get_account_profile' || name === 'get_workspace_context'
          ? { request_schema_version: 2 }
          : {};
      await inspector('tools/call', name, invalid, 5);
    }
    for (const name of retired) await inspector('tools/call', name, {}, 5);
    check(stateDigest(f) === beforeNegative, 'V2_INSPECTOR_NEGATIVE_MUTATION');
    const foreign = await rpcHttp(
      'tools/call',
      { name: 'list_posts', arguments: common() },
      foreignBearer,
    );
    check(
      foreign.status === 403 && foreign.body.error?.code === 'OWNER_ACCESS_REQUIRED',
      'V2_INSPECTOR_OWNER_DENIAL',
    );
    check(stateDigest(f) === beforeNegative, 'V2_INSPECTOR_OWNER_MUTATION');
    check(
      !keys?.leaked(logs) &&
        !logs.includes(bearer) &&
        !logs.includes(foreignBearer) &&
        !/SQLSTATE|internal_id|private key/i.test(logs),
      'HTTP_LOG_PRIVACY',
    );
    check(
      !logs.includes(activeClaim.claim_token) && !logs.includes(leased.claim_token),
      'HTTP_CLAIM_LOG_PRIVACY',
    );
    check(
      validNames.size === names.length && names.every((name: string) => validNames.has(name)),
      'V2_INSPECTOR_VALID_COVERAGE_INCOMPLETE',
    );
    console.info(
      `V2 Inspector gate: ${names.length}/${names.length} valid and ${names.length}/${names.length} invalid tool calls; five retired v1 rejected; owner denial PASS`,
    );
  }
  timings.sort((a, b) => a - b);
} catch (error) {
  // Print safe assertion labels only, never raw child stdout, SQL or payloads.
  console.error(
    error instanceof Error && /^[A-Z][A-Z_0-9/ -]*$/.test(error.message)
      ? error.message
      : 'BATCH_A_GATE_FAILED',
  );
  process.exitCode = 1;
} finally {
  host?.kill();
  try {
    keys?.cleanup();
  } finally {
    try {
      if (fixtureCreated) postCleanup(f);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

if (process.exitCode !== 1) {
  console.info(
    `HTTP log privacy PASS, median ${Math.round(timings[Math.floor(timings.length / 2)])}ms`,
  );
}
