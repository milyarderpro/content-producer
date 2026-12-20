import type { McpServer } from '@modelcontextprotocol/server';
import type { RequestContext } from './auth.ts';
import { TRIVIA_V2_TOOL_NAMES, registerTriviaV2Tools } from './trivia_v2.ts';
import { EDITORIAL_CATALOG_TOOL_NAMES, registerEditorialCatalogTools } from './editorial_catalog.ts';
import { diagnosticInput } from './diagnostics.ts';
import { POST_BASE_TOOL_NAMES, registerPostBaseTools } from './post_base.ts';
import { POST_EDIT_TOOL_NAMES, registerPostEditTools } from './post_edit.ts';
import { POST_APPROVAL_TOOL_NAMES, registerPostApprovalTools } from './post_approval.ts';
import { POST_METRICS_TOOL_NAMES, registerPostMetricsTools } from './post_metrics.ts';
import { POST_PUBLICATION_TOOL_NAMES, registerPostPublicationTools } from './post_publication.ts';
import { FOUNDATION_TOOL_NAMES, registerFoundationTools } from './foundation.ts';
import { PAGE_PLAN_TOOL_NAMES, registerPagePlanTools } from './page_plan.ts';
import { PLAN_CLAIM_TOOL_NAMES, registerPlanClaimTools } from './plan_claim.ts';

import { PLAN_RECOVERY_TOOL_NAMES, registerPlanRecoveryTools } from './plan_recovery.ts';
import {
  TRIVIA_CORRECTION_TOOL_NAMES,
  registerTriviaCorrectionTools,
} from './trivia_correction.ts';

export const MCP_TOOL_COUNT =
  FOUNDATION_TOOL_NAMES.length +
  PAGE_PLAN_TOOL_NAMES.length +
  PLAN_CLAIM_TOOL_NAMES.length +
  PLAN_RECOVERY_TOOL_NAMES.length +
  TRIVIA_CORRECTION_TOOL_NAMES.length +
  POST_BASE_TOOL_NAMES.length +
  POST_EDIT_TOOL_NAMES.length +
  POST_APPROVAL_TOOL_NAMES.length +
  POST_PUBLICATION_TOOL_NAMES.length +
  POST_METRICS_TOOL_NAMES.length + TRIVIA_V2_TOOL_NAMES.length + EDITORIAL_CATALOG_TOOL_NAMES.length;
export function registerTools(server: McpServer, context?: RequestContext): void {
  const original = server.registerTool.bind(server);
  server.registerTool = ((...args: Parameters<McpServer['registerTool']>) => {
    const [name, config, callback] = args;
    // Preserve OAuth descriptors on the old connection only.
    const descriptor = { ...config };
    if (context?.keySession && descriptor._meta) {
      const meta = { ...descriptor._meta };
      delete meta.securitySchemes;
      delete meta['openai/profile'];
      if (Object.keys(meta).length) descriptor._meta = meta;
      else delete descriptor._meta;
    }
    return original(name, {
      ...descriptor, inputSchema: diagnosticInput(config.inputSchema, name) as typeof config.inputSchema,
    }, callback);
  }) as typeof server.registerTool;
  registerFoundationTools(server, context);
  registerPagePlanTools(server, context);
  registerPlanClaimTools(server, context);
  registerPlanRecoveryTools(server, context);
  registerTriviaCorrectionTools(server, context);
  registerPostBaseTools(server, context);
  registerPostEditTools(server, context);
  registerPostApprovalTools(server, context);
  registerPostPublicationTools(server, context);
  registerPostMetricsTools(server, context);
  registerTriviaV2Tools(server, context);
  registerEditorialCatalogTools(server, context);
  server.registerTool = original;
}
