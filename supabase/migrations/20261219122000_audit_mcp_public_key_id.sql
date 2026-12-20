-- CR-064. Attach attribution at first INSERT only. Existing rows and OAuth
-- requests remain NULL. The server sets LOCAL ROLE before verification.
alter table internal.operation_ledger add column mcp_key_id uuid;
alter table internal.operation_ledger alter column mcp_key_id set default
  case when current_setting('role',true) = 'cp_mcp_edge'
    then (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'client_id')::uuid
  end;
