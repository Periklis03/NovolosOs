-- 0011 · No "cancelled" stage for projects
--
-- Decided with HR: a project is either in the pipeline (not won yet) or confirmed. A bid that
-- is lost is simply deleted.
--
--   * Any project still marked cancelled goes back to pipeline (nothing is deleted here):
--     the admin can delete it afterwards from the project page.
--   * project.stage now allows only 'pipeline' and 'confirmed'.
--   * A pipeline project can be deleted even if it has people on it: its team entries go with it.
--     A confirmed project with people on it still can't be deleted, so the history of who worked
--     where is kept (set it back to pipeline first if it was created by mistake).
--   * The two views are rebuilt without the cancelled status. Nothing else changes.

do $$
declare n int;
begin
  update project set stage = 'pipeline' where stage = 'cancelled';
  get diagnostics n = row_count;
  if n > 0 then
    raise notice '% cancelled project(s) moved back to pipeline. Delete them from the project page if they are not needed.', n;
  end if;
end $$;

alter table project drop constraint project_stage_check;
alter table project add constraint project_stage_check check (stage in ('pipeline', 'confirmed'));

-- team entries are deleted together with their project ...
alter table allocation drop constraint allocation_project_id_fkey;
alter table allocation add constraint allocation_project_id_fkey
  foreign key (project_id) references project(id) on delete cascade;

-- ... but only a pipeline project may take its team with it
create or replace function guard_project_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.stage = 'confirmed' and exists (select 1 from allocation where project_id = old.id) then
    raise exception 'This confirmed project has team history, so it can''t be deleted. Remove its team first, or set it back to Pipeline if it was created by mistake.';
  end if;
  return old;
end $$;
create trigger project_guard_delete before delete on project
  for each row execute function guard_project_delete();

-- views: same as 0010, without the cancelled status
drop view allocation_overview;
drop view project_overview;

create view project_overview with (security_invoker = true) as
select p.*,
  case
    when p.stage = 'pipeline' then 'pipeline'
    when novolos_today() < p.start_date then 'upcoming'
    when p.end_date < novolos_today() then 'delivered'
    when p.end_date - novolos_today() <= 30 then 'closing'
    else 'active'
  end as status
from project p;

create view allocation_overview with (security_invoker = true) as
select a.*, p.name as project_name, p.client, p.stage, p.status as project_status,
  case
    when a.start_date > novolos_today() then 'future'
    when a.end_date < novolos_today() then 'past'
    else 'current'
  end as timing
from allocation a
join project_overview p on p.id = a.project_id;
