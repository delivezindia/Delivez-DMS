import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { ACHK, AUDS, QA_UI, audNew } from './services/quality.js'
import { P, say } from './components/shared.jsx'

const ymdIn = (d) => new Date(d - new Date(d).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)

/* ---------- Audit scheduling ---------- */
export default function AuditScheduling({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [f, setF] = useState({ site: '', sc: Object.keys(ACHK)[0], d: ymdIn(Date.now() + 7 * 864e5), who: '' })
  const A = AUDS.slice().sort((a, b) => a.d - b.d)
  const done = A.filter((a) => a.st === 'Done')
  const lbl = 'flex flex-col gap-1 text-[13px] text-muted'
  return (
    <>
      <PageHead title="Audit scheduling" sub="Internal operational audits: plan, conduct from the checklist, score and findings." />
      <Kpis items={[{ v: A.filter((a) => a.st === 'Planned').length, l: 'Planned' }, { v: done.length, l: 'Completed' }, { v: `${done.length ? Math.round(done.reduce((s, a) => s + a.score, 0) / done.length) : 0}%`, l: 'Average score' }]} />
      <Card title="Audits">
        <Table cols={['Audit', 'Site', 'Scope', 'Date', 'Auditor', 'Score', 'Findings#', 'Status', '']}>
          {A.map((a) => <tr key={a.id}><Td className="font-mono">{a.id}</Td><Td>{a.site}</Td><Td>{a.sc}</Td><Td>{fD(a.d)}</Td><Td>{a.who}</Td><Td>{a.st === 'Done' ? `${a.score}%` : '—'}</Td><Td num>{a.f}</Td><Td><Badge tone={a.st === 'Done' ? 'g' : 'y'}>{a.st}</Badge></Td><Td>{a.st !== 'Done' && <Link to={`${P}audit-checklists`} onClick={() => { QA_UI.aud = a.id }} className="font-semibold text-info">Conduct →</Link>}</Td></tr>)}
        </Table>
      </Card>
      {!readOnly && (
        <Card title="Plan an audit">
          <div className="flex flex-wrap items-end gap-2">
            <label className={lbl}>Site<select className={inputCls} value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })}><option value="">Choose</option>{stations.map((k) => <option key={k} value={STATIONS[k].name}>{STATIONS[k].name}</option>)}</select></label>
            <label className={lbl}>Scope<select className={inputCls} value={f.sc} onChange={(e) => setF({ ...f, sc: e.target.value })}>{Object.keys(ACHK).map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className={lbl}>Date<input type="date" className={inputCls} value={f.d} onChange={(e) => setF({ ...f, d: e.target.value })} /></label>
            <label className={lbl}>Auditor<input className={inputCls} value={f.who} onChange={(e) => setF({ ...f, who: e.target.value })} placeholder="Name" /></label>
            <Button variant="primary" onClick={() => { const r = audNew(f); say(toast, r); if (r.msg) setF({ ...f, who: '' }) }}>Add to plan</Button>
          </div>
        </Card>
      )}
    </>
  )
}
