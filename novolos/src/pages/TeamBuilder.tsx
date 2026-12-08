import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { ProjectRow } from '../lib/projects'
import { STATUS_LABEL, fmtRange } from '../lib/projects'
import ProjectDetail from './ProjectDetail'

// Builder → Team builder: pick a live, upcoming or pipeline project and staff it:
// its team, who fits the required stack and what is still missing. The same screen as the
// lower half of a project page; details and the required stack stay on the project page.

const ORDER = ['active', 'closing', 'upcoming', 'pipeline'] as const

export default function TeamBuilder() {
  const [params, setParams] = useSearchParams()
  const [projects, setProjects] = useState<ProjectRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase.from('project_overview').select('*').neq('status', 'delivered').order('name').then(({ data, error }) => {
      if (error) { setError(error.message); return }
      const rows = (data ?? []) as ProjectRow[]
      rows.sort((a, b) => ORDER.indexOf(a.status as (typeof ORDER)[number]) - ORDER.indexOf(b.status as (typeof ORDER)[number]))
      setProjects(rows)
    })
  }, [])

  if (error) return <div className="error">{error}</div>
  if (!projects) return <div className="muted">Loading</div>
  if (projects.length === 0) {
    return <div className="card muted">No live, upcoming or pipeline projects. Create one in Project builder.</div>
  }

  const pid = projects.some((p) => p.id === params.get('project')) ? params.get('project')! : projects[0].id
  const pick = (id: string) => setParams({ tab: 'team', project: id }, { replace: true })

  return (
    <div>
      <p className="muted">Pick a project to see its team, who fits the required stack and what is still missing.</p>
      <div className="row" style={{ marginBottom: 16 }}>
        <select value={pid} onChange={(e) => pick(e.target.value)} style={{ fontWeight: 600 }}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {STATUS_LABEL[p.status]} · {fmtRange(p.start_date, p.end_date)}
            </option>
          ))}
        </select>
      </div>
      <ProjectDetail key={pid} projectId={pid} staffing />
    </div>
  )
}
