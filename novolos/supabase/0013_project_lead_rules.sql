-- 0013 · Who can be a project lead
--
-- Before: any employee could be picked as project lead, even a plain user. The database let them
-- edit that project, but the app gives plain users no Projects screen, so they never could.
-- Now: the project lead must be an ACTIVE employee with the team_lead or admin role.
--
--   * Checked when a project is created and whenever its lead changes (from any screen or the API).
--   * Projects that already have a lead who doesn't qualify are NOT changed. They are listed
--     below as notices so HR can pick a new lead; other edits to those projects keep working.
--   * The existing rule stays: only an admin can change the project lead.
-- Safe on the live database: replaces one trigger function, no data is changed.

create or replace function guard_project() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- only an admin changes the project lead (unchanged from 0009)
  if tg_op = 'UPDATE' and auth.uid() is not null and not has_role('admin')
     and new.project_lead_id is distinct from old.project_lead_id then
    raise exception 'Only an admin can change the project lead.';
  end if;

  -- a new or changed lead must be an active team lead or admin
  if new.project_lead_id is not null
     and (tg_op = 'INSERT' or new.project_lead_id is distinct from old.project_lead_id) then
    if not exists (select 1 from employee where id = new.project_lead_id and active) then
      raise exception 'The project lead must be an active employee.';
    end if;
    if not exists (select 1 from app_role
                   where employee_id = new.project_lead_id and role in ('team_lead', 'admin')) then
      raise exception 'The project lead must be a team lead or an admin. Give them the Team lead role in Builder → Users first.';
    end if;
  end if;
  return new;
end $$;

-- 0009 only checked updates; now new projects are checked too
drop trigger project_guard on project;
create trigger project_guard before insert or update on project
  for each row execute function guard_project();

-- list projects whose current lead doesn't qualify (nothing is changed)
do $$
declare r record; n int := 0;
begin
  for r in
    select p.name, e.full_name, e.active
    from project p join employee e on e.id = p.project_lead_id
    where not e.active
       or not exists (select 1 from app_role a where a.employee_id = e.id and a.role in ('team_lead', 'admin'))
    order by p.name
  loop
    n := n + 1;
    raise notice 'Project "%" has lead % (%). Pick a team lead or admin in Builder → Project builder.',
      r.name, r.full_name, case when r.active then 'not a team lead or admin' else 'inactive' end;
  end loop;
  if n = 0 then raise notice 'All project leads are active team leads or admins.'; end if;
end $$;
