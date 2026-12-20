import { createEdgeHandler } from './edge.ts';
import { encodeArgs, writeTools } from './rpc.ts';
const resource = 'https://unit.example/functions/v1/mcp';
const ownerUserId = crypto.randomUUID();
const workspace = crypto.randomUUID();
const key = 'Bearer cp_' + crypto.randomUUID().replaceAll('-', '');
let calls = 0;
const handler = createEdgeHandler({ resource, ownerUserId }, () =>
  Promise.resolve({
    verify: () =>
      Promise.resolve({
        owner: ownerUserId,
        workspace,
        key_id: crypto.randomUUID(),
        profile: 'read' as const,
      }),
    call: () => {
      calls++;
      return Promise.reject(Error('unexpected dispatch'));
    },
  }));
function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request(resource, {
    method: 'POST',
    headers: {
      Authorization: key,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
function tool(name: string, args: object = {}) {
  return request({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name, arguments: args },
  });
}
async function expectStatus(r: Request, status: number) {
  const result = await handler(r);
  if (result.status !== status || calls !== 0) throw Error('request not blocked: ' + result.status);
}
Deno.test('read key blocks all 21 writes even with approval', async () => {
  if (writeTools.size !== 21) throw Error('write count');
  for (const name of writeTools) await expectStatus(tool(name, { explicit_approval: true }), 403);
});
Deno.test('no pilot or admin tool aliases', async () => {
  for (
    const name of [
      'create_key',
      'rotate_key',
      'revoke_key',
      'list_keys',
      'execute_sql',
      'pilot_write',
    ]
  ) await expectStatus(tool(name), 403);
});
Deno.test('foreign workspace cannot dispatch', async () => {
  await expectStatus(
    tool('get_workspace_context', { workspace_public_id: crypto.randomUUID() }),
    403,
  );
});
Deno.test('batch cannot bypass permissions', async () => {
  await expectStatus(request([{ method: 'tools/call', params: { name: 'save_post_v2' } }]), 400);
});
Deno.test('malformed body does not reach the database', async () => {
  await expectStatus(
    new Request(resource, { method: 'POST', headers: { Authorization: key }, body: '{' }),
    400,
  );
});
Deno.test('old resource discovery routes are closed', async () => {
  for (const path of ['/oauth-protected-resource', '/.well-known/oauth-protected-resource']) {
    await expectStatus(new Request(resource + path), 404);
  }
});
Deno.test('legacy approval headers never authenticate', async () => {
  await expectStatus(
    request({ method: 'tools/list' }, { Authorization: '', 'X-Owner-Approval': 'true' }),
    401,
  );
});
Deno.test('unregistered RPC parameters and operations are rejected', () => {
  for (
    const run of [
      () => encodeArgs('save_post', {}),
      () => encodeArgs('create_page', { actor: 'spoof' }),
      () => encodeArgs('create_page', { 'p_x;': 1 }),
    ]
  ) {
    let denied = false;
    try {
      run();
    } catch {
      denied = true;
    }
    if (!denied) throw Error('mapping bypass');
  }
});
Deno.test('public preflight never lists tools', async () => {
  const r = await handler(new Request(resource, { method: 'OPTIONS' }));
  if (r.status !== 204 || await r.text()) throw Error('unexpected preflight');
});
