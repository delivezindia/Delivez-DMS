import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, RIDERS } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { ServiceChips } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Field, Grid, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { DSP, SLOG, closeDRS, createDRS, drsCash, drsPending, inbound, revFail, revNext, sortCode } from './services/dispatch.js'
import { USE_API } from '@/config/env.js'
import { LiveStation } from './components/LiveLastMile.jsx'
import { AttemptModal, StationSel, qcList, useDsp } from './components/parts.jsx'

const MAX_CASH = 10000000
const REV_BTN = { 'Pickup scheduled': 'Assign rider', 'Out for pickup': 'Pickup + QC', 'Picked up': 'Ship to FC' }

// api mode: live run sheets and POD (same screen and wording); sample mode: the reference screen as it was
export default function ManualDispatch(props) {
  return USE_API ? <LiveStation {...props} /> : <SampleStation {...props} />
}

function SampleStation({ readOnly }) {
  const { orders, stations, drs, k } = useDsp('ms')
  const toast = useToast()
  const [code, setCode] = useState('')
  const [close, setClose] = useState(null)
  const [cash, setCash] = useState(0)
  const [att, setAtt] = useState(null)
  const [rev, setRev] = useState(null)
  const [qc, setQc] = useState({ ck: {}, note: '' })
  const [revErr, setRevErr] = useState('')
  if (!k) return <><PageHead title="Manual dispatch" /><Empty>No delivery stations in this scope</Empty></>
  const stn = STATIONS[k]
  const exp = orders.filter((o) => o.stn === k && o.st === 'INB')
  const ready = orders.filter((o) => o.stn === k && o.st === 'DS')
  DSP.msel = DSP.msel.filter((id) => ready.some((o) => o.id === id))
  if (!RIDERS[k].includes(DSP.mr)) DSP.mr = RIDERS[k][0]
  const runs = drs.filter((d) => d.stn === k).slice().reverse()
  const held = orders.filter((o) => o.stn === k && o.st === 'HOLD')
  const revs = NETWORK.returns.filter((r) => r.stn === k && ['Pickup scheduled', 'Out for pickup', 'Picked up'].includes(r.st))
  const log = SLOG.filter((x) => x[2] === k).slice(-8).reverse()
  // Typed scans only add to the scan log; the Receive button also shows a toast (artifact scan / scan1).
  const scan = (c, tell) => {
    if (!c.trim()) return
    const r = inbound(c, k)
    SLOG.push([r[0], r[1], k])
    if (tell) toast(r[1], r[0] === 'er')
    else setCode('')
  }
  const mk = () => {
    if (!DSP.msel.length) return toast('Select shipments first', true)
    const n = DSP.msel.length
    const id = createDRS(k, DSP.mr, DSP.msel)
    DSP.msel = []
    DSP.mr = RIDERS[k][0]
    bump()
    toast(`${id} issued with ${n} shipments`)
  }
  const closeGo = () => {
    if (String(cash).trim() === '' || !Number.isFinite(+cash)) return toast('Enter the cash deposited by the rider', true)
    if (+cash < 0) return toast('Cash deposited cannot be negative', true)
    if (+cash > MAX_CASH) return toast(`Cash deposited cannot be more than ${inr(MAX_CASH)}`, true)
    closeDRS(close, Math.round(+cash * 100) / 100)
    toast(close.cash === close.cashExp ? `${close.id} closed, cash matched` : close.cash < close.cashExp ? `${close.id} closed with ${inr(close.cashExp - close.cash)} short` : `${close.id} closed with ${inr(close.cash - close.cashExp)} excess`, close.cash !== close.cashExp)
    setClose(null)
  }

  return (
    <>
      <PageHead
        title={stn.name}
        sub={`Last-mile station under ${HUBS[stn.city].name}. Inbound scan against the hub shuttle, sort to riders, issue run sheets and reconcile COD at close.`}
        actions={<StationSel bare full stations={stations} k={k} onPick={(v) => Object.assign(DSP, { ms: v, msel: [] })} />}
      />
      <Grid>
      <Card title="Inbound scan">
        <p className="mb-2 text-[14px] text-muted">{plural(exp.length, 'shipment')} expected from the hub shuttle.</p>
        {!readOnly && (
          <div className="mb-3 flex flex-wrap gap-2">
            <input className={`${inputCls} max-w-xs font-mono`} aria-label="AWB to scan" placeholder="Scan or type AWB" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan(code)} />
            <Button variant="primary" onClick={() => scan(code)}>Scan</Button>
          </div>
        )}
        {log.length > 0 && <ul className="mb-3 font-mono text-[13px]">{log.map((x, i) => <li key={i} className={x[0] === 'er' ? 'text-accent' : 'text-ok'}>{x[1]}</li>)}</ul>}
        {exp.length ? (
          <>
            <Table cols={['Expected AWB', 'Consignee', '']}>
              {exp.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{o.cust}</Td><Td>{!readOnly && <Button small onClick={() => scan(o.awb, true)}>Receive</Button>}</Td></tr>)}
            </Table>
            {!readOnly && <Button className="mt-3" onClick={() => { exp.forEach((o) => { const r = inbound(o.awb, k); SLOG.push([r[0], r[1], k]) }); bump() }}>Receive all expected</Button>}
          </>
        ) : <Empty>Nothing pending inbound</Empty>}
      </Card>

      <Card title="Sort & issue run sheet">
        {ready.length ? (
          <>
            <Table cols={[<input key="all" type="checkbox" className="size-4" aria-label="Select all" disabled={readOnly} checked={ready.length > 0 && ready.every((o) => DSP.msel.includes(o.id))} onChange={(e) => { DSP.msel = e.target.checked ? ready.map((o) => o.id) : []; bump() }} />, 'AWB', 'Consignee', 'Bay', 'Service']}>
              {ready.map((o) => (
                <tr key={o.id}>
                  <Td><input type="checkbox" className="size-4" disabled={readOnly} checked={DSP.msel.includes(o.id)} onChange={(e) => { DSP.msel = e.target.checked ? [...DSP.msel, o.id] : DSP.msel.filter((x) => x !== o.id); bump() }} /></Td>
                  <Td><AwbLink o={o} />{o.att > 0 && <><br /><small className="font-semibold text-accent">Attempt {o.att + 1}</small></>}</Td>
                  <Td>{o.cust}<br /><small className="text-muted">{o.pin}</small></Td>
                  <Td className="font-mono">{sortCode(o).split('· ')[2]}</Td>
                  <Td><ServiceChips o={o} /></Td>
                </tr>
              ))}
            </Table>
            {!readOnly && (
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <Field label="Rider"><select className={inputCls} value={DSP.mr} onChange={(e) => { DSP.mr = e.target.value; bump() }}>{RIDERS[k].map((r) => <option key={r}>{r}</option>)}</select></Field>
                <Button variant="primary" className="mb-2.5" onClick={mk}>Create run sheet for selected</Button>
              </div>
            )}
          </>
        ) : <Empty>No shipments waiting to go out</Empty>}
      </Card>
      </Grid>

      <Card title="Run sheets (DRS)">
        {runs.length ? (
          <Table cols={['DRS', 'Rider', 'Shipments#', 'Delivered#', 'Failed#', 'Pending#', 'COD cash due#', 'Status', '']}>
            {runs.map((d) => {
              const os = d.ids.map(fo).filter(Boolean)
              const due = d.st === 'Closed' ? d.cashExp : drsCash(d)
              const dl = os.filter((o) => o.pod?.drs === d.id).length
              const pd = drsPending(d).length
              return (
                <tr key={d.id}>
                  <Td className="font-mono">{d.id}<br /><small className="font-sans text-muted">{fT(d.t)}</small></Td>
                  <Td>{d.rider}</Td><Td num>{os.length}</Td><Td num>{dl}</Td><Td num>{os.length - dl - pd}</Td>
                  <Td num>{pd}</Td>
                  <Td num>{inr(due)}{d.st === 'Closed' && d.cash !== d.cashExp && <><br /><small className="text-accent">deposited {inr(d.cash)}</small></>}</Td>
                  <Td><Badge tone={d.st === 'Closed' ? 'g' : 'y'}>{d.st}</Badge></Td>
                  <Td className="whitespace-nowrap">{!readOnly && d.st === 'Open' && <Button small onClick={() => { setClose(d); setCash(drsCash(d)) }}>Close &amp; reconcile</Button>} <Link to={`/delivery-management/labels-and-documents?doc=drs&id=${d.id}`} className="font-semibold text-info">DRS</Link></Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No run sheets issued yet</Empty>}
      </Card>

      <Grid>
        <Card title="Counter pickups">
          {held.length ? held.map((o) => (
            <div key={o.id} className="flex items-center justify-between gap-2 border-b border-line py-2 last:border-0">
              <span><AwbLink o={o} /> {o.cust}<br /><small className="text-muted">Held since {fT(o.ev.at(-1).t)}</small></span>
              {!readOnly && <Button small variant="primary" onClick={() => setAtt(o)}>Hand over</Button>}
            </div>
          )) : <Empty>No parcels on the pickup shelf</Empty>}
        </Card>
        <Card title="Reverse pickups">
          {revs.length ? revs.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 border-b border-line py-2 last:border-0">
              <span><b className="font-mono">{r.id}</b> {r.type} · {r.cust}<br /><small className="text-muted">{r.st}{r.rider ? ` · ${r.rider}` : ''}</small></span>
              {!readOnly && <Button small variant={r.st === 'Out for pickup' ? 'primary' : undefined} onClick={() => (r.st === 'Out for pickup' ? (setRev(r), setQc({ ck: {}, note: '' }), setRevErr('')) : (revNext(r), r.st === 'Out for pickup' && toast(`${r.id} assigned to ${r.rider}`)))}>{REV_BTN[r.st]}</Button>}
            </div>
          )) : <Empty>No pickups for this station</Empty>}
        </Card>
      </Grid>

      {close && (
        <Modal title={`Close ${close.id}`} onClose={() => setClose(null)} footer={<><Button onClick={() => setClose(null)}>Cancel</Button><Button variant="primary" onClick={closeGo}>Close run sheet</Button></>}>
          <dl className="mb-3 grid grid-cols-[150px_1fr] gap-y-1.5 text-[14.5px]">
            <dt className="text-muted">Rider</dt><dd>{close.rider}</dd>
            <dt className="text-muted">Cash COD due</dt><dd><b>{inr(drsCash(close))}</b></dd>
            <dt className="text-muted">Not attempted</dt><dd>{drsPending(close).length ? `${plural(drsPending(close).length, 'shipment')} will move to NDR` : 'None'}</dd>
          </dl>
          <Field label="Cash deposited by rider (₹)"><input type="number" min="0" max={MAX_CASH} step="0.01" className={inputCls} value={cash} onChange={(e) => setCash(e.target.value)} /></Field>
        </Modal>
      )}
      {att && <AttemptModal o={att} onClose={() => setAtt(null)} toast={toast} />}
      {rev && (
        <Modal title={`Pickup ${rev.id} · ${rev.type}`} onClose={() => setRev(null)} footer={<><Button variant="red" onClick={() => { revFail(rev); toast(`${rev.id} QC failed`, true); setRev(null) }}>QC failed · cancel pickup</Button><Button variant="primary" onClick={() => { if (qcList(rev).some((q, i) => !qc.ck[i])) return setRevErr('All QC checks must pass to accept the item'); revNext(rev, qc.note); toast(`${rev.id} picked up`); setRev(null) }}>QC passed · picked up</Button></>}>
          <p className="mb-3 text-[14.5px]">{rev.cust} · {rev.addr}, {rev.city}<br /><small className="text-muted">Reason: {rev.reason} · rider {rev.rider}</small></p>
          <fieldset className="mb-3 rounded-lg border border-line px-3 pb-2">
            <legend className="px-1 text-[13.5px] font-semibold">Doorstep QC</legend>
            {qcList(rev).map((q, i) => <label key={q} className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" checked={!!qc.ck[i]} onChange={(e) => setQc({ ...qc, ck: { ...qc.ck, [i]: e.target.checked } })} /><span>{q}</span></label>)}
          </fieldset>
          <Field label="Notes for FC"><input className={inputCls} placeholder="Condition notes, photos taken" value={qc.note} onChange={(e) => setQc({ ...qc, note: e.target.value })} /></Field>
          {revErr && <p className="mt-2 text-[14px] font-semibold text-accent">{revErr}</p>}
        </Modal>
      )}
    </>
  )
}
