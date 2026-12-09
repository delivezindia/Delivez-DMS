import { useState } from 'react'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, RIDERS } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { ServiceChips } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { DSP, SLOG, closeDRS, createDRS, drsCash, drsPending, inbound, revFail, revNext, sortCode } from './services/dispatch.js'
import { AttemptModal, StationSel, useDsp } from './components/parts.jsx'

const REV_BTN = { 'Pickup scheduled': 'Assign rider', 'Out for pickup': 'Pickup + QC', 'Picked up': 'Ship to FC' }

export default function ManualDispatch({ readOnly }) {
  const { orders, stations, k } = useDsp('ms')
  const toast = useToast()
  const [code, setCode] = useState('')
  const [close, setClose] = useState(null)
  const [cash, setCash] = useState(0)
  const [att, setAtt] = useState(null)
  const [rev, setRev] = useState(null)
  const [qc, setQc] = useState({ a: false, b: false, note: '' })
  if (!k) return <><PageHead title="Manual dispatch" /><Empty>No delivery stations in this scope</Empty></>
  const stn = STATIONS[k]
  const exp = orders.filter((o) => o.stn === k && o.st === 'INB')
  const ready = orders.filter((o) => o.stn === k && o.st === 'DS' && !o.hold)
  DSP.msel = DSP.msel.filter((id) => ready.some((o) => o.id === id))
  if (!RIDERS[k].includes(DSP.mr)) DSP.mr = RIDERS[k][0]
  const runs = NETWORK.drs.filter((d) => d.stn === k).slice().reverse()
  const held = orders.filter((o) => o.stn === k && o.st === 'HOLD')
  const revs = NETWORK.returns.filter((r) => r.stn === k && ['Pickup scheduled', 'Out for pickup', 'Picked up'].includes(r.st))
  const log = SLOG.filter((x) => x[2] === k).slice(-8).reverse()
  const scan = (c) => {
    if (!c.trim()) return
    const r = inbound(c, k)
    SLOG.push([r[0], r[1], k])
    toast(r[1], r[0] === 'er')
    setCode('')
  }
  const mk = () => {
    if (!DSP.msel.length) return toast('Select shipments first', true)
    const n = DSP.msel.length
    const id = createDRS(k, DSP.mr, DSP.msel)
    DSP.msel = []
    bump()
    toast(`${id} issued with ${n} shipments`)
  }
  const closeGo = () => {
    closeDRS(close, +cash)
    toast(close.cash === close.cashExp ? `${close.id} closed, cash matched` : `${close.id} closed with ${inr(close.cashExp - close.cash)} short`, close.cash !== close.cashExp)
    setClose(null)
  }

  return (
    <>
      <PageHead
        title={stn.name}
        sub={`Last-mile station under ${HUBS[stn.city].name}. Inbound scan against the hub shuttle, sort to riders, issue run sheets and reconcile COD at close.`}
        actions={<StationSel stations={stations} k={k} onPick={(v) => Object.assign(DSP, { ms: v, msel: [] })} />}
      />
      <Card title="Inbound scan">
        <p className="mb-2 text-[14px] text-muted">{plural(exp.length, 'shipment')} expected from the hub shuttle.</p>
        {!readOnly && (
          <div className="mb-3 flex flex-wrap gap-2">
            <input className={`${inputCls} max-w-xs font-mono`} placeholder="Scan or type AWB" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan(code)} />
            <Button variant="primary" onClick={() => scan(code)}>Scan</Button>
          </div>
        )}
        {log.length > 0 && <ul className="mb-3 font-mono text-[13px]">{log.map((x, i) => <li key={i} className={x[0] === 'er' ? 'text-accent' : 'text-ok'}>{x[1]}</li>)}</ul>}
        {exp.length ? (
          <>
            <Table cols={['Expected AWB', 'Consignee', '']}>
              {exp.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{o.cust}</Td><Td>{!readOnly && <Button small onClick={() => scan(o.awb)}>Receive</Button>}</Td></tr>)}
            </Table>
            {!readOnly && <Button className="mt-3" onClick={() => { exp.forEach((o) => { const r = inbound(o.awb, k); SLOG.push([r[0], r[1], k]) }); bump() }}>Receive all expected</Button>}
          </>
        ) : <Empty>Nothing pending inbound</Empty>}
      </Card>

      <Card title="Sort & issue run sheet">
        {ready.length ? (
          <>
            <Table cols={['', 'AWB', 'Consignee', 'Bay', 'Service']}>
              {ready.map((o) => (
                <tr key={o.id}>
                  <Td><input type="checkbox" className="size-4" disabled={readOnly || !!o.dapp} checked={DSP.msel.includes(o.id)} onChange={(e) => { DSP.msel = e.target.checked ? [...DSP.msel, o.id] : DSP.msel.filter((x) => x !== o.id); bump() }} /></Td>
                  <Td><AwbLink o={o} />{o.att > 0 && <><br /><small className="font-semibold text-accent">Attempt {o.att + 1}</small></>}</Td>
                  <Td>{o.cust}<br /><small className="text-muted">{o.pin}</small></Td>
                  <Td className="font-mono">{sortCode(o)}</Td>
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

      <Card title="Run sheets (DRS)">
        {runs.length ? (
          <Table cols={['DRS', 'Rider', 'Shipments#', 'Delivered#', 'Failed#', 'Pending#', 'COD cash due#', 'Status', '']}>
            {runs.map((d) => {
              const os = d.ids.map(fo).filter(Boolean)
              const due = d.st === 'Closed' ? d.cashExp : drsCash(d)
              return (
                <tr key={d.id}>
                  <Td className="font-mono">{d.id}<br /><small className="font-sans text-muted">{fT(d.t)}</small></Td>
                  <Td>{d.rider}</Td><Td num>{os.length}</Td><Td num>{os.filter((o) => o.st === 'DEL').length}</Td><Td num>{os.filter((o) => ['NDR', 'RTO'].includes(o.st)).length}</Td>
                  <Td num>{drsPending(d).length}</Td>
                  <Td num>{inr(due)}{d.st === 'Closed' && d.cash !== d.cashExp && <><br /><small className="text-accent">deposited {inr(d.cash)}</small></>}</Td>
                  <Td><Badge tone={d.st === 'Closed' ? 'g' : 'y'}>{d.st}</Badge></Td>
                  <Td>{!readOnly && d.st === 'Open' && <Button small onClick={() => { setClose(d); setCash(drsCash(d)) }}>Close &amp; reconcile</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No run sheets issued yet</Empty>}
      </Card>

      <Card title="Counter pickups">
        {held.length ? (
          <Table cols={['AWB', 'Consignee', 'Held since', '']}>
            {held.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{o.cust}</Td><Td className="whitespace-nowrap">{fT(o.ev.at(-1).t)}</Td><Td>{!readOnly && <Button small onClick={() => setAtt(o)}>Hand over</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>No parcels on the pickup shelf</Empty>}
      </Card>

      <Card title="Reverse pickups">
        {revs.length ? (
          <Table cols={['Return', 'Type', 'Customer', 'Status', '']}>
            {revs.map((r) => (
              <tr key={r.id}>
                <Td className="font-mono">{r.id}</Td><Td>{r.type}</Td><Td>{r.cust}</Td><Td><Badge tone="b">{r.st}</Badge>{r.rider && <><br /><small className="text-muted">{r.rider}</small></>}</Td>
                <Td>{!readOnly && <Button small onClick={() => (r.st === 'Out for pickup' ? (setRev(r), setQc({ a: false, b: false, note: '' })) : (revNext(r), toast(r.st === 'Out for pickup' ? `${r.id} assigned to ${r.rider}` : `${r.id} shipped to ${FCS[r.fc]?.name ?? r.fc}`)))}>{REV_BTN[r.st]}</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No pickups for this station</Empty>}
      </Card>

      {close && (
        <Modal title={`Close ${close.id}`} onClose={() => setClose(null)} footer={<><Button onClick={() => setClose(null)}>Cancel</Button><Button variant="primary" onClick={closeGo}>Close run sheet</Button></>}>
          <dl className="mb-3 grid grid-cols-[150px_1fr] gap-y-1.5 text-[14.5px]">
            <dt className="text-muted">Rider</dt><dd>{close.rider}</dd>
            <dt className="text-muted">Cash COD due</dt><dd><b>{inr(drsCash(close))}</b></dd>
            <dt className="text-muted">Not attempted</dt><dd>{drsPending(close).length ? `${plural(drsPending(close).length, 'shipment')} will move to NDR` : 'None'}</dd>
          </dl>
          <Field label="Cash deposited by rider (₹)"><input type="number" className={inputCls} value={cash} onChange={(e) => setCash(e.target.value)} /></Field>
        </Modal>
      )}
      {att && <AttemptModal o={att} onClose={() => setAtt(null)} toast={toast} />}
      {rev && (
        <Modal title={`Pickup ${rev.id}`} onClose={() => setRev(null)} footer={<><Button variant="red" onClick={() => { revFail(rev); toast(`${rev.id} QC failed`, true); setRev(null) }}>QC failed</Button><Button variant="primary" onClick={() => { if (!qc.a || !qc.b) return toast('All QC checks must pass to accept the item', true); revNext(rev, qc.note); toast(`${rev.id} picked up`); setRev(null) }}>Accept item</Button></>}>
          <p className="mb-3 text-[14px] text-muted">{rev.type} · {rev.cust} · AWB {rev.awb}</p>
          <label className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" checked={qc.a} onChange={(e) => setQc({ ...qc, a: e.target.checked })} />Item matches the order and has all accessories</label>
          <label className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" checked={qc.b} onChange={(e) => setQc({ ...qc, b: e.target.checked })} />No damage, tags and seal intact</label>
          <Field label="QC note"><input className={inputCls} value={qc.note} onChange={(e) => setQc({ ...qc, note: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  )
}
