-- Super Admin editable database plan limit for the storage dashboard.
-- Null limit_mb means: use DATABASE_STORAGE_LIMIT_MB env, else Neon Free default 1024 MB.
create table if not exists database_storage_settings (
  id smallint primary key check (id = 1),
  limit_mb integer check (limit_mb is null or (limit_mb >= 1 and limit_mb <= 1048576)),
  updated_by text,
  updated_at timestamptz not null default now()
);
insert into database_storage_settings (id, limit_mb) values (1, null)
on conflict (id) do nothing;
