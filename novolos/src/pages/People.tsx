import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Availability } from '../lib/projects'
import { availabilityLabel, availabilityTone } from '../lib/projects'
import PersonPanel from '../components/PersonPanel'

// People & Skills: everyone your role lets you see, with their 5 strongest validated skills.
// Click a person to open their whole profile in a side panel (every skill, availability, projects).

interface Person {
  employee_id: string
  full_name: string
  role_title: string | null
  seniority: string | null
  years_experience: number | null
  skill_level: number | null
  self_level: number | null
}
interface Skill { id: string; name: string }
interface Held { employee_id: string; skill_id: string; validated_level: number; skill: { name: string } }
const TOP = 5

export default function People() {
  const [skills, setSkills] = useState<Skill[]>([])
  const [q, setQ] = useState('')
  const [skill, setSkill] = useState('')
  const [minLevel, setMinLevel] = useState(1)
  const [people, setPeople] = useState<Person[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [held, setHeld] = useState<Held[]>([])
  const [avail, setAvail] = useState<Record<string, Availability>>({})
  const [onlyFree, setOnlyFree] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase.from('skill').select('id, name').eq('active', true).order('name')
      .then(({ data }) => setSkills(data ?? []))
    // every validated skill (level 1–5) of the people you can see, for the top-5 column
    supabase.from('employee_skill').select('employee_id, skill_id, validated_level, skill:skill_id(name)').gt('validated_level', 0)
      .then(({ data, error }) => { if (error) setError(error.message); else setHeld((data ?? []) as unknown as Held[]) })
    supabase.rpc('availability').then(({ data }) =>
      setAvail(Object.fromEntries(((data ?? []) as Availability[]).map((a) => [a.employee_id, a]))))
  }, [])

  useEffect(() => {
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc('search_people', {
        _q: q.trim() || null,
        _skill: skill || null,
        _min_level: minLevel,
      })
      if (error) setError(error.message)
      else { setError(null); setPeople((data ?? []) as Person[]) }
    }, 250)
    return () => clearTimeout(t)
  }, [q, skill, minLevel])

  // each person's validated skills, strongest first (ties alphabetically)
  const byPerson = useMemo(() => {
    const m: Record<string, Held[]> = {}
    for (const h of held) (m[h.employee_id] ??= []).push(h)
    for (const k in m) m[k].sort((a, b) => b.validated_level - a.validated_level || a.skill.name.localeCompare(b.skill.name))
    return m
  }, [held])
  // the top 5; when filtering by a skill, that skill goes first so you can see its level
  const top = (id: string) => {
    const all = byPerson[id] ?? []
    const hit = skill ? all.find((h) => h.skill_id === skill) : undefined
    return hit ? [hit, ...all.filter((h) => h !== hit)].slice(0, TOP) : all.slice(0, TOP)
  }

  const close = useCallback(() => setOpen(null), [])
  const shown = onlyFree ? people.filter((p) => !avail[p.employee_id]?.busy) : people
  const openPerson = people.find((p) => p.employee_id === open)

  return (
    <div style={{ maxWidth: 980 }}>
      <h1>People &amp; Skills</h1>
      <p className="muted">Who knows what: each person's {TOP} strongest validated skills. Click a person to see everything. You only see the people your role allows.</p>
      <div className="row" style={{ marginBottom: 12 }}>
        <input placeholder="Search name or role" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 220 }} />
        <select value={skill} onChange={(e) => setSkill(e.target.value)}>
          <option value="">Any skill</option>
          {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={minLevel} disabled={!skill} onChange={(e) => setMinLevel(Number(e.target.value))}>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>validated ≥ {n}</option>)}
        </select>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} /> Available now
        </label>
        <span className="muted">{shown.length} {shown.length === 1 ? 'person' : 'people'}</span>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="thead trow" style={{ borderBottom: '1px solid var(--line)' }}>
          <div style={{ width: 230 }}>Person</div><div style={{ width: 110 }}>Seniority</div><div style={{ flex: 1 }}>Top {TOP} skills (validated level)</div><div style={{ width: 150 }}>Availability</div>
        </div>
        {shown.length === 0 && <div className="pad muted">No one matches.</div>}
        {shown.map((p) => {
          const t = top(p.employee_id)
          const more = (byPerson[p.employee_id]?.length ?? 0) - t.length
          return (
            <div key={p.employee_id} className={`trow clickable${open === p.employee_id ? ' sel' : ''}`} data-person={p.full_name}
              onClick={() => setOpen(p.employee_id)}>
              <div style={{ width: 230 }}>
                <div style={{ fontWeight: 600 }}>{p.full_name}</div>
                <div className="muted">{p.role_title}</div>
              </div>
              <div style={{ width: 110 }}>{p.seniority ?? '–'}{p.years_experience != null ? ` · ${p.years_experience}y` : ''}</div>
              <div style={{ flex: 1 }} className="top5">
                {t.length === 0 && <span className="muted">No validated skills yet</span>}
                {t.map((h) => (
                  <span key={h.skill_id} className={`tag${h.skill_id === skill ? ' hit' : ''}`}>{h.skill.name} <b>{h.validated_level}</b></span>
                ))}
                {more > 0 && <span className="muted">+{more} more</span>}
              </div>
              <div style={{ width: 150 }}>
                <span className={`tag ${availabilityTone(avail[p.employee_id])}`}>{availabilityLabel(avail[p.employee_id])}</span>
              </div>
            </div>
          )
        })}
      </div>
      {openPerson && <PersonPanel key={openPerson.employee_id} person={openPerson} availability={avail[openPerson.employee_id]} onClose={close} />}
    </div>
  )
}
