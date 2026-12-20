-- CR-064. Only literal, reviewed v2 RPC signatures may execute.
grant usage on schema api to cp_mcp_guard;
grant execute on function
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
to cp_mcp_guard;

grant create on schema internal to cp_mcp_guard;
create function internal.mcp_dispatch_v1(p_digest bytea,p_expected_owner uuid,p_tool text,p_args jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  identity_context jsonb;
  result jsonb;
begin
  identity_context := internal.mcp_verify_v1(p_digest,p_expected_owner);
  if jsonb_typeof(p_args) is distinct from 'object' or p_tool is null then
    raise exception 'VALIDATION_FAILED';
  end if;
  if identity_context->>'profile' is distinct from 'owner' and p_tool not in (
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
    'get_trivia_editorial_catalog'
  ) then raise exception 'FORBIDDEN'; end if;
  if p_tool <> 'get_account_profile' and p_args->>'p_workspace_public_id'
      is distinct from identity_context->>'workspace' then
    raise exception 'OWNER_ACCESS_REQUIRED';
  end if;

  -- Preserve omitted SQL defaults and explicit NULL separately. Reject extra
  -- parameters, including identity overrides. No dynamic SQL or name lookup.
  case p_tool
    when 'approve_post' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_expected_content_hash','p_explicit_approval','p_accepted_warning_ids','p_warning_acceptance_reason'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_expected_content_hash','p_explicit_approval','p_accepted_warning_ids'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.approve_post(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_post_public_id, a.p_expected_revision, a.p_expected_content_hash, a.p_explicit_approval, a.p_accepted_warning_ids, a.p_warning_acceptance_reason
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_post_public_id uuid, p_expected_revision integer, p_expected_content_hash text, p_explicit_approval boolean, p_accepted_warning_ids text[], p_warning_acceptance_reason text
      );
    when 'archive_post' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_reason','p_explicit_archive'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_reason','p_explicit_archive'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.archive_post(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_post_public_id, a.p_expected_revision, a.p_reason, a.p_explicit_archive
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_post_public_id uuid, p_expected_revision integer, p_reason text, p_explicit_archive boolean
      );
    when 'cancel_content_plan' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_public_id','p_reason','p_explicit_cancellation'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_public_id','p_reason','p_explicit_cancellation'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.cancel_content_plan(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_plan_public_id, a.p_reason, a.p_explicit_cancellation
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_plan_public_id uuid, p_reason text, p_explicit_cancellation boolean
      );
    when 'claim_content_plan_items' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_public_id','p_limit','p_lease_minutes'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_public_id'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.claim_content_plan_items(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_plan_public_id, a.p_limit, a.p_lease_minutes
      ) into result from jsonb_to_record('{"p_limit":1,"p_lease_minutes":30}'::jsonb || p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_plan_public_id uuid, p_limit integer, p_lease_minutes integer
      );
    when 'create_content_plan' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_page_public_id','p_niche_key','p_config_schema_version','p_items','p_plan_intent','p_name'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_page_public_id','p_niche_key','p_config_schema_version','p_items','p_plan_intent'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.create_content_plan(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_page_public_id, a.p_niche_key, a.p_config_schema_version, a.p_items, a.p_plan_intent, a.p_name
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_page_public_id uuid, p_niche_key text, p_config_schema_version integer, p_items jsonb, p_plan_intent text, p_name text
      );
    when 'create_page' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_name','p_slug','p_timezone','p_target_markets','p_niche_key','p_config_schema_version','p_config','p_make_default'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_name','p_slug','p_timezone','p_target_markets','p_niche_key','p_config_schema_version','p_config'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.create_page(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_name, a.p_slug, a.p_timezone, a.p_target_markets, a.p_niche_key, a.p_config_schema_version, a.p_config, a.p_make_default
      ) into result from jsonb_to_record('{"p_make_default":true}'::jsonb || p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_name text, p_slug text, p_timezone text, p_target_markets text[], p_niche_key text, p_config_schema_version integer, p_config jsonb, p_make_default boolean
      );
    when 'discard_post' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_reason','p_explicit_discard'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_reason','p_explicit_discard'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.discard_post(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_post_public_id, a.p_expected_revision, a.p_reason, a.p_explicit_discard
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_post_public_id uuid, p_expected_revision integer, p_reason text, p_explicit_discard boolean
      );
    when 'get_account_profile' then
      if p_args - array['p_request_schema_version'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.get_account_profile(
        a.p_request_schema_version
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer
      );
    when 'get_content_plan' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_plan_public_id','p_item_statuses','p_limit','p_cursor'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_plan_public_id'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.get_content_plan(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_plan_public_id, a.p_item_statuses, a.p_limit, a.p_cursor
      ) into result from jsonb_to_record('{"p_limit":50}'::jsonb || p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_plan_public_id uuid, p_item_statuses text[], p_limit integer, p_cursor text
      );
    when 'get_page_generation_context' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_page_public_id','p_niche_key','p_recent_post_limit','p_intent_topic_key','p_intent_format_key','p_intent_interaction_goal','p_intent_scheduled_at','p_plan_item_public_id'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_page_public_id','p_niche_key'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.get_page_generation_context(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_page_public_id, a.p_niche_key, a.p_recent_post_limit, a.p_intent_topic_key, a.p_intent_format_key, a.p_intent_interaction_goal, a.p_intent_scheduled_at, a.p_plan_item_public_id
      ) into result from jsonb_to_record('{"p_recent_post_limit":12}'::jsonb || p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_page_public_id uuid, p_niche_key text, p_recent_post_limit integer, p_intent_topic_key text, p_intent_format_key text, p_intent_interaction_goal text, p_intent_scheduled_at timestamp with time zone, p_plan_item_public_id uuid
      );
    when 'get_performance_insights' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_page_public_id','p_niche_key','p_captured_from','p_captured_to','p_dimensions','p_metric','p_minimum_sample_size','p_limit'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_page_public_id','p_niche_key'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.get_performance_insights(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_page_public_id, a.p_niche_key, a.p_captured_from, a.p_captured_to, a.p_dimensions, a.p_metric, a.p_minimum_sample_size, a.p_limit
      ) into result from jsonb_to_record('{"p_minimum_sample_size":5,"p_limit":20}'::jsonb || p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_page_public_id uuid, p_niche_key text, p_captured_from timestamp with time zone, p_captured_to timestamp with time zone, p_dimensions text[], p_metric text, p_minimum_sample_size integer, p_limit integer
      );
    when 'get_post' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_post_public_id','p_include_sources','p_include_checks','p_include_latest_metrics'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_post_public_id'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.get_post(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_post_public_id, a.p_include_sources, a.p_include_checks, a.p_include_latest_metrics
      ) into result from jsonb_to_record('{"p_include_sources":true,"p_include_checks":true,"p_include_latest_metrics":false}'::jsonb || p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_post_public_id uuid, p_include_sources boolean, p_include_checks boolean, p_include_latest_metrics boolean
      );
    when 'get_post_performance' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_post_public_id','p_captured_from','p_captured_to','p_limit','p_cursor'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_post_public_id'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.get_post_performance(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_post_public_id, a.p_captured_from, a.p_captured_to, a.p_limit, a.p_cursor
      ) into result from jsonb_to_record('{"p_limit":20}'::jsonb || p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_post_public_id uuid, p_captured_from timestamp with time zone, p_captured_to timestamp with time zone, p_limit integer, p_cursor text
      );
    when 'get_trivia_editorial_catalog' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_filter','p_include_examples','p_limit','p_cursor'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.get_trivia_editorial_catalog(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_filter, a.p_include_examples, a.p_limit, a.p_cursor
      ) into result from jsonb_to_record('{"p_filter":{},"p_include_examples":false,"p_limit":20}'::jsonb || p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_filter jsonb, p_include_examples boolean, p_limit integer, p_cursor text
      );
    when 'get_workspace_context' then
      if p_args - array['p_request_schema_version','p_workspace_public_id'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.get_workspace_context(
        a.p_request_schema_version, a.p_workspace_public_id
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid
      );
    when 'list_content_plans' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_page_public_id','p_niche_key','p_query','p_statuses','p_created_from','p_created_to','p_limit','p_cursor'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.list_content_plans(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_page_public_id, a.p_niche_key, a.p_query, a.p_statuses, a.p_created_from, a.p_created_to, a.p_limit, a.p_cursor
      ) into result from jsonb_to_record('{"p_limit":20}'::jsonb || p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_page_public_id uuid, p_niche_key text, p_query text, p_statuses text[], p_created_from timestamp with time zone, p_created_to timestamp with time zone, p_limit integer, p_cursor text
      );
    when 'list_pages' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_query','p_active','p_niche_key','p_limit','p_cursor'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.list_pages(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_query, a.p_active, a.p_niche_key, a.p_limit, a.p_cursor
      ) into result from jsonb_to_record('{"p_limit":20}'::jsonb || p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_query text, p_active boolean, p_niche_key text, p_limit integer, p_cursor text
      );
    when 'list_posts' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_page_public_id','p_niche_key','p_statuses','p_format_key','p_topic_key','p_scheduled_from','p_scheduled_to','p_created_from','p_created_to','p_query','p_limit','p_cursor'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.list_posts(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_page_public_id, a.p_niche_key, a.p_statuses, a.p_format_key, a.p_topic_key, a.p_scheduled_from, a.p_scheduled_to, a.p_created_from, a.p_created_to, a.p_query, a.p_limit, a.p_cursor
      ) into result from jsonb_to_record('{"p_limit":20}'::jsonb || p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_page_public_id uuid, p_niche_key text, p_statuses text[], p_format_key text, p_topic_key text, p_scheduled_from timestamp with time zone, p_scheduled_to timestamp with time zone, p_created_from timestamp with time zone, p_created_to timestamp with time zone, p_query text, p_limit integer, p_cursor text
      );
    when 'mark_post_posted' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_expected_content_hash','p_published_at','p_platform_post_id','p_published_url','p_explicit_publication_confirmation'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_expected_content_hash','p_published_at','p_platform_post_id','p_published_url','p_explicit_publication_confirmation'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.mark_post_posted(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_post_public_id, a.p_expected_revision, a.p_expected_content_hash, a.p_published_at, a.p_platform_post_id, a.p_published_url, a.p_explicit_publication_confirmation
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_post_public_id uuid, p_expected_revision integer, p_expected_content_hash text, p_published_at timestamp with time zone, p_platform_post_id text, p_published_url text, p_explicit_publication_confirmation boolean
      );
    when 'record_post_performance' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_captured_at','p_metrics','p_source'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_captured_at','p_metrics','p_source'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.record_post_performance(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_post_public_id, a.p_captured_at, a.p_metrics, a.p_source
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_post_public_id uuid, p_captured_at timestamp with time zone, p_metrics jsonb, p_source jsonb
      );
    when 'renew_content_plan_claim' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_item_public_id','p_claim_token'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_item_public_id','p_claim_token'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.renew_content_plan_claim(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_plan_item_public_id, a.p_claim_token
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_plan_item_public_id uuid, p_claim_token uuid
      );
    when 'replace_discarded_plan_item' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_item_public_id','p_discarded_post_public_id','p_reason','p_explicit_replacement'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_item_public_id','p_discarded_post_public_id','p_reason','p_explicit_replacement'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.replace_discarded_plan_item(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_plan_item_public_id, a.p_discarded_post_public_id, a.p_reason, a.p_explicit_replacement
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_plan_item_public_id uuid, p_discarded_post_public_id uuid, p_reason text, p_explicit_replacement boolean
      );
    when 'report_content_plan_item_failure' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_item_public_id','p_claim_token','p_failure_code','p_failure_detail','p_retry_recommended'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_item_public_id','p_claim_token','p_failure_code','p_failure_detail','p_retry_recommended'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.report_content_plan_item_failure(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_plan_item_public_id, a.p_claim_token, a.p_failure_code, a.p_failure_detail, a.p_retry_recommended
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_plan_item_public_id uuid, p_claim_token uuid, p_failure_code text, p_failure_detail text, p_retry_recommended boolean
      );
    when 'reschedule_post' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_scheduled_at','p_reason'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_scheduled_at','p_reason'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.reschedule_post(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_post_public_id, a.p_expected_revision, a.p_scheduled_at, a.p_reason
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_post_public_id uuid, p_expected_revision integer, p_scheduled_at timestamp with time zone, p_reason text
      );
    when 'retry_content_plan_item' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_item_public_id','p_reason'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_plan_item_public_id','p_reason'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.retry_content_plan_item(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_plan_item_public_id, a.p_reason
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_plan_item_public_id uuid, p_reason text
      );
    when 'revise_post_v2' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_expected_content_hash','p_config_public_id','p_expected_config_updated_at','p_expected_catalog_version','p_content_schema_version','p_format_key','p_topic_key','p_interaction_goal','p_facts','p_content_payload','p_editorial_checks','p_revision_reason','p_editorial_context'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_expected_content_hash','p_config_public_id','p_expected_config_updated_at','p_expected_catalog_version','p_content_schema_version','p_format_key','p_topic_key'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.revise_post_v2(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_post_public_id, a.p_expected_revision, a.p_expected_content_hash, a.p_config_public_id, a.p_expected_config_updated_at, a.p_expected_catalog_version, a.p_content_schema_version, a.p_format_key, a.p_topic_key, a.p_interaction_goal, a.p_facts, a.p_content_payload, a.p_editorial_checks, a.p_revision_reason, a.p_editorial_context
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_post_public_id uuid, p_expected_revision integer, p_expected_content_hash text, p_config_public_id uuid, p_expected_config_updated_at text, p_expected_catalog_version text, p_content_schema_version integer, p_format_key text, p_topic_key text, p_interaction_goal text, p_facts jsonb, p_content_payload jsonb, p_editorial_checks jsonb, p_revision_reason text, p_editorial_context jsonb
      );
    when 'revoke_post_approval' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_expected_content_hash','p_reason','p_explicit_revocation'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_post_public_id','p_expected_revision','p_expected_content_hash','p_reason','p_explicit_revocation'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.revoke_post_approval(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_post_public_id, a.p_expected_revision, a.p_expected_content_hash, a.p_reason, a.p_explicit_revocation
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_post_public_id uuid, p_expected_revision integer, p_expected_content_hash text, p_reason text, p_explicit_revocation boolean
      );
    when 'save_post_v2' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_page_public_id','p_niche_key','p_config_public_id','p_expected_config_updated_at','p_expected_catalog_version','p_content_schema_version','p_format_key','p_topic_key','p_interaction_goal','p_scheduled_at','p_plan_item','p_facts','p_content_payload','p_editorial_checks','p_editorial_context'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_page_public_id','p_niche_key','p_config_public_id','p_expected_config_updated_at','p_expected_catalog_version','p_content_schema_version','p_format_key','p_topic_key'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.save_post_v2(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_page_public_id, a.p_niche_key, a.p_config_public_id, a.p_expected_config_updated_at, a.p_expected_catalog_version, a.p_content_schema_version, a.p_format_key, a.p_topic_key, a.p_interaction_goal, a.p_scheduled_at, a.p_plan_item, a.p_facts, a.p_content_payload, a.p_editorial_checks, a.p_editorial_context
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_page_public_id uuid, p_niche_key text, p_config_public_id uuid, p_expected_config_updated_at text, p_expected_catalog_version text, p_content_schema_version integer, p_format_key text, p_topic_key text, p_interaction_goal text, p_scheduled_at timestamp with time zone, p_plan_item jsonb, p_facts jsonb, p_content_payload jsonb, p_editorial_checks jsonb, p_editorial_context jsonb
      );
    when 'trivia_correct_fact' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_fact_public_id','p_expected_fact_updated_at','p_action','p_correction_reason','p_successor','p_explicit_correction','p_expected_catalog_version'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_fact_public_id','p_expected_fact_updated_at','p_action','p_correction_reason','p_successor','p_explicit_correction','p_expected_catalog_version'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.trivia_correct_fact(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_fact_public_id, a.p_expected_fact_updated_at, a.p_action, a.p_correction_reason, a.p_successor, a.p_explicit_correction, a.p_expected_catalog_version
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_fact_public_id uuid, p_expected_fact_updated_at text, p_action text, p_correction_reason text, p_successor jsonb, p_explicit_correction boolean, p_expected_catalog_version text
      );
    when 'trivia_find_similar_facts_v2' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_page_public_id','p_candidates'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_page_public_id','p_candidates'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.trivia_find_similar_facts_v2(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_page_public_id, a.p_candidates
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_page_public_id uuid, p_candidates jsonb
      );
    when 'trivia_reverify_fact' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_fact_public_id','p_expected_fact_updated_at','p_confirmed_claim_text','p_source_url'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_fact_public_id','p_expected_fact_updated_at','p_confirmed_claim_text','p_source_url'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.trivia_reverify_fact(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_fact_public_id, a.p_expected_fact_updated_at, a.p_confirmed_claim_text, a.p_source_url
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_fact_public_id uuid, p_expected_fact_updated_at text, p_confirmed_claim_text text, p_source_url text
      );
    when 'update_page' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_page_public_id','p_expected_page_updated_at','p_page_patch','p_niche_config_patch'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_page_public_id','p_expected_page_updated_at'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.update_page(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_page_public_id, a.p_expected_page_updated_at, a.p_page_patch, a.p_niche_config_patch
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_page_public_id uuid, p_expected_page_updated_at timestamp with time zone, p_page_patch jsonb, p_niche_config_patch jsonb
      );
    when 'update_trivia_editorial_catalog' then
      if p_args - array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_expected_editorial_catalog_version','p_change'] <> '{}'::jsonb
        or not (p_args ?& array['p_request_schema_version','p_workspace_public_id','p_operation_key','p_expected_editorial_catalog_version','p_change'])
        then raise exception 'VALIDATION_FAILED'; end if;
      select api.update_trivia_editorial_catalog(
        a.p_request_schema_version, a.p_workspace_public_id, a.p_operation_key, a.p_expected_editorial_catalog_version, a.p_change
      ) into result from jsonb_to_record(p_args) as a(
        p_request_schema_version integer, p_workspace_public_id uuid, p_operation_key uuid, p_expected_editorial_catalog_version text, p_change jsonb
      );
    else raise exception 'FORBIDDEN';
  end case;
  return result;
end;
$$;
alter function internal.mcp_dispatch_v1(bytea,uuid,text,jsonb) owner to cp_mcp_guard;
revoke create on schema internal from cp_mcp_guard;
revoke all on function internal.mcp_dispatch_v1(bytea,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function internal.mcp_dispatch_v1(bytea,uuid,text,jsonb) to cp_mcp_edge;
