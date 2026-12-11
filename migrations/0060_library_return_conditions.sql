-- Optional return inspection details for library accountability.
alter table library_loans add column if not exists return_condition text;
alter table library_loans add column if not exists return_note text not null default '';
alter table library_loans add column if not exists returned_by text references users(id) on delete set null;

alter table library_loans drop constraint if exists library_loans_return_condition_check;
alter table library_loans add constraint library_loans_return_condition_check check (
  return_condition is null or return_condition in ('good', 'worn', 'cover_damaged', 'pages_damaged', 'writing', 'missing_parts', 'not_inspected')
);
create index if not exists library_loans_status_due_idx on library_loans(status, due_date);
