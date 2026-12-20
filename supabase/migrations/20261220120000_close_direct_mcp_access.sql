-- CR-064 final. Keep shared Auth and other schemas intact. No role may
-- bypass the key dispatcher via the 33 legacy Data API entry points.
revoke execute on function
  api.approve_post(integer, uuid, uuid, uuid, integer, text, boolean, text[], text),
  api.archive_post(integer, uuid, uuid, uuid, integer, text, boolean),
  api.cancel_content_plan(integer, uuid, uuid, uuid, text, boolean),
  api.claim_content_plan_items(integer, uuid, uuid, uuid, integer, integer),
  api.create_content_plan(integer, uuid, uuid, uuid, text, integer, jsonb, text, text),
  api.create_page(integer, uuid, uuid, text, text, text, text[], text, integer, jsonb, boolean),
  api.discard_post(integer, uuid, uuid, uuid, integer, text, boolean),
  api.get_account_profile(integer),
  api.get_content_plan(integer, uuid, uuid, text[], integer, text),
  api.get_page_generation_context(integer, uuid, uuid, text, integer, text, text, text, timestamp with time zone, uuid),
  api.get_performance_insights(integer, uuid, uuid, text, timestamp with time zone, timestamp with time zone, text[], text, integer, integer),
  api.get_post(integer, uuid, uuid, boolean, boolean, boolean),
  api.get_post_performance(integer, uuid, uuid, timestamp with time zone, timestamp with time zone, integer, text),
  api.get_trivia_editorial_catalog(integer, uuid, jsonb, boolean, integer, text),
  api.get_workspace_context(integer, uuid),
  api.list_content_plans(integer, uuid, uuid, text, text, text[], timestamp with time zone, timestamp with time zone, integer, text),
  api.list_pages(integer, uuid, text, boolean, text, integer, text),
  api.list_posts(integer, uuid, uuid, text, text[], text, text, timestamp with time zone, timestamp with time zone, timestamp with time zone, timestamp with time zone, text, integer, text),
  api.mark_post_posted(integer, uuid, uuid, uuid, integer, text, timestamp with time zone, text, text, boolean),
  api.record_post_performance(integer, uuid, uuid, uuid, timestamp with time zone, jsonb, jsonb),
  api.renew_content_plan_claim(integer, uuid, uuid, uuid, uuid),
  api.replace_discarded_plan_item(integer, uuid, uuid, uuid, uuid, text, boolean),
  api.report_content_plan_item_failure(integer, uuid, uuid, uuid, uuid, text, text, boolean),
  api.reschedule_post(integer, uuid, uuid, uuid, integer, timestamp with time zone, text),
  api.retry_content_plan_item(integer, uuid, uuid, uuid, text),
  api.revise_post_v2(integer, uuid, uuid, uuid, integer, text, uuid, text, text, integer, text, text, text, jsonb, jsonb, jsonb, text, jsonb),
  api.revoke_post_approval(integer, uuid, uuid, uuid, integer, text, text, boolean),
  api.save_post_v2(integer, uuid, uuid, uuid, text, uuid, text, text, integer, text, text, text, timestamp with time zone, jsonb, jsonb, jsonb, jsonb, jsonb),
  api.trivia_correct_fact(integer, uuid, uuid, uuid, text, text, text, jsonb, boolean, text),
  api.trivia_find_similar_facts_v2(integer, uuid, uuid, jsonb),
  api.trivia_reverify_fact(integer, uuid, uuid, uuid, text, text, text),
  api.update_page(integer, uuid, uuid, uuid, timestamp with time zone, jsonb, jsonb),
  api.update_trivia_editorial_catalog(integer, uuid, uuid, text, jsonb)
from public, anon, authenticated, service_role, cp_mcp_edge;

do $check$
begin
  if (select count(*) from pg_proc where pronamespace='api'::regnamespace) <> 33
    or exists (
      select 1 from pg_proc p
      where p.pronamespace='api'::regnamespace and (
        not has_function_privilege('cp_mcp_guard',p.oid,'EXECUTE')
        or exists (select 1 from (values ('anon'),('authenticated'),('service_role'),('cp_mcp_edge'))
                   as caller(name) where has_function_privilege(caller.name,p.oid,'EXECUTE'))
      )
    ) then raise exception 'MCP_RPC_ACL_DRIFT';
  end if;
end $check$;
