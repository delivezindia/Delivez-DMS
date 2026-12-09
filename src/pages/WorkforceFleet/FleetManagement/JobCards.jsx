import { useState } from 'react'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { FLEET_UI, JOBS, PARTS, WKS, jobClose, jobCost } from './services/fleet.js'
import { KV, say, sel, useFleet } from './components/parts.jsx'
import { JobModal } from './components/shared.jsx'

/* ---------- Service job cards ---------- */
export default function JobCards({ readOnly }) {
  const { V } = useFleet(false)
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [part, setPart] = useState({ n: 'Brake pads', q: 1 })
  const ids = new Set(V.map((f) => f.id))
  const L = JOBS.filter((j) => ids.has(j.v)).slice().reverse()
  const j = L.find((x) => x.id === FLEET_UI.job) ?? L[0]
  const tone = (s) => (s === 'Closed' ? 'g' : s === 'QC passed' ? 'b' : 'y')
  const qc = inspItemsBase()
  return (
    <>
      <PageHead title="Service job cards" sub="Fault description, parts, labour and post-service inspection for every workshop job." actions={!readOnly && <Button variant="primary" onClick={() => setDlg({ v: V.find((f) => f.st === 'Active')?.id ?? '', fault: '', wk: WKS[0] })}>New job card</Button>} />
      <Card title="Job cards">
        {L.length ? (
          <Table cols={['Job', 'Vehicle', 'Fault', 'Status', '']}>
            {L.map((x) => <tr key={x.id} className={x === j ? '[&>td]:bg-brand/10' : ''}><Td className="font-mono">{x.id}</Td><Td className="font-mono text-[13.5px]">{x.v}</Td><Td>{x.fault}</Td><Td><Badge tone={tone(x.st)}>{x.st}</Badge></Td><Td><Button small onClick={() => { FLEET_UI.job = x.id; bump() }}>Open</Button></Td></tr>)}
          </Table>
        ) : <Empty>No job cards. Open one from the maintenance calendar or New job card.</Empty>}
      </Card>
      {j && (
        <Card title={`${j.id} · ${j.v}`}>
          <KV rows={[['Fault', j.fault], ['Workshop', j.wk], ['Opened', `${fT(j.t)} · ${j.odo.toLocaleString('en-IN')} km`], ['Status', <Badge key="s" tone={tone(j.st)}>{j.st}</Badge>]]} />
          <h3 className="mb-1 mt-3 font-semibold">Parts</h3>
          {j.parts.length ? <Table cols={['Part', 'Qty#', 'Cost#']}>{j.parts.map((p, n) => <tr key={n}><Td>{p.n}</Td><Td num>{p.q}</Td><Td num>{inr(p.q * p.c)}</Td></tr>)}</Table> : <p className="text-muted">No parts yet</p>}
          {j.st === 'Open' && !readOnly && (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-[13px] text-muted">Add part<select className={sel} value={part.n} onChange={(e) => setPart({ ...part, n: e.target.value })}>{Object.keys(PARTS).map((p) => <option key={p}>{p}</option>)}</select></label>
              <label className="flex flex-col gap-1 text-[13px] text-muted">Qty<input type="number" min="1" className={`${sel} w-20`} value={part.q} onChange={(e) => setPart({ ...part, q: e.target.value })} /></label>
              <Button small onClick={() => { j.parts.push({ n: part.n, q: Math.max(1, +part.q || 1), c: PARTS[part.n] }); bump() }}>Add part</Button>
            </div>
          )}
          <p className="mt-3 text-[14.5px]">Labour: {j.lab} h {j.st === 'Open' && !readOnly && <Button small className="ml-1" onClick={() => { j.lab++; bump() }}>+1 h</Button>} · total <b>{inr(jobCost(j))}</b></p>
          <h3 className="mb-1 mt-3 font-semibold">Post-service inspection</h3>
          {qc.map((it, n) => <label key={it} className="flex items-center gap-2 py-0.5 text-[14px]"><input type="checkbox" className="size-4" disabled={readOnly || j.st !== 'Open'} checked={j.st !== 'Open' || j.qc.includes(n)} onChange={(e) => { j.qc = e.target.checked ? [...j.qc, n] : j.qc.filter((x) => x !== n); bump() }} />{it}</label>)}
          {!readOnly && (
            <div className="mt-3 flex gap-2">
              {j.st === 'Open' && <Button variant="primary" disabled={j.qc.length < qc.length} onClick={() => { j.st = 'QC passed'; j.qt = Date.now(); bump(); toast('Post-service inspection passed') }}>Inspection passed</Button>}
              {j.st === 'QC passed' && <Button variant="yellow" onClick={() => toast(`${jobClose(j)} · ${inr(jobCost(j))}`)}>Close and return to service</Button>}
            </div>
          )}
        </Card>
      )}
      {dlg && <JobModal dlg={dlg} setDlg={setDlg} V={V} onDone={(r) => say(toast, r)} />}
    </>
  )
}

const inspItemsBase = () => ['Tyres and pressure', 'Brakes', 'Lights and indicators', 'Horn and mirrors', 'Fluid levels', 'Documents in vehicle']
