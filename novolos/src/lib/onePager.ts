import { supabase } from './supabase'

// Everything a one-pager is built from, for one person or for many at once (Builder → One-pagers).
// Only data already in the database: HR data, validated skills (level 1–5), confirmed projects that
// have started, and HR's edits on top (table one_pager, migration 0012).

export interface OPPerson {
  id: string
  full_name: string
  role_title: string | null
  seniority: string | null
  years_experience: number | null
  education: string | null
  active: boolean
}
export interface OPSkill { skill_id: string; name: string; level: number; category: string; catOrder: number }
export interface OPProject {
  project_id: string; project_name: string; role_title: string | null
  start_date: string; end_date: string | null; until: string | null; timing: string
}
export interface OPEdits {
  headline: string | null
  added_value: string | null
  hidden_skills: string[]
  hidden_projects: string[]
  updated_at?: string
}
export interface OPData {
  person: OPPerson
  skills: OPSkill[]          // validated level 1–5, strongest first
  unvalidated: number        // skills not validated yet (not shown)
  projects: OPProject[]      // confirmed, current or past, newest first
  stacks: Record<string, string[]> // project id → required skill ids
  edits: OPEdits | null      // null = never edited
}

export const NO_EDITS: OPEdits = { headline: null, added_value: null, hidden_skills: [], hidden_projects: [] }
export const HEADLINE_MAX = 120
export const ADDED_VALUE_MAX = 1200

interface SkillRow {
  employee_id: string; skill_id: string; validated_level: number | null
  skill: { name: string; category: { name: string; sort_order: number | null } | null }
}

// ids = the people to load; leave it out for every active person the caller can see
export async function loadOnePagers(ids?: string[]): Promise<{ data: OPData[]; error: string | null }> {
  let empQ = supabase.from('employee')
    .select('id, full_name, role_title, seniority, years_experience, education, active').order('full_name')
  let skQ = supabase.from('employee_skill')
    .select('employee_id, skill_id, validated_level, skill:skill_id(name, category:category_id(name, sort_order))')
  let alQ = supabase.from('allocation_overview')
    .select('employee_id, project_id, project_name, role_title, start_date, end_date, until, timing')
    .eq('stage', 'confirmed').neq('timing', 'future').order('start_date', { ascending: false })
  let opQ = supabase.from('one_pager').select('employee_id, headline, added_value, hidden_skills, hidden_projects, updated_at')
  if (ids) {
    empQ = empQ.in('id', ids); skQ = skQ.in('employee_id', ids)
    alQ = alQ.in('employee_id', ids); opQ = opQ.in('employee_id', ids)
  } else {
    empQ = empQ.eq('active', true)
  }
  const [p, s, a, o] = await Promise.all([empQ, skQ, alQ, opQ])
  const err = p.error ?? s.error ?? a.error ?? o.error
  if (err) return { data: [], error: err.message }

  const projIds = [...new Set((a.data ?? []).map((x) => x.project_id as string))]
  const r = projIds.length
    ? await supabase.from('project_requirement').select('project_id, skill_id').in('project_id', projIds)
    : { data: [] as { project_id: string; skill_id: string }[], error: null }
  if (r.error) return { data: [], error: r.error.message }
  const stacks: Record<string, string[]> = {}
  for (const x of r.data ?? []) (stacks[x.project_id] ??= []).push(x.skill_id)

  const data = ((p.data ?? []) as OPPerson[]).map((person) => {
    const rows = ((s.data ?? []) as unknown as SkillRow[]).filter((x) => x.employee_id === person.id)
    const edits = (o.data ?? []).find((x) => x.employee_id === person.id) as OPEdits | undefined
    return {
      person,
      // level 0 means "checked: doesn't have it", so it never goes on a one-pager
      skills: rows.filter((x) => (x.validated_level ?? 0) > 0)
        .map((x) => ({
          skill_id: x.skill_id, name: x.skill.name, level: x.validated_level ?? 0,
          category: x.skill.category?.name ?? 'Other', catOrder: x.skill.category?.sort_order ?? 999,
        }))
        .sort((x, y) => y.level - x.level || x.name.localeCompare(y.name)),
      unvalidated: rows.filter((x) => x.validated_level == null).length,
      projects: ((a.data ?? []) as (OPProject & { employee_id: string })[]).filter((x) => x.employee_id === person.id),
      stacks,
      edits: edits ?? null,
    }
  })
  return { data, error: null }
}
