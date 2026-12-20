import { type KeyConfig, runtimeKeyConfig } from './auth.ts';
import { health, keyEndpoint, oversizedRequestResponse, preflight } from './http.ts';

const MAX_REQUEST_BYTES = 256 * 1024;
async function readBoundedBody(request: Request): Promise<ArrayBuffer | null | 'too_large'> {
  if (!request.body) return null;
  const reader = request.clone().body!.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_REQUEST_BYTES) {
      await reader.cancel();
      return 'too_large';
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body.buffer;
}

export function createEdgeHandler(
  configured?: KeyConfig,
  openKey?: Parameters<typeof keyEndpoint>[0],
): (request: Request, source?: string) => Promise<Response> {
  const handleKey = keyEndpoint(openKey);
  return async (request, source = 'local') => {
    const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
    if (['/health', '/mcp/health', '/functions/v1/mcp/health'].includes(path)) {
      return health(request);
    }
    if (
      path !== '/mcp' && path !== '/functions/v1/mcp' &&
      path !== (configured && new URL(configured.resource).pathname)
    ) {
      return Response.json({ error: 'not_found' }, { status: 404 });
    }
    if (request.method === 'OPTIONS') return preflight();
    let body: ArrayBuffer | null = null;
    if (request.method === 'POST') {
      try {
        const read = await readBoundedBody(request);
        if (read === 'too_large') return oversizedRequestResponse();
        body = read;
      } catch {
        return Response.json({ error: 'invalid_request' }, { status: 400 });
      }
    }
    let config: KeyConfig;
    try {
      config = configured ?? runtimeKeyConfig();
    } catch {
      return Response.json({ error: 'authentication_unavailable' }, { status: 503 });
    }
    const origin = request.headers.get('Origin');
    if (origin !== null && origin !== new URL(config.resource).origin) {
      return Response.json({ error: 'forbidden' }, { status: 403 });
    }
    if (
      [...new URL(request.url).searchParams].some(([name, value]) =>
        /^(api[_-]?key|key|access_token|authorization)$/i.test(name) || value.startsWith('cp_')
      )
    ) {
      return Response.json({ error: 'authentication_required' }, {
        status: 401,
        headers: { 'WWW-Authenticate': 'Bearer' },
      });
    }
    return handleKey(new Request(request, { body }), config, source);
  };
}
