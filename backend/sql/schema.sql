create extension if not exists pgcrypto;

create table if not exists public.users (
  id bigserial primary key,
  name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null default 'USER',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workflows (
  id bigserial primary key,
  name text not null,
  request_type text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workflow_stages (
  id bigserial primary key,
  workflow_id bigint not null references public.workflows(id) on delete cascade,
  stage_name text not null,
  approver_role text,
  stage_order integer not null default 1,
  assigned_user_ids bigint[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workflow_id, stage_order)
);

create sequence if not exists public.request_number_seq start 1;

create or replace function public.next_request_id()
returns text
language sql
as $$
  select 'REQ-' || lpad(nextval('public.request_number_seq')::text, 4, '0')
$$;

create table if not exists public.requests (
  id text primary key default public.next_request_id(),
  title text not null,
  description text not null default '',
  request_type_code text not null,
  urgency text not null default 'MEDIUM',
  status text not null default 'PENDING',
  current_stage_order integer not null default 1,
  assigned_to text,
  created_by text not null,
  created_by_id bigint references public.users(id) on delete set null,
  priority_score integer not null default 55,
  sla_deadline timestamptz,
  escalated boolean not null default false,
  approval_comment text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.request_comments (
  id bigserial primary key,
  request_id text not null references public.requests(id) on delete cascade,
  author text not null,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_requests_created_by_id on public.requests(created_by_id);
create index if not exists idx_requests_status on public.requests(status);
create index if not exists idx_requests_assigned_to on public.requests using gin (to_tsvector('simple', coalesce(assigned_to, '')));

insert into public.workflows (name, request_type)
values
  ('IT Access Approval', 'IT'),
  ('Leave Approval', 'LEAVE'),
  ('Expense Approval', 'EXPENSE'),
  ('Purchase Approval', 'PURCHASE'),
  ('Access Approval', 'ACCESS')
on conflict (request_type) do nothing;

insert into public.workflow_stages (workflow_id, stage_name, approver_role, stage_order)
select id, 'Manager Approval', 'MANAGER', 1 from public.workflows
on conflict (workflow_id, stage_order) do nothing;

insert into public.workflow_stages (workflow_id, stage_name, approver_role, stage_order)
select id, 'Admin Approval', 'ADMIN', 2 from public.workflows
on conflict (workflow_id, stage_order) do nothing;
