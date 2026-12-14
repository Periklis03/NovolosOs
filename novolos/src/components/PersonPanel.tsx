import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { AllocationRow, Availability } from '../lib/projects'
import { availabilityLabel, availabilityTone, fmtRange } from '../lib/projects'
import ReplaceList from './ReplaceList'

// Side panel with someone's whole profile: opens from the right when you click a person
// (People & Skills). Shows every skill by category, availability and projects, without leaving the list.
// Read-only: it uses the same queries the rest of the app does, so the database rules decide what loads.

export interface PanelPerson {
  employee_id: string
  full_name: string
  role_title: string | null
  seniority: string | null
  years_experience: number | null
}
interface SkillRow {
  id: string; self_level: number | null; validated_level: number | null; willing: boolean | null; wants_to_learn: boolean | null
  skill: { name: string; category: { name: string; sort_order: number | null } | null }
}

const Dots = ({ n }: { n: number }) => (
  <span className="pp-dots" aria-label={`level ${n} of 5`}>
    {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}
  </span>
)

export default function PersonPanel({ person, availability, onClose }: {
  person: PanelPerson; availability?: Availability; onClose: () => void
}) {
  const [skills, setSkills] = useState<SkillRow[] | null>(null)
  const [bookings, setBookings] = useState<AllocationRow[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      supabase.from('employee_skill')
        .select('id, self_level, validated_level, willing, wants_to_learn, skill:skill_id(name, category:category_id(name, sort_order))')
        .eq('employee_id', person.employee_id),
      supabase.from('allocation_overview').select('*').eq('employee_id', person.employee_id).neq('timing', 'past').order('start_date'),
    ]).then(([s, b]) => {
      if (s.error || b.error) { setError((s.error ?? b.error)!.message); return }
      setSkills((s.data ?? []) as unknown as SkillRow[])
      setBookings((b.data ?? []) as AllocationRow[])
    })
  }, [person.employee_id])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  // group by category (taxonomy order), strongest validated first
  const groups = new Map<string, { order: number; rows: SkillRow[] }>()
  for (const s of skills ?? []) {
    const c = s.skill.category?.name ?? 'Other'
    const g = groups.get(c) ?? { order: s.skill.category?.sort_order ?? 999, rows: [] }
    g.rows.push(s)
    groups.set(c, g)
  }
  const sorted = [...groups.entries()].sort((a, b) => a[1].order - b[1].order || a[0].localeCompare(b[0]))
  for (const [, g] of sorted) {
    g.rows.sort((a, b) => (b.validated_level ?? -1) - (a.validated_level ?? -1) || (b.self_level ?? 0) - (a.self_level ?? 0) || a.skill.name.localeCompare(b.skill.name))
  }
  const validated = (skills ?? []).filter((s) => (s.validated_level ?? 0) > 0).length
  const unvalidated = (skills ?? []).filter((s) => s.validated_level == null).length

  return (
    <>
      <div className="pp-backdrop" onClick={onClose} />
      <aside className="pp" role="dialog" aria-label={`${person.full_name} profile`}>
        <div className="pp-head">
          <div>
            <h2 style={{ margin: 0 }}>{person.full_name}</h2>
            <div className="muted">
              {person.role_title ?? ''}{person.seniority ? ` · ${person.seniority}` : ''}{person.years_experience != null ? ` · ${person.years_experience}y` : ''}
            </div>
          </div>
          <button className="ghost small pp-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className={`tag ${availabilityTone(availability)}`}>{availabilityLabel(availability)}</span>
          <Link className="linkbtn" to={`/one-pager/${person.employee_id}`} style={{ marginLeft: 'auto' }}>Open one-pager →</Link>
        </div>

        <h3>Projects</h3>
        {bookings.length === 0 ? <div className="muted">No current or upcoming projects.</div> : (
          <ul className="pp-list">
            {bookings.map((a) => (
              <li key={a.id}>
                <Link className="linkbtn" to={`/projects/${a.project_id}`}>{a.project_name}</Link>
                <span className="muted">
                  {a.role_title ? ` · ${a.role_title}` : ''} · {a.timing === 'future' ? 'from ' : ''}{fmtRange(a.start_date, a.end_date)}
                  {a.stage === 'pipeline' ? ' · tentative' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}

        <h3>
          All skills
          {skills && <span className="muted" style={{ fontWeight: 400 }}> · {validated} validated{unvalidated > 0 ? `, ${unvalidated} waiting for validation` : ''}</span>}
        </h3>
        {error && <div className="error">{error}</div>}
        {!skills && !error && <div className="muted">Loading</div>}
        {skills && skills.length === 0 && <div className="muted">No skills recorded.</div>}
        {sorted.map(([cat, g]) => (
          <div key={cat} className="pp-cat">
            <div className="pp-cat-name">{cat}</div>
            {g.rows.map((s) => (
              <div key={s.id} className="pp-skill">
                <span className="pp-skill-name">
                  {s.skill.name}
                  {s.willing === false && <span className="tag" style={{ marginLeft: 6, fontWeight: 400 }}>not keen to use</span>}
                  {s.wants_to_learn && <span className="tag okc" style={{ marginLeft: 6, fontWeight: 400 }}>wants to grow</span>}
                </span>
                {s.validated_level == null
                  ? <span className="tag warnc">unvalidated</span>
                  : s.validated_level === 0
                    ? <span className="muted">checked: doesn't have it</span>
                    : <Dots n={s.validated_level} />}
                <span className="muted pp-self">self {s.self_level ?? '–'}</span>
              </div>
            ))}
          </div>
        ))}
        <p className="muted" style={{ marginTop: 14, fontSize: 12 }}>
          Dots = level validated by the team lead (1–5). Self = what the person entered.
        </p>

        <h3>Who could replace {person.full_name.split(' ')[0]}</h3>
        <ReplaceList compact limit={5}
          target={{ id: person.employee_id, full_name: person.full_name, role_title: person.role_title, seniority: person.seniority }} />
      </aside>
    </>
  )
}
