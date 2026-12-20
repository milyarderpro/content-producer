import { createEdgeHandler } from './edge.ts';

const handle = createEdgeHandler();
Deno.serve((request, info) => handle(request, info.remoteAddr.hostname));
