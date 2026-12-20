import type { KeySession } from './rpc.ts';
export interface KeyConfig {
  resource: string;
  ownerUserId: string;
}
export interface RequestContext {
  requestId: string;
  keySession: Pick<KeySession, 'call'>;
  keyProfile: 'read' | 'owner';
  keyRejection?: AuthRejection;
  actorUserId: string;
  keyId: string;
  workspacePublicId: string;
}
export class AuthRejection extends Error {
  constructor(readonly status: 401 | 403 | 503) {
    super('Access denied');
  }
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function canonicalUrl(raw: string): string {
  const value = new URL(raw);
  if (
    (value.protocol !== 'https:' &&
      !(value.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(value.hostname))) ||
    value.username ||
    value.password ||
    value.search ||
    value.hash ||
    value.pathname.endsWith('/')
  ) {
    throw new Error('Invalid MCP resource URL');
  }
  return value.href;
}

export function runtimeKeyConfig(): KeyConfig {
  const ownerUserId = Deno.env.get('MCP_OWNER_USER_ID') ?? '';
  if (!uuid.test(ownerUserId)) throw new AuthRejection(503);
  return { resource: canonicalUrl(Deno.env.get('MCP_RESOURCE_URL') ?? ''), ownerUserId };
}

export async function authenticatedKeyContext(
  session: KeySession,
  owner: string,
  requestId: string,
): Promise<RequestContext> {
  const identity = await session.verify();
  if (
    identity.owner !== owner || !uuid.test(owner) || !uuid.test(identity.workspace) ||
    !uuid.test(identity.key_id)
  ) throw new AuthRejection(403);
  return {
    requestId,
    actorUserId: owner,
    workspacePublicId: identity.workspace,
    keyId: identity.key_id,
    keySession: session,
    keyProfile: identity.profile,
  };
}
