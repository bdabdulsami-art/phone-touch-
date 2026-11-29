-- Consent version and a manual deletion request.
-- Nothing in this file deletes a user, a profile, a shop, or an order.

alter table profiles add column if not exists terms_accepted_at timestamptz;
alter table profiles add column if not exists terms_version text;

create table if not exists deletion_requests (
  id bigint generated always as identity primary key,
  user_id text references "user"(id) on delete set null,
  email text not null,
  created_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open', 'done')),
  done_at timestamptz,
  constraint deletion_requests_done_ck check (
    (status = 'open' and done_at is null) or (status = 'done' and done_at is not null)
  )
);

create unique index if not exists deletion_requests_one_open
  on deletion_requests (user_id)
  where status = 'open' and user_id is not null;

create index if not exists deletion_requests_user_id_idx
  on deletion_requests (user_id);

create index if not exists deletion_requests_open_created
  on deletion_requests (created_at desc)
  where status = 'open';
