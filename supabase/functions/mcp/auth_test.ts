import { createEdgeHandler } from './edge.ts';
import { authenticatedKeyContext, AuthRejection } from './auth.ts';
import type { KeyIdentity, KeySession } from './rpc.ts';
const resource = 'https://unit.example/functions/v1/mcp';
const ownerUserId = crypto.randomUUID();
const config = { resource, ownerUserId };
const k = 'Bearer cp_' + crypto.randomUUID().replaceAll('-', '');
const identity: KeyIdentity = {
  owner: ownerUserId,
  workspace: crypto.randomUUID(),
  key_id: crypto.randomUUID(),
  profile: 'read',
};
const session: KeySession = {
  verify: () => Promise.resolve(identity),
  call: () => Promise.reject(new Error('forbidden dispatch')),
};
function post(method: string, key?: string, extra: Record<string, string> = {}) {
  return new Request(resource, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...(key ? { Authorization: key } : {}),
      ...extra,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method,
      params: { name: 'get_account_profile', arguments: {} },
    }),
  });
}
function check(ok: unknown) {
  if (!ok) throw Error('access contract violated');
}
async function denied(r: Response) {
  check(
    r.status === 401 && r.headers.get('www-authenticate') === 'Bearer' &&
      !r.headers.has('Location'),
  );
  check(!/oauth|tools|login|cp_|owner/i.test(await r.text()));
}
const handle = () => createEdgeHandler(config, () => Promise.resolve(session));
Deno.test('all protocol requests require a key', async () => {
  for (
    const method of [
      'initialize',
      'notifications/initialized',
      'tools/list',
      'tools/call',
      'ping',
      'resources/list',
      'prompts/list',
    ]
  ) await denied(await handle()(post(method)));
});
Deno.test('GET and DELETE reject missing credentials', async () => {
  for (const method of ['GET', 'DELETE']) {
    await denied(await handle()(new Request(resource, { method })));
  }
});
Deno.test('cookie and forwarded key cannot authorize', async () => {
  await denied(
    await handle()(
      post('tools/list', undefined, { cookie: k, 'X-API-Key': k, 'X-Forwarded-Authorization': k }),
    ),
  );
});
Deno.test('credentials in URL are rejected even alongside valid key', async () => {
  for (const q of ['api_key=x', 'authorization=x', 'key=x', 'access_token=x', 'q=cp_secret']) {
    await denied(
      await handle()(new Request(resource + '?' + q, { headers: { Authorization: k } })),
    );
  }
});
Deno.test('owner and workspace identity fail closed', async () => {
  for (
    const bad of [{ owner: crypto.randomUUID() }, { workspace: 'invalid' }, { key_id: 'invalid' }]
  ) {
    const open = () =>
      Promise.resolve({ ...session, verify: () => Promise.resolve({ ...identity, ...bad }) });
    check((await createEdgeHandler(config, open)(post('tools/list', k))).status === 403);
  }
});
Deno.test('authenticated context contains only verified owner and key ID', async () => {
  const c = await authenticatedKeyContext(session, ownerUserId, crypto.randomUUID());
  check(
    c.keyId === identity.key_id && c.actorUserId === ownerUserId &&
      c.workspacePublicId === identity.workspace && !('accessToken' in c),
  );
});
Deno.test('key revoked between protocol requests invalidates same session', async () => {
  let active = true;
  const h = createEdgeHandler(
    config,
    () =>
      Promise.resolve({
        ...session,
        verify: () => active ? session.verify() : Promise.reject(new AuthRejection(401)),
      }),
  );
  const request = () => post('tools/list', k, { 'Mcp-Session-Id': 'existing-session' });
  check((await h(request())).status === 200);
  active = false;
  await denied(await h(request()));
});
Deno.test('key revoked between verification and dispatch is rejected', async () => {
  const h = createEdgeHandler(
    config,
    () => Promise.resolve({ ...session, call: () => Promise.reject(new AuthRejection(401)) }),
  );
  await denied(await h(post('tools/call', k)));
});
Deno.test('rate limit ignores spoofed forwarding headers and isolates sources', async () => {
  const h = handle();
  for (let i = 0; i < 10; i++) {
    await denied(
      await h(post('tools/list', 'Bearer bad', { 'X-Forwarded-For': String(i) }), 'one'),
    );
  }
  check((await h(post('tools/list', k), 'one')).status === 429);
  check((await h(post('tools/list', k), 'two')).status === 200);
});
Deno.test('owner mismatch during dispatch gives 403', async () => {
  const h = createEdgeHandler(
    config,
    () => Promise.resolve({ ...session, call: () => Promise.reject(new AuthRejection(403)) }),
  );
  check((await h(post('tools/call', k))).status === 403);
});
