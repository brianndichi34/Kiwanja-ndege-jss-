-- Reusable library distribution groups based on classroom seating arrangements.
create table if not exists library_sitting_groups (
  id text primary key,
  grade_id text not null references grades(id) on delete cascade,
  stream_id text not null references streams(id) on delete cascade,
  name text not null,
  note text not null default '',
  created_by text references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create unique index if not exists library_sitting_groups_scope_name_unique
  on library_sitting_groups(grade_id, stream_id, lower(name));

create table if not exists library_sitting_group_members (
  group_id text not null references library_sitting_groups(id) on delete cascade,
  learner_id text not null references learners(id) on delete cascade,
  seat_order int not null default 0,
  responsible boolean not null default false,
  primary key (group_id, learner_id)
);

create index if not exists library_sitting_group_members_learner_idx
  on library_sitting_group_members(learner_id);
