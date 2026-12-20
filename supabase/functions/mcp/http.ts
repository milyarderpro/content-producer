import { keySession, readTools, writeTools } from './rpc.ts';
import { MCP_SERVICE_NAME, MCP_SERVICE_VERSION } from './server.ts';
import { createAuthenticatedTransport } from './transport.ts';
import { authenticatedKeyContext, AuthRejection, type KeyConfig } from './auth.ts';

const publicHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id',
  'Access-Control-Expose-Headers': 'WWW-Authenticate, MCP-Session-Id',
  'Cache-Control': 'no-store',
};
function jsonResponse(body: object, status: number, extra: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...publicHeaders, ...extra } });
}

export function oversizedRequestResponse(): Response {
  return jsonResponse({ error: 'request_too_large' }, 413);
}
function ownerDenied(): Response {
  return jsonResponse(
    {
      response_schema_version: 1,
      error: {
        code: 'OWNER_ACCESS_REQUIRED',
        message: 'Only the connected workspace owner may access this resource.',
        retryable: false,
        recovery: 'Stop this denied request; do not try another owner.',
      },
    },
    403,
  );
}
export function health(request: Request) {
  if (request.method !== 'GET') return jsonResponse({ error: 'method_not_allowed' }, 405);
  return jsonResponse({
    status: 'ok',
    service: MCP_SERVICE_NAME,
    version: MCP_SERVICE_VERSION,
    timestamp: new Date().toISOString(),
  }, 200);
}
export function preflight() {
  return new Response(null, { status: 204, headers: publicHeaders });
}
// A bounded limiter per Edge isolate. Never trust client forwarding headers.
export function keyEndpoint(open: typeof keySession = keySession) {
  const buckets = new Map<string, { until: number; failures: number }>();
  return async (request: Request, config: KeyConfig, source: string): Promise<Response> => {
    const now = Date.now();
    if (buckets.size >= 1024) {
      for (const [name, b] of buckets) if (b.until <= now) buckets.delete(name);
      if (!buckets.has(source) && buckets.size >= 1024) source = 'overflow';
    }
    const bucket = buckets.get(source);
    if (bucket && bucket.until > now && bucket.failures >= 10) {
      return jsonResponse({ error: 'rate_limited' }, 429, {
        'Retry-After': String(Math.ceil((bucket.until - now) / 1000)),
      });
    }
    const reject = (status: number) => {
      if (status === 401) {
        if (bucket && bucket.until > now) bucket.failures++;
        else buckets.set(source, { until: now + 60000, failures: 1 });
        return jsonResponse({ error: 'authentication_required' }, 401, {
          'WWW-Authenticate': 'Bearer',
        });
      }
      if (status === 403) return ownerDenied();
      return jsonResponse({ error: 'authentication_unavailable' }, 503);
    };
    const match = /^Bearer (cp_[A-Za-z0-9_-]{32})$/i.exec(
      request.headers.get('Authorization') ?? '',
    );
    if (!match || !match[1].startsWith('cp_')) return reject(401);
    try {
      const session = await open(match[1], config.ownerUserId);
      const context = await authenticatedKeyContext(
        session,
        config.ownerUserId,
        crypto.randomUUID(),
      );
      if (request.method === 'POST') {
        let message;
        try {
          message = await request.clone().json();
        } catch {
          return jsonResponse({ error: 'invalid_request' }, 400);
        }
        if (Array.isArray(message)) return jsonResponse({ error: 'invalid_request' }, 400);
        if (message?.method === 'tools/call') {
          const name = message.params?.name;
          if (!readTools.has(name) && !(context.keyProfile === 'owner' && writeTools.has(name))) {
            return reject(403);
          }
          const workspace = message.params?.arguments?.workspace_public_id;
          if (typeof workspace === 'string' && workspace !== context.workspacePublicId) {
            return reject(403);
          }
        }
      }
      const headers = new Headers(request.headers);
      headers.delete('Authorization');
      const response = await createAuthenticatedTransport(context).fetch(
        new Request(request, { headers }),
      );
      if (context.keyRejection) return reject(context.keyRejection.status);
      console.info(
        JSON.stringify({
          event: 'mcp_request',
          request_id: context.requestId,
          stage: 'api_key',
          status: response.status,
        }),
      );
      return response;
    } catch (e) {
      return reject(e instanceof AuthRejection ? e.status : 503);
    }
  };
}
