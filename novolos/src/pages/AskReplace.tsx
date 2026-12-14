import { useState } from 'react'
import ReplaceList, { useReplaceData } from '../components/ReplaceList'

// Ask → "Who can replace someone?": pick a person, see who holds their strongest skills at a
// close level, with seniority and availability. Same ranking as the People side panel.

export default function AskReplace() {
  const { data, error } = useReplaceData()
  const [id, setId] = useState('')
  if (error) return <div className="error">{error}</div>
  if (!data) return <div className="muted">Loading</div>

  const withSkills = data.people.filter((p) => Object.keys(data.held[p.id] ?? {}).length > 0)
  const target = withSkills.find((p) => p.id === id) ?? withSkills[0]
  if (!target) return <div className="card muted">Nobody you can see has validated skills yet.</div>

  return (
    <div>
      <p className="muted">If someone leaves, is away or is needed elsewhere: who has the same skills at a similar level and seniority?</p>
      <div className="row" style={{ marginBottom: 14 }}>
        <select value={target.id} onChange={(e) => setId(e.target.value)} style={{ fontWeight: 600 }}>
          {withSkills.map((p) => <option key={p.id} value={p.id}>{p.full_name}{p.role_title ? ` · ${p.role_title}` : ''}</option>)}
        </select>
      </div>
      <ReplaceList key={target.id} target={target} />
    </div>
  )
}
