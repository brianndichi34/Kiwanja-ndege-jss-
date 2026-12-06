-- Staff notifications and private/group message delivery.
alter table notifications add column if not exists delivery_mode text not null default 'portal';
alter table notifications add column if not exists message_kind text not null default 'group';

create table if not exists notification_deliveries (
  id text primary key,
  notification_id text not null references notifications(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (notification_id, user_id)
);

create index if not exists notification_deliveries_user_unread_idx
  on notification_deliveries (user_id, read_at, created_at desc);
create index if not exists notification_deliveries_notification_idx
  on notification_deliveries (notification_id);
