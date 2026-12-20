import postgres from 'npm:postgres@3.4.7';
import { AuthRejection } from './auth.ts';

export const readTools = new Set([
  'get_account_profile',
  'get_workspace_context',
  'list_pages',
  'get_page_generation_context',
  'list_content_plans',
  'get_content_plan',
  'list_posts',
  'get_post',
  'get_post_performance',
  'get_performance_insights',
  'trivia_find_similar_facts_v2',
  'get_trivia_editorial_catalog',
]);
export const writeTools = new Set([
  'approve_post',
  'archive_post',
  'cancel_content_plan',
  'claim_content_plan_items',
  'create_content_plan',
  'create_page',
  'discard_post',
  'mark_post_posted',
  'record_post_performance',
  'renew_content_plan_claim',
  'replace_discarded_plan_item',
  'report_content_plan_item_failure',
  'reschedule_post',
  'retry_content_plan_item',
  'revise_post_v2',
  'revoke_post_approval',
  'save_post_v2',
  'trivia_correct_fact',
  'trivia_reverify_fact',
  'update_page',
  'update_trivia_editorial_catalog',
]);
export interface KeyIdentity {
  owner: string;
  workspace: string;
  key_id: string;
  profile: 'read' | 'owner';
}
export interface KeySession {
  verify(): Promise<KeyIdentity>;
  call(tool: string, params: Record<string, unknown>): Promise<Response>;
}
export function encodeArgs(tool: string, params: Record<string, unknown>): string {
  if (!readTools.has(tool) && !writeTools.has(tool)) throw new AuthRejection(403);
  if (Object.keys(params).some((k) => !/^p_[a-z0-9_]+$/.test(k))) throw new AuthRejection(403);
  return JSON.stringify(params);
}
let pool: ReturnType<typeof postgres> | undefined;
function connection() {
  if (pool) return pool;
  const url = Deno.env.get('MCP_KEY_DB_URL');
  if (!url) throw new AuthRejection(503);
  const uri = new URL(url);
  if (
    !['postgres:', 'postgresql:'].includes(uri.protocol) || uri.search || uri.hash ||
    !uri.username ||
    ['postgres', 'service_role', 'supabase_admin'].includes(uri.username.split('.')[0])
  ) throw new AuthRejection(503);
  pool = postgres(url, {
    ssl: uri.hostname === '127.0.0.1' || uri.hostname === '[::1]' ? false : 'verify-full',
    prepare: false,
    max: 3,
    connect_timeout: 5,
    idle_timeout: 10,
    onnotice: () => {},
  });
  return pool;
}
export async function keySession(token: string, owner: string): Promise<KeySession> {
  if (!/^cp_[\w-]{32}$/.test(token)) throw new AuthRejection(401);
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)),
  );
  const execute = async (tool?: string, args?: string) => {
    try {
      const sql = connection();
      return await sql.begin(async (tx) => {
        await tx`set local role cp_mcp_edge`;
        await tx`set local statement_timeout='10s'`;
        const rows = tool === undefined
          ? await tx`select internal.mcp_verify_v1(${digest}::bytea,${owner}::uuid) as result`
          : await tx`select internal.mcp_dispatch_v1(${digest}::bytea,${owner}::uuid,${tool}::text,${tx.json(JSON.parse(args!))}::jsonb) as result`;
        return rows[0]?.result;
      });
    } catch (e) {
      if (e instanceof postgres.PostgresError && e.code === 'P0001') {
        if (e.message === 'AUTH_REQUIRED') throw new AuthRejection(401);
        if (['OWNER_ACCESS_REQUIRED', 'FORBIDDEN'].includes(e.message)) {
          throw new AuthRejection(403);
        }
        if (tool && /^[A-Z_0-9]{1,80}$/.test(e.message)) {
          const detail = e.detail ?? '';
          return Response.json({
            message: e.message,
            details:
              /^(RETRY_AFTER_SECONDS:[0-9]{1,4}|facts\[[0-9]{1,2}\](\.[a-z_.]+)?)$/.test(detail)
                ? detail
                : null,
          }, { status: 400 });
        }
      }
      throw new AuthRejection(503);
    }
  };
  return {
    async verify() {
      const result = await execute();
      if (
        !result || result.owner !== owner || !['read', 'owner'].includes(result.profile) ||
        ![result.key_id, result.workspace].every((x) =>
          typeof x === 'string' && /^[0-9a-f-]{36}$/.test(x)
        )
      ) throw new AuthRejection(503);
      return result as KeyIdentity;
    },
    async call(tool, params) {
      const result = await execute(tool, encodeArgs(tool, params));
      return result instanceof Response ? result : Response.json(result);
    },
  };
}
