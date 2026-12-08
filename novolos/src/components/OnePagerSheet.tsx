import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { OPData, OPEdits } from '../lib/onePager'
import { NO_EDITS } from '../lib/onePager'
import { parseDate } from '../lib/projects'
import '../pages/OnePager.css'

// The A4 one-pager itself (design doc Module G, figure 1). Used by the one-pager page (one person,
// with HR's edit panel) and by Builder → One-pagers export (many people, one per printed page).

export const SHEET_W = 1123 // A4 landscape at 96 dpi
export const SHEET_H = 794
const LATER = 'Added later.'
const MAX_PROJECTS = 6 // most recent projects shown in section 3
const PER_CATEGORY = 8 // at most this many skills named per category (fewer if section 1 would overflow)

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).slice(0, 3).join('')
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const monthYear = (d: string) => parseDate(d).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
export const displayName = (full: string, anon: boolean) => (anon ? initials(full).split('').join('.') + '.' : full)

export interface SheetInfo { perCat: number; more: number }

export default function OnePagerSheet({ data, edits, anon, onInfo }: {
  data: OPData; edits?: OPEdits | null; anon: boolean; onInfo?: (i: SheetInfo) => void
}) {
  const { person } = data
  const ed = edits ?? data.edits ?? NO_EDITS

  // what HR chose to leave out
  const skills = useMemo(() => data.skills.filter((s) => !ed.hidden_skills.includes(s.skill_id)), [data.skills, ed.hidden_skills])
  const projects = useMemo(() => data.projects.filter((p) => !ed.hidden_projects.includes(p.project_id)), [data.projects, ed.hidden_projects])
  // how many skills per category fit; starts again from the top whenever the shown skills change
  const [fit, setFit] = useState({ for: skills, perCat: PER_CATEGORY })
  const perCat = fit.for === skills ? fit.perCat : PER_CATEGORY

  // Section 1: validated skills grouped by category, strongest first
  const byCategory = useMemo(() => {
    const groups = new Map<string, { order: number; names: string[] }>()
    for (const s of skills) {
      const g = groups.get(s.category) ?? { order: s.catOrder, names: [] }
      g.names.push(s.name) // skills arrive strongest first
      groups.set(s.category, g)
    }
    return [...groups.entries()]
      .sort((a, b) => a[1].order - b[1].order || a[0].localeCompare(b[0]))
      .map(([name, g]) => ({ name, skills: g.names.slice(0, perCat), more: Math.max(0, g.names.length - perCat) }))
  }, [skills, perCat])

  // Snapshot "Core stack": strongest validated skills (level 3+), at most 8
  const coreStack = useMemo(() => {
    const strong = skills.filter((s) => s.level >= 3)
    return (strong.length ? strong : skills).slice(0, 8).map((s) => s.name)
  }, [skills])

  // If section 1 doesn't fit its box, name one skill fewer per category and measure again
  const techRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = techRef.current
    if (el && perCat > 1 && el.scrollHeight > el.clientHeight + 1) { setFit({ for: skills, perCat: perCat - 1 }); return }
    onInfo?.({ perCat, more: byCategory.reduce((n, g) => n + g.more, 0) })
  }, [byCategory, perCat, skills, onInfo])

  // Section 4: for each shown project, the required skills this person holds at a validated level
  const level = new Map(skills.map((s) => [s.skill_id, s]))
  const proofs = [...new Map(projects.map((d) => [d.project_id, d.project_name])).entries()]
    .map(([pid, name]) => ({
      name,
      skills: (data.stacks[pid] ?? []).filter((id) => level.has(id))
        .map((id) => level.get(id)!).sort((x, y) => y.level - x.level).map((s) => s.name),
    }))
    .filter((x) => x.skills.length > 0)
    .slice(0, 3)
  const seniority = [person.seniority ? cap(person.seniority) : null,
    person.years_experience != null ? `(${person.years_experience} ${person.years_experience === 1 ? 'yr' : 'yrs'})` : null]
    .filter(Boolean).join(' ')
  const headline = ed.headline?.trim() || person.role_title || ''
  const value = ed.added_value?.trim()

  return (
    <div className="op-sheet">
      <header className="op-head">
        <div className="op-avatar">{initials(person.full_name)}</div>
        <div>
          <div className="op-name">{displayName(person.full_name, anon)}</div>
          <div className="op-role">{headline}</div>
        </div>
        <div className="op-logo">NOV<span>O</span>L<span>O</span>S</div>
      </header>

      <div className="op-body">
        <section className="op-box op-tech" ref={techRef}>
          <h2><i>1</i>Tech Suitability - Fit to the Role</h2>
          {byCategory.length === 0 && <p className="op-hint">No validated skills yet.</p>}
          {byCategory.map((g) => (
            <p key={g.name}><b>{g.name}:</b> {g.skills.join(', ')}{g.more > 0 && ` +${g.more} more`}</p>
          ))}
        </section>

        <section className="op-box op-value">
          <h2><i>2</i>Added Value to the Project</h2>
          {value ? <p className="op-text">{value}</p> : <p className="op-hint">{LATER}</p>}
        </section>

        <section className="op-box op-contrib">
          <h2><i>3</i>Contribution in Projects</h2>
          {projects.length === 0 && <p className="op-hint">No confirmed projects yet.</p>}
          {projects.slice(0, MAX_PROJECTS).map((d, i) => (
            <div key={i} className="op-proj">
              <h3><span>➤</span>{d.project_name}</h3>
              <p>{d.role_title ? `${d.role_title} · ` : ''}{monthYear(d.start_date)} – {d.timing === 'current' || !d.end_date ? 'present' : monthYear(d.end_date)}</p>
            </div>
          ))}
          {projects.length > MAX_PROJECTS && <p className="op-more">+{projects.length - MAX_PROJECTS} earlier {projects.length - MAX_PROJECTS === 1 ? 'project' : 'projects'}</p>}
        </section>

        <section className="op-box op-proof">
          <h2><i>4</i>Proof Points</h2>
          {proofs.length === 0 && <p className="op-hint">Projects whose required stack matches validated skills show here.</p>}
          {proofs.map((x) => (
            <p key={x.name}><b>{x.name}</b> - {x.skills.join(' · ')}</p>
          ))}
        </section>

        <section className="op-box op-snap">
          <h2>Profile Snapshot</h2>
          {seniority && <p><b>Seniority:</b> {seniority}</p>}
          {person.education && <p><b>Education:</b> {person.education}</p>}
          {coreStack.length > 0 && <p><b>Core stack:</b> {coreStack.join(', ')}</p>}
          {!seniority && !person.education && coreStack.length === 0 && (
            <p className="op-hint">No seniority, education or validated skills recorded yet.</p>
          )}
        </section>
      </div>
    </div>
  )
}

// The sheet scaled down to the available width on screen (print uses the real size)
export function ScaledSheet(props: Parameters<typeof OnePagerSheet>[0]) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const fit = () => setScale(Math.min(1, el.clientWidth / SHEET_W))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div className="op-scale" ref={wrapRef} style={{ height: SHEET_H * scale, ['--op-scale' as string]: scale }}>
      <OnePagerSheet {...props} />
    </div>
  )
}
