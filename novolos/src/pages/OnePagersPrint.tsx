import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { OPData } from '../lib/onePager'
import { loadOnePagers } from '../lib/onePager'
import { ScaledSheet } from '../components/OnePagerSheet'
import './OnePager.css'

// Builder → One-pagers → Export: the chosen one-pagers one after another, one per printed page.
// "Print / Save as PDF" gives a single PDF with everyone. Only active people are exported.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default function OnePagersPrint() {
  const [params] = useSearchParams()
  const anon = params.get('anon') === '1'
  const [list, setList] = useState<OPData[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const ids = params.get('all') === '1' ? undefined : (params.get('ids') ?? '').split(',').filter((x) => UUID.test(x))
    if (ids && ids.length === 0) { setList([]); return }
    loadOnePagers(ids).then(({ data, error }) => {
      if (error) setError(error)
      setList(data.filter((d) => d.person.active))
    })
  }, [params])

  const print = () => {
    const before = document.title
    document.title = `One-pagers${anon ? ' (anonymised)' : ''}`
    const restore = () => { document.title = before; window.removeEventListener('afterprint', restore) }
    window.addEventListener('afterprint', restore)
    window.print()
  }

  return (
    <div className="op-page">
      <div className="op-toolbar op-print-bar">
        <div>
          <h1 style={{ marginBottom: 4 }}>Export one-pagers</h1>
          <div className="muted">
            {list ? `${list.length} ${list.length === 1 ? 'one-pager' : 'one-pagers'}, one per page` : 'Loading'}
            {anon && ' · anonymised'} · in the print window choose “Save as PDF”.
          </div>
        </div>
        <div className="row">
          <Link className="linkbtn" to="/builder?tab=onepagers">← Back to One-pagers</Link>
          <button onClick={print} disabled={!list || list.length === 0}>Print / Save as PDF</button>
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      {list && list.length === 0 && <div className="card muted">Nobody to export.</div>}
      <div>
        {list?.map((d) => <ScaledSheet key={d.person.id} data={d} anon={anon} />)}
      </div>
    </div>
  )
}
