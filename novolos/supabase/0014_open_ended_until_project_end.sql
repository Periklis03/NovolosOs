-- 0014 · A team member with no end date stays on the project until the PROJECT ends
--
-- Bug: someone added to a project without an end date counted as "on the project forever".
-- After the project was delivered they still showed as Busy, their timing stayed "current",
-- Who fits took 20 points off, and their one-pager said "– present".
--
-- Fix: a missing end date on a team member now means "until the project's end date".
--   effective end = coalesce(allocation.end_date, project.end_date)
--   (if the project has no end date either, it is still open-ended, as before)
--
--   * availability()        busy / tentative / free-from use the effective end
--   * allocation_overview   timing uses it, and a new column `until` holds it for display
--   * project_team()        teammates' dates and timing use it
-- The stored end_date is NOT changed: leaving it empty keeps meaning "same as the project",
-- so if the project's dates change later, these team members follow automatically.
-- Safe on the live database: replaces one view and two functions, no data is changed.

-- 1. availability: same as 0010, with the effective end
create or replace function availability(_on date default null)
returns table (employee_id uuid, busy boolean, tentative boolean, free_from date)
language sql stable as $$
  with d as (select coalesce(_on, novolos_today()) as day),
  alloc as (
    select a.employee_id, p.stage, a.start_date, coalesce(a.end_date, p.end_date) as end_date
    from allocation a join project p on p.id = a.project_id
  ),
  conf as (select employee_id, start_date, end_date from alloc where stage = 'confirmed'),
  pipe as (select employee_id, start_date, end_date from alloc where stage = 'pipeline'),
  people as (
    select e.id,
      exists (select 1 from conf c, d where c.employee_id = e.id
              and c.start_date <= d.day and (c.end_date is null or c.end_date >= d.day)) as busy,
      exists (select 1 from pipe c, d where c.employee_id = e.id
              and c.start_date <= d.day and (c.end_date is null or c.end_date >= d.day)) as tentative
    from employee e
    where e.active
  )
  select p.id, p.busy, p.tentative,
    case when not p.busy then null else (
      select min(x.end_date + 1)
      from conf x, d
      where x.employee_id = p.id and x.end_date >= d.day
        and not exists (select 1 from conf y
                        where y.employee_id = p.id and y.start_date <= x.end_date + 1
                          and (y.end_date is null or y.end_date >= x.end_date + 1))
    ) end
  from people p
$$;
revoke execute on function availability(date) from public, anon;
grant execute on function availability(date) to authenticated;

-- 2. allocation_overview: timing from the effective end, plus `until` for display
drop view allocation_overview;
create view allocation_overview with (security_invoker = true) as
select a.*, p.name as project_name, p.client, p.stage, p.status as project_status,
  coalesce(a.end_date, p.end_date) as until,
  case
    when a.start_date > novolos_today() then 'future'
    when coalesce(a.end_date, p.end_date) < novolos_today() then 'past'
    else 'current'
  end as timing
from allocation a
join project_overview p on p.id = a.project_id;

-- 3. project_team: teammates' end date and timing from the effective end
create or replace function project_team(_project uuid)
returns table (employee_id uuid, full_name text, job_title text, project_role text,
               start_date date, end_date date, timing text)
language sql stable security definer set search_path = public as $$
  select e.id, e.full_name, e.role_title, a.role_title, a.start_date,
    coalesce(a.end_date, p.end_date),
    case when a.start_date > novolos_today() then 'future'
         when coalesce(a.end_date, p.end_date) < novolos_today() then 'past' else 'current' end
  from allocation a
  join employee e on e.id = a.employee_id
  join project p on p.id = a.project_id
  where a.project_id = _project and e.active and can_see_project(_project)
  order by e.full_name
$$;
revoke execute on function project_team(uuid) from public, anon;
grant execute on function project_team(uuid) to authenticated;
