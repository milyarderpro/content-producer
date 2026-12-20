import { fixtureSession } from './fixtures/fixture_session.ts';
import { safeInputFields } from './diagnostics.ts';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { createMcpServer } from './server.ts';
import { createEdgeHandler } from './edge.ts';
import { AuthRejection } from './auth.ts';
import type { KeySession } from './rpc.ts';
const resource = 'https://unit.example/functions/v1/mcp';
const owner = crypto.randomUUID(), workspace = crypto.randomUUID();
const config = {
  resource,
  ownerUserId: owner,
};
const token = 'cp_' + crypto.randomUUID().replaceAll('-', '');
const make = (open: () => Promise<KeySession>) =>
  createEdgeHandler(config, open);
function req(
  auth = 'Bearer ' + token,
  method = 'tools/list',
  name = 'list_posts',
  origin?: string,
) {
  const headers = new Headers({
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    Authorization: auth,
  });
  if (origin) headers.set('Origin', origin);
  return new Request(resource, {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { name, arguments: {} } }),
  });
}
const session: KeySession = {
  verify: () => Promise.resolve({ owner, workspace, key_id: crypto.randomUUID(), profile: 'read' as const }),
  call: () => Promise.reject(new Error('unexpected dispatch')),
};
async function status(response: Response, expected: number) {
  if (response.status !== expected) {
    throw Error('HTTP ' + response.status + ' expected ' + expected);
  }
  if ((await response.text()).includes(token)) throw Error('raw key reflected');
}
Deno.test('key requests reject bad headers and untrusted origin before dispatch', async () => {
  const handle = make(() => Promise.resolve(session));
  await status(await handle(req('Bearer cp_short')), 401);
  await status(await handle(req('Bearer ' + token + ', Bearer ' + token)), 401);
  await status(await handle(req(undefined, undefined, undefined, 'https://other.example')), 403);
  await status(await handle(new Request(resource + '?api_key=' + token)), 401);
  await status(
    await handle(
      new Request(resource, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        body: 'x'.repeat(262145),
      }),
    ),
    413,
  );
  await status(await handle(req(undefined, 'tools/call', 'create_page')), 403);
  await status(await handle(req()), 200);
});
Deno.test('rejected keys never fall back to OAuth or pilot and failures are bounded', async () => {
  const handle = make(() => Promise.reject(new AuthRejection(401)));
  for (let i = 0; i < 10; i++) await status(await handle(req()), 401);
  const r = await handle(req());
  if (!r.headers.get('Retry-After')) throw Error('retry missing');
  await status(r, 429);
  await status(
    await make(() => Promise.reject(Error('internal')))(req()),
    503,
  );
});
Deno.test('key catalog retains SDK contracts and profile without host login metadata', async () => {
  const r = await make(() => Promise.resolve(session))(req());
  const body = await r.text();
  if (/openai\/profile|securitySchemes|oauth2/.test(body)) throw Error('host metadata');
  const tools =
    JSON.parse(body.split('\n').find((s) => s.startsWith('data: '))?.slice(6) ?? body).result.tools;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(tools.map(contract))));
  const fingerprint = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
  // Verified transition release ff0c6fa, 33 SDK names, schemas and annotations.
  if (fingerprint !== '7fd1316c98d2817fd2b3e6cbdf93756949de7a1df59af799f3c145c6e51f9ce2') throw Error('release contract drift');
  if (tools.length !== 33) throw Error('catalog size');
  for (
    const n of [
      'get_account_profile',
      'get_trivia_editorial_catalog',
      'update_trivia_editorial_catalog',
    ]
  ) {
    if (!tools.some((t: { name: string }) => t.name === n)) throw Error(n);
  }
  const ref = createMcpHandler(() =>
    createMcpServer({
      requestId: 'fixture',
      actorUserId: owner,
      workspacePublicId: workspace,
      keyId: crypto.randomUUID(),
      keySession: fixtureSession, keyProfile: 'owner' as const,
    })
  );
  const raw = await (await ref.fetch(req())).text();
  const baseline =
    JSON.parse(raw.split('\n').find((s) => s.startsWith('data: '))?.slice(6) ?? raw).result.tools;
  if (JSON.stringify(tools.map(contract)) !== JSON.stringify(baseline.map(contract))) {
    throw Error('contract drift');
  }
});
function contract(t: Record<string, unknown>) {
  return [t.name, t.inputSchema, t.outputSchema, t.annotations];
}
Deno.test('synthetic secrets never escape diagnostics or failed key responses', async () => {
  const secret = 'cp_' + 'x'.repeat(32);
  const privateUrl = 'postgresql://fixture:private@invalid.test/db';
  const fields = safeInputFields([{ path: [secret, privateUrl] }]);
  const logs: string[] = [];
  const info = console.info;
  try {
    console.info = (...args) => logs.push(JSON.stringify(args));
    const handle = make(() => Promise.resolve({
      ...session,
      call: () => Promise.reject(Error(secret + privateUrl)),
    }));
    const r = await handle(req(undefined, 'tools/call', 'get_account_profile'));
    const output = JSON.stringify([fields, logs, await r.text()]);
    if (
      output.includes(secret) || output.includes(privateUrl) ||
      !output.includes('RPC_NETWORK_ERROR')
    ) throw Error('unsafe diagnostic');
  } finally {
    console.info = info;
  }
});
