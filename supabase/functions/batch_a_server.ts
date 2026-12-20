// Local-only host. The runner supplies a verified fixture port and restricted login.
import { createEdgeHandler } from './mcp/edge.ts';
const port = Number(Deno.args[0]);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('INVALID_FIXTURE_PORT');
const handler = createEdgeHandler();
Deno.serve({ hostname: '127.0.0.1', port }, (request) => handler(request, '127.0.0.1'));
