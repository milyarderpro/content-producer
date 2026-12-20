import { McpServer } from '@modelcontextprotocol/server';
import type { RequestContext } from './auth.ts';
import { registerTools } from './registry.ts';
export const MCP_SERVICE_NAME = 'content-producer-mcp';
export const MCP_SERVICE_VERSION = '0.1.0';
export function createMcpServer(context?: RequestContext): McpServer {
  const server = new McpServer(
    { name: MCP_SERVICE_NAME, version: MCP_SERVICE_VERSION },
    {
      capabilities: { tools: {} },
      instructions:
        'Use get_workspace_context to resolve the active workspace. Writes require explicit authorization and the applicable operation key, revision and configuration versions. Reconcile an uncertain write before retrying.',
    },
  );
  registerTools(server, context);
  return server;
}
