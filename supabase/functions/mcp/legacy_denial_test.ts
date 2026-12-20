import { createEdgeHandler } from './edge.ts';
const resource = 'https://unit.example/functions/v1/mcp';
const ownerUserId = crypto.randomUUID();
const handler = createEdgeHandler(
  { resource, ownerUserId },
  () => Promise.reject(Error('JWT reached verification')),
);
Deno.test('an unexpired signed owner JWT cannot access any MCP operation', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
    'verify',
  ]);
  const b64 = (s: string) => btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const data = b64(JSON.stringify({ alg: 'ES256', typ: 'JWT' })) + '.' +
    b64(
      JSON.stringify({
        sub: ownerUserId,
        role: 'authenticated',
        aud: resource,
        exp: Math.floor(Date.now() / 1000) + 3600,
        client_id: crypto.randomUUID(),
        scope: 'openid email',
      }),
    );
  const alg = { name: 'ECDSA', hash: 'SHA-256' };
  const bytes = new TextEncoder().encode(data);
  const signature = await crypto.subtle.sign(alg, pair.privateKey, bytes);
  if (!await crypto.subtle.verify(alg, pair.publicKey, signature, bytes)) {
    throw Error('fixture signing failed');
  }
  const jwt = data + '.' + b64(String.fromCharCode(...new Uint8Array(signature)));
  for (const method of ['initialize', 'tools/list', 'tools/call', 'notifications/initialized']) {
    const r = await handler(
      new Request(resource, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method }),
      }),
    );
    if (
      r.status !== 401 || r.headers.get('WWW-Authenticate') !== 'Bearer' ||
      (await r.text()).includes(jwt)
    ) throw Error('legacy JWT accepted');
  }
});
