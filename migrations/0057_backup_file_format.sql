-- Allow automatic backup delivery to use a compressed ZIP or the original JSON export.
alter table email_backup_settings
  add column if not exists backup_format text not null default 'zip';

update email_backup_settings
set backup_format = 'zip'
where backup_format is null or backup_format not in ('zip', 'json');

notify pgrst, 'reload schema';
