import { useState } from 'react'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, fmtN, inr } from '@/utils/format.js'
import { FLEET_UI, JOBS, PARTS, WKS, jobClose, jobCost } from './services/fleet.js'
import { KV, say, sel, useFleet } from './components/parts.jsx'
import { JobModal } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveJobCards } from './components/LiveFleetOps.jsx'

/* ---------- Service job cards ---------- */
function SampleJobCards({ readOnly }) {
  const { V } = useFleet(false)
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [part, setPart] = useState({ n: 'Brake pads', q: 1 })
  const L = JOBS.slice().reverse()
  const j = L.find((x) => x.id === FLEET_UI.job) ?? L[0]
  const tone = (s) => (s === 'Closed' ? 'g' : s === 'QC passed' ? 'b' : 'y')
  const qc = inspItemsBase()
  return (
    <>
      <PageHead title="Service job cards" sub="Fault description, parts, labour and post-service inspection for every workshop job." actions={!readOnly && <Button onClick={() => setDlg({ v: V[0]?.id ?? '', fault: '', wk: WKS[0] })}>New job card</Button>} />
      {L.length ? (
        <Card title="Job cards">
          <Table cols={['Job', 'Vehicle', 'Fault', 'Status', '']}>
            {L.map((x) => <tr key={x.id} className={x === j ? '[&>td]:bg-brand/10' : ''}><Td className="font-mono">{x.id}</Td><Td className="font-mono"><small>{x.v}</small></Td><Td><small>{x.fault}</small></Td><Td><Badge tone={tone(x.st)}>{x.st}</Badge></Td><Td><Button small onClick={() => { FLEET_UI.job = x.id; bump() }}>Open</Button></Td></tr>)}
          </Table>
        </Card>
      ) : <Empty>No job cards. Open one from the maintenance calendar or New job card.</Empty>}
      {j && (
        <Card title={`${j.id} · ${j.v}`}>
          <KV rows={[['Fault', j.fault], ['Workshop', j.wk], ['Opened', `${fT(j.t)} · ${fmtN(j.odo)} km`], ['Status', j.st]]} />
          <h3 className="mb-1 mt-3 font-semibold">Parts</h3>
          <Table empty cols={['Part', 'Qty#', 'Cost#']}>{j.parts.map((p, n) => <tr key={n}><Td>{p.n}</Td><Td num>{p.q}</Td><Td num>{inr(p.q * p.c)}</Td></tr>)}</Table>
          {j.st === 'Open' && !readOnly && (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-[13px] text-muted">Add part<select className={sel} value={part.n} onChange={(e) => setPart({ ...part, n: e.target.value })}>{Object.keys(PARTS).map((p) => <option key={p}>{p}</option>)}</select></label>
              <label className="flex flex-col gap-1 text-[13px] text-muted">Qty<input type="number" min="1" className={`${sel} w-20`} value={part.q} onChange={(e) => setPart({ ...part, q: e.target.value })} /></label>
              <Button small onClick={() => { j.parts.push({ n: part.n, q: Math.max(1, +part.q || 1), c: PARTS[part.n] }); bump() }}>Add part</Button>
            </div>
          )}
          <p className="mt-3 text-[14.5px]">Labour: <b>{j.lab} h</b> {j.st === 'Open' && !readOnly && <Button small className="ml-1" onClick={() => { j.lab++; bump() }}>+1 h</Button>} · total <b>{inr(jobCost(j))}</b></p>
          <h3 className="mb-1 mt-3 font-semibold">Post-service inspection</h3>
          {qc.map((it, n) => <label key={it} className="flex items-center gap-2 py-0.5 text-[14px]"><input type="checkbox" className="size-4" disabled={readOnly || j.st !== 'Open'} checked={j.qc.includes(n)} onChange={(e) => { j.qc = e.target.checked ? [...j.qc, n] : j.qc.filter((x) => x !== n); bump() }} />{it}</label>)}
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

// api mode: the live screen (components/LiveFleetOps.jsx); otherwise the reference sample
export default function JobCards(props) {
  return USE_API ? <LiveJobCards {...props} /> : <SampleJobCards {...props} />
}
