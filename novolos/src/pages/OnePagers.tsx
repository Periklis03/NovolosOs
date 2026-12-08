import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fmtDate } from '../lib/projects'

// Builder → One-pagers: everyone's one-pager in one place. Open one to see or edit it,
// or tick several (or all) and export them together as one PDF, one person per page.

interface Row {
  id: string; full_name: string; role_title: string | null; seniority: string | null
  skills: number; edited: string | null
}

export default function OnePagers() {
  const navigate = useNavigate()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [anon, setAnon] = useState(false)

  useEffect(() => {
    Promise.all([
      supabase.from('employee').select('id, full_name, role_title, seniority').eq('active', true).order('full_name'),
      supabase.from('employee_skill').select('employee_id').gt('validated_level', 0),
      supabase.from('one_pager').select('employee_id, updated_at'),
    ]).then(([e, s, o]) => {
      const err = e.error ?? s.error ?? o.error
      if (err) { setError(err.message); return }
      const count: Record<string, number> = {}
      for (const x of s.data ?? []) count[x.employee_id] = (count[x.employee_id] ?? 0) + 1
      const edited = Object.fromEntries((o.data ?? []).map((x) => [x.employee_id, x.updated_at as string]))
      setRows((e.data ?? []).map((x) => ({ ...x, skills: count[x.id] ?? 0, edited: edited[x.id] ?? null })))
    })
  }, [])

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (rows ?? []).filter((r) => !t || r.full_name.toLowerCase().includes(t) || (r.role_title ?? '').toLowerCase().includes(t))
  }, [rows, q])

  if (error) return <div className="error">{error}</div>
  if (!rows) return <div className="muted">Loading</div>

  const allShown = shown.length > 0 && shown.every((r) => picked.has(r.id))
  const flip = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const flipAll = () => setPicked((p) => {
    const n = new Set(p)
    for (const r of shown) { if (allShown) n.delete(r.id); else n.add(r.id) }
    return n
  })
  const exportPicked = () => {
    const all = picked.size === rows.length
    const params = new URLSearchParams(all ? { all: '1' } : { ids: [...picked].join(',') })
    if (anon) params.set('anon', '1')
    navigate(`/one-pagers/print?${params}`)
  }

  return (
    <div>
      <p className="muted">
        Every active person's one-pager, built from their validated skills and confirmed projects.
        Open one to see it, edit it (headline, added value, what to leave out) or download it.
        Tick several to export them together as one PDF, one person per page.
      </p>
      <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
        <input placeholder="Search name or role" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 240 }} />
        <label className="op-check" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} /> Anonymised (initials only)
        </label>
        <button style={{ width: 'auto', marginLeft: 'auto' }} disabled={picked.size === 0} onClick={exportPicked}>
          Export {picked.size > 0 ? picked.size : ''} as PDF
        </button>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="thead trow" style={{ borderBottom: '1px solid var(--line)' }}>
          <input type="checkbox" checked={allShown} onChange={flipAll} title="Select all shown" style={{ width: 'auto' }} />
          <div style={{ flex: 2 }}>Person</div>
          <div style={{ width: 120 }}>Validated skills</div>
          <div style={{ width: 140 }}>Edited by HR</div>
          <div style={{ width: 120 }} />
        </div>
        {shown.length === 0 && <div className="pad muted">Nobody matches.</div>}
        {shown.map((r) => (
          <div className="trow" key={r.id} data-person={r.full_name}>
            <input type="checkbox" checked={picked.has(r.id)} onChange={() => flip(r.id)} style={{ width: 'auto' }} />
            <div style={{ flex: 2 }}>
              <b>{r.full_name}</b>
              <div className="muted">{r.role_title ?? ''}{r.seniority ? ` · ${r.seniority}` : ''}</div>
            </div>
            <div style={{ width: 120 }}>
              {r.skills > 0 ? r.skills : <span className="tag warnc">none yet</span>}
            </div>
            <div style={{ width: 140 }} className="muted">{r.edited ? fmtDate(r.edited.slice(0, 10)) : '–'}</div>
            <div style={{ width: 120, textAlign: 'right' }}>
              <Link className="linkbtn" to={`/one-pager/${r.id}`}>Open / edit →</Link>
            </div>
          </div>
        ))}
      </div>
      {rows.length > 0 && <p className="muted" style={{ marginTop: 8 }}>{rows.length} active people · {rows.filter((r) => r.edited).length} one-pagers edited by HR</p>}
    </div>
  )
}
