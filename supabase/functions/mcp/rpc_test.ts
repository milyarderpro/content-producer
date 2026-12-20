import { fixtureSession } from './fixtures/fixture_session.ts';
import { encodeArgs, readTools, writeTools } from './rpc.ts';
import { createAuthenticatedTransport } from './transport.ts';
import { AuthRejection } from './auth.ts';

Deno.test('key adapter has exactly the registered tool permissions', async () => {
  const t = createAuthenticatedTransport({
    requestId: 'fixture',
    actorUserId: crypto.randomUUID(),
    keyId: crypto.randomUUID(),
    workspacePublicId: crypto.randomUUID(),
    keySession: fixtureSession, keyProfile: 'owner' as const,
  });
  const r = await t.fetch(
    new Request('http://localhost/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    }),
  );
  const s = await r.text();
  const tools =
    JSON.parse(s.split('\n').find((l) => l.startsWith('data: '))?.slice(6) ?? s).result.tools;
  if (tools.length !== 33 || readTools.size !== 12 || writeTools.size !== 21) {
    throw Error('count drift');
  }
  for (const t of tools) {
    if (
      readTools.has(t.name) !== t.annotations.readOnlyHint ||
      writeTools.has(t.name) === t.annotations.readOnlyHint
    ) throw Error('mapping drift: ' + t.name);
  }
});
Deno.test('key adapter preserves JSON data, NULL, arrays and config timestamp text', () => {
  const args = {
    p_config: { list: ['US', null] },
    p_scheduled_at: null,
    p_target_markets: ['US', 'GB'],
    p_expected_config_updated_at: '2026-12-19T00:00:00.123456Z',
  };
  if (encodeArgs('save_post_v2', args) !== JSON.stringify(args)) throw Error('encoding drift');
  for (const name of ['save_post', 'trivia_release_facts', 'unexpected']) {
    try {
      encodeArgs(name, {});
    } catch (e) {
      if (e instanceof AuthRejection && e.status === 403) continue;
    }
    throw Error('accepted unregistered operation');
  }
});
