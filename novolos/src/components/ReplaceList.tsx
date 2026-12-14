import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Availability } from '../lib/projects'
import { availabilityLabel, availabilityTone, cap } from '../lib/projects'
import type { Held, RPerson } from '../lib/replace'
import { KEY_SKILLS, rankReplacements, senLabel } from '../lib/replace'

// Data for "Who could replace": the active people you can see, their validated skills, availability.
export function useReplaceData() {
  const [data, setData] = useState<{ people: RPerson[]; held: Held; avail: Record<string, Availability> } | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    Promise.all([
      supabase.from('employee').select('id, full_name, role_title, seniority').eq('active', true).order('full_name'),
      supabase.from('employee_skill').select('employee_id, skill_id, validated_level, skill:skill_id(name)').gt('validated_level', 0),
      supabase.rpc('availability'),
    ]).then(([e, s, a]) => {
      const err = e.error ?? s.error ?? a.error
      if (err) { setError(err.message); return }
      const held: Held = {}
      for (const x of (s.data ?? []) as unknown as { employee_id: string; skill_id: string; validated_level: number; skill: { name: string } }[]) {
        (held[x.employee_id] ??= {})[x.skill_id] = { level: x.validated_level, name: x.skill.name }
      }
      setData({
        people: (e.data ?? []) as RPerson[],
        held,
        avail: Object.fromEntries(((a.data ?? []) as Availability[]).map((x) => [x.employee_id, x])),
      })
    })
  }, [])
  return { data, error }
}

// Ranked replacements for one person. `limit` = how many to show (the side panel shows fewer).
export default function ReplaceList({ target, limit = 10, compact = false }: { target: RPerson; limit?: number; compact?: boolean }) {
  const { data, error } = useReplaceData()
  if (error) return <div className="error">{error}</div>
  if (!data) return <div className="muted">Loading</div>

  const { key, list } = rankReplacements(target, data.people, data.held, data.avail)
  const first = target.full_name.split(' ')[0]
  if (key.length === 0) return <div className="muted">{first} has no validated skills yet, so there is nothing to compare.</div>

  return (
    <div>
      <div className="muted" style={{ marginBottom: 8 }}>
        Compared on {first}'s {key.length === KEY_SKILLS ? `${KEY_SKILLS} strongest` : key.length} validated {key.length === 1 ? 'skill' : 'skills'}:{' '}
        {key.map((k) => `${k.name} ${k.level}`).join(' · ')}.
        {' '}Green = same level or higher, amber = one level below.
      </div>
      {list.length === 0 && <div className="muted">Nobody you can see holds these skills at a close level.</div>}
      {list.slice(0, limit).map((c) => (
        <div key={c.id} className={compact ? 'rp rp-compact' : 'rp card'} data-candidate={c.full_name}>
          <div className="rp-top">
            <div style={{ flex: 1 }}>
              <b>{c.full_name}</b>
              <div className="muted">{c.role_title ?? ''}{c.seniority ? ` · ${cap(c.seniority)}` : ''}{c.senKnown ? ` (${senLabel(c.senDiff)})` : ''}</div>
            </div>
            <span className={`tag ${c.covers === key.length ? 'okc' : ''}`}>covers {c.covers}/{key.length}{c.close > 0 ? ` · ${c.close} close` : ''}</span>
            <span className={`tag ${availabilityTone(data.avail[c.id])}`}>{availabilityLabel(data.avail[c.id])}</span>
          </div>
          <div className="top5" style={{ marginTop: 6 }}>
            {key.map((k) => {
              const l = c.levels[k.skill_id]
              const tone = l == null ? '' : l >= k.level ? 'okc' : l === k.level - 1 ? 'warnc' : ''
              return <span key={k.skill_id} className={`tag ${tone}`} style={l == null ? { opacity: 0.5 } : undefined}>{k.name} <b>{l ?? '–'}</b></span>
            })}
          </div>
        </div>
      ))}
      {list.length > limit && <div className="muted" style={{ marginTop: 6 }}>+{list.length - limit} more with a partial match{compact ? ' (see Ask → Who can replace someone?)' : ''}.</div>}
    </div>
  )
}
