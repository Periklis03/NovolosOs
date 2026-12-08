-- 0012 · One-pagers that HR can edit
--
-- The one-pager is still built from the profile (validated skills, HR data, confirmed projects).
-- On top of that HR (admin) can now, per person:
--   * write a headline under the name (instead of the job title)
--   * write section 2, "Added value to the project" (it was empty until now)
--   * hide skills or projects that shouldn't go on the one-pager
-- Nothing in the profile itself changes: hiding a skill here only hides it on the one-pager.
-- No row = the one-pager exactly as before. Deleting the row = "reset to profile".
--
-- Who sees the edits: everyone who can see the person (same rule as the employee table).
-- Who changes them: admin only. Every change is in the audit log.
-- Safe on the live database: only adds a table.

create table one_pager (
  id              uuid primary key default gen_random_uuid(),
  employee_id     uuid not null unique references employee(id) on delete cascade,
  headline        text check (char_length(headline) <= 120),
  added_value     text check (char_length(added_value) <= 1200),
  hidden_skills   uuid[] not null default '{}',   -- skill ids not shown on the one-pager
  hidden_projects uuid[] not null default '{}',   -- project ids not shown on the one-pager
  updated_at      timestamptz not null default now(),
  updated_by      uuid references employee(id) on delete set null
);

alter table one_pager enable row level security;

-- the subquery on employee runs with the caller's own rights, so you see the edits
-- of exactly the people you are allowed to see
create policy one_pager_read on one_pager for select
  using (exists (select 1 from employee e where e.id = one_pager.employee_id));
create policy one_pager_insert on one_pager for insert with check (has_role('admin'));
create policy one_pager_update on one_pager for update using (has_role('admin')) with check (has_role('admin'));
create policy one_pager_delete on one_pager for delete using (has_role('admin'));

grant select, insert, update, delete on one_pager to authenticated;

-- who changed it and when is filled in by the database, not the browser
create or replace function stamp_one_pager() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.employee_id <> old.employee_id then
    raise exception 'A one-pager can''t be moved to another person.';
  end if;
  new.updated_at := now();
  new.updated_by := current_employee_id();
  return new;
end $$;
create trigger one_pager_stamp before insert or update on one_pager
  for each row execute function stamp_one_pager();

create trigger audit_one_pager after insert or update or delete on one_pager
  for each row execute function audit_row();
