create table public.workflow_requests (
  workspace_id uuid not null,
  id uuid not null,
  status text not null check (status in ('draft', 'submitted', 'approved', 'rejected', 'cancelled')),
  version integer not null check (version > 0),
  created_at timestamptz not null,
  item jsonb not null,
  primary key (workspace_id, id),
  check (item ->> 'id' is not distinct from id::text),
  check (item ->> 'status' is not distinct from status),
  check (item ->> 'version' is not distinct from version::text),
  check (item ->> 'createdBy' is not distinct from workspace_id::text || ':creator'),
  check (jsonb_typeof(item -> 'activity') is not distinct from 'array')
);

create index workflow_requests_workspace_order
  on public.workflow_requests (workspace_id, created_at desc, id desc);

alter table public.workflow_requests enable row level security;
revoke all on public.workflow_requests from public, anon, authenticated;
grant select, insert, update on public.workflow_requests to service_role;
