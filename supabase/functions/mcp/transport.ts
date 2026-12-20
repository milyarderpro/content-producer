import { createMcpHandler } from '@modelcontextprotocol/server';
import type { RequestContext } from './auth.ts';
import { createMcpServer } from './server.ts';

// No route exposes the empty protocol harness; business tools require a verified context.
export const mcpTransport = createMcpHandler(() => createMcpServer());
export function createAuthenticatedTransport(context: RequestContext) {
  return createMcpHandler(() => createMcpServer(context));
}
