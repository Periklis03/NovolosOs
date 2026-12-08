import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import { NAV, canSee } from '../auth/permissions'
import type { OPData, OPEdits } from '../lib/onePager'
import { ADDED_VALUE_MAX, HEADLINE_MAX, NO_EDITS, loadOnePagers } from '../lib/onePager'
import type { SheetInfo } from '../components/OnePagerSheet'
import { ScaledSheet, displayName } from '../components/OnePagerSheet'
import { fmtDate } from '../lib/projects'
import './OnePager.css'

// Employee one-pager (design doc Module G, figure 1).
// Built from what is already in the database: HR data, validated skills and confirmed projects
// that have started. HR (admin) can edit it on top: a headline, section 2 (added value), and which
// skills and projects are left out. The edits never change the profile itself (migration 0012).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default function OnePager() {
  const { id = '' } = useParams()
  const { employee: me, roles } = useAuth()
  const isAdmin = roles.includes('admin')
  const [data, setData] = useState<OPData | null>(null)
  const [anon, setAnon] = useState(false)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [info, setInfo] = useState<SheetInfo>({ perCat: 8, more: 0 })
  const [draft, setDraft] = useState<OPEdits | null>(null) // not null = editing
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setState('loading'); setError(null)
    if (!UUID.test(id)) { setState('missing'); return } // a typo in the address: don't send a broken query
    const { data: rows, error } = await loadOnePagers([id])
    if (error) { setError(error); setState('ready'); return }
    if (!rows[0]) { setState('missing'); return }
    setData(rows[0])
    setState('ready')
  }, [id])
  useEffect(() => { load() }, [load])

  const onInfo = useCallback((i: SheetInfo) =>
    setInfo((prev) => (prev.perCat === i.perCat && prev.more === i.more ? prev : i)), [])

  if (state === 'loading') return <div className="muted">Loading</div>
  if (state === 'missing' || !data) {
    return (
      <div>
        <h1>One-pager</h1>
        <div className="error">{error ?? "You can't see this person's one-pager, or they don't exist."}</div>
      </div>
    )
  }
  const { person } = data
  const name = displayName(person.full_name, anon)

  const downloadPdf = () => {
    const before = document.title
    document.title = `${name} - One-pager`
    const restore = () => { document.title = before; window.removeEventListener('afterprint', restore) }
    window.addEventListener('afterprint', restore)
    window.print()
  }

  const startEdit = () => {
    const e = data.edits ?? NO_EDITS
    setDraft({ headline: e.headline ?? '', added_value: e.added_value ?? '', hidden_skills: [...e.hidden_skills], hidden_projects: [...e.hidden_projects] })
    setMsg(null)
  }
  const toggle = (key: 'hidden_skills' | 'hidden_projects', v: string) => draft && setDraft({
    ...draft, [key]: draft[key].includes(v) ? draft[key].filter((x) => x !== v) : [...draft[key], v],
  })
  const save = async () => {
    if (!draft) return
    setBusy(true); setError(null)
    const { error } = await supabase.from('one_pager').upsert({
      employee_id: person.id,
      headline: draft.headline?.trim() || null,
      added_value: draft.added_value?.trim() || null,
      hidden_skills: draft.hidden_skills,
      hidden_projects: draft.hidden_projects,
    }, { onConflict: 'employee_id' })
    setBusy(false)
    if (error) { setError(error.message); return }
    setDraft(null); setMsg('One-pager saved.')
    await load()
  }
  const reset = async () => {
    if (!window.confirm(`Reset ${person.full_name}'s one-pager to the profile? The headline, added value and hidden items are removed.`)) return
    setBusy(true); setError(null)
    const { error } = await supabase.from('one_pager').delete().eq('employee_id', person.id)
    setBusy(false)
    if (error) { setError(error.message); return }
    setDraft(null); setMsg('One-pager reset to the profile.')
    await load()
  }

  const shown = draft ?? data.edits
  const hiddenCount = (shown?.hidden_skills.length ?? 0) + (shown?.hidden_projects.length ?? 0)
  const projects = [...new Map(data.projects.map((p) => [p.project_id, p.project_name])).entries()]

  return (
    <div className="op-page">
      <div className="op-toolbar">
        <div>
          <h1 style={{ marginBottom: 4 }}>One-pager · {person.full_name}</h1>
          <div className="muted">
            Built from the profile: validated skills and HR data
            {data.unvalidated > 0 && ` (${data.unvalidated} unvalidated ${data.unvalidated === 1 ? 'skill is' : 'skills are'} not shown)`}
            {data.edits?.updated_at && ` · edited by HR on ${fmtDate(data.edits.updated_at.slice(0, 10))}`}
            {hiddenCount > 0 && ` · ${hiddenCount} ${hiddenCount === 1 ? 'item' : 'items'} left out`}.
          </div>
        </div>
        <div className="row">
          <label className="op-check">
            <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} /> Anonymised (initials only)
          </label>
          {isAdmin && !draft && <button className="ghost small" style={{ width: 'auto', marginTop: 0 }} onClick={startEdit}>Edit</button>}
          <button onClick={downloadPdf} disabled={!person.active || !!draft}
            title={!person.active ? 'Not available for people who have left' : draft ? 'Save or cancel your changes first' : undefined}>Download PDF</button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {msg && <div className="ok">{msg}</div>}
      {!person.active && (
        <div className="error">
          {person.full_name} is inactive (no longer at the company). The one-pager is shown for reference only and can't be downloaded.
        </div>
      )}

      {draft && (
        <div className="card op-edit">
          <div className="muted" style={{ marginBottom: 10 }}>
            Changes show on the sheet below as you type. They only change the one-pager, never the profile.
          </div>
          <label>Headline under the name (empty = job title: {person.role_title ?? 'none'})
            <input value={draft.headline ?? ''} maxLength={HEADLINE_MAX} placeholder={person.role_title ?? ''}
              onChange={(e) => setDraft({ ...draft, headline: e.target.value })} />
          </label>
          <label style={{ marginTop: 10 }}>2 · Added value to the project ({(draft.added_value ?? '').length}/{ADDED_VALUE_MAX})
            <textarea rows={4} maxLength={ADDED_VALUE_MAX} value={draft.added_value ?? ''}
              placeholder="What this person brings to a client project: strengths, domains, the kind of problems they solve."
              onChange={(e) => setDraft({ ...draft, added_value: e.target.value })} />
          </label>
          <div style={{ marginTop: 10 }}>
            <div className="muted"><b>Skills on the one-pager</b> · click one to leave it out (struck through) or bring it back</div>
            <div className="chips">
              {data.skills.length === 0 && <span className="muted">No validated skills.</span>}
              {data.skills.map((s) => (
                <button key={s.skill_id} type="button" className={draft.hidden_skills.includes(s.skill_id) ? 'op-chip off' : 'op-chip'}
                  onClick={() => toggle('hidden_skills', s.skill_id)}>{s.name} {s.level}</button>
              ))}
            </div>
          </div>
          <div style={{ marginTop: 10 }}>
            <div className="muted"><b>Projects on the one-pager</b> · click one to leave it out or bring it back</div>
            <div className="chips">
              {projects.length === 0 && <span className="muted">No confirmed projects.</span>}
              {projects.map(([pid, pname]) => (
                <button key={pid} type="button" className={draft.hidden_projects.includes(pid) ? 'op-chip off' : 'op-chip'}
                  onClick={() => toggle('hidden_projects', pid)}>{pname}</button>
              ))}
            </div>
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <button onClick={save} disabled={busy}>Save</button>
            <button className="ghost small" style={{ width: 'auto', marginTop: 0 }} onClick={() => setDraft(null)} disabled={busy}>Cancel</button>
            {data.edits && (
              <button className="ghost small" style={{ width: 'auto', marginTop: 0, marginLeft: 'auto' }} onClick={reset} disabled={busy}>
                Reset to profile
              </button>
            )}
          </div>
        </div>
      )}

      {info.more > 0 && (
        <div className="muted op-note">
          To fit on one page, only the {info.perCat} strongest skills per category are named; the other {info.more} {info.more === 1 ? 'is' : 'are'} shown as “+N more”.
        </div>
      )}

      <ScaledSheet data={data} edits={draft} anon={anon} onInfo={onInfo} />

      <p className="muted op-foot">
        {isAdmin
          ? <Link to="/builder?tab=onepagers">← Back to One-pagers</Link>
          : person.id === me?.id && canSee(roles, NAV.find((n) => n.path === '/me')!)
            ? <Link to="/me">← Back to My Profile</Link>
            : <Link to="/people">← Back to People & Skills</Link>}
      </p>
    </div>
  )
}
