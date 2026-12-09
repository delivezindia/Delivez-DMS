import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { RET_R, RR_UI, assignPickup, createRev, grnAtFc, isForward, pickFail, pickedUp, qcList, shipToFc } from './services/returns.js'
import { RBadge, useRR } from './components/parts.jsx'

export default function ReturnsExchanges({ readOnly }) {
  const { R, orders } = useRR()
  const toast = useToast()
  const [pk, setPk] = useState(null)
  const [ck, setCk] = useState({})
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const eligible = orders.filter((o) => o.st === 'DEL' && isForward(o) && o.ch !== 'B2B' && !NETWORK.returns.some((r) => r.ord === o.id))
  if (!eligible.some((o) => o.id === RR_UI.rvO)) RR_UI.rvO = eligible[0]?.id ?? ''
  const set = (p) => { Object.assign(RR_UI, p); bump() }
  const create = () => {
    const r = createRev(fo(RR_UI.rvO), RR_UI.rvT, RR_UI.rvR)
    toast(`${r.id} created${r.fwd ? ` with new item order ${r.fwd}` : ''}`)
  }
  const openPk = (r) => { setPk(r); setCk({}); setNote(''); setErr('') }
  const ok = () => {
    if (qcList(pk).some((x) => !ck[x])) return setErr('All QC checks must pass to accept the item')
    pickedUp(pk, note, true)
    toast(`${pk.id} picked up`)
    setPk(null)
  }
  const btn = (r) => {
    if (r.st === 'Pickup scheduled') return <Button small onClick={() => { assignPickup(r); toast(`${r.id} assigned to ${r.rider}`) }}>Assign rider</Button>
    if (r.st === 'Out for pickup') return <Button small variant="yellow" onClick={() => openPk(r)}>Pickup + QC</Button>
    if (r.st === 'Picked up') return <Button small onClick={() => shipToFc(r)}>Ship to FC</Button>
    if (r.st === 'In transit to FC') return <Button small onClick={() => { grnAtFc(r); toast(`${r.id} received at FC`) }}>GRN at FC</Button>
    if (r.st === 'Awaiting forward leg' && fo(r.fwd)) return <span className="text-[13px]">New item <AwbLink o={fo(r.fwd)} /></span>
    return null
  }
  const sel = 'min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink'

  return (
    <>
      <PageHead title="Returns, exchanges & replacements" sub="Returns are picked up with a doorstep QC check. Exchanges and replacements ship the new item first; the rider collects the old one in the same visit and checks it before handing over." />
      {!readOnly && (
        <Card title="New request">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-[13.5px] text-muted">Delivered shipment
              <select className={sel} value={RR_UI.rvO} onChange={(e) => set({ rvO: e.target.value })}>{eligible.map((o) => <option key={o.id} value={o.id}>{o.awb} · {o.cust} · {o.item}</option>)}</select>
            </label>
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">Type<select className={sel} value={RR_UI.rvT} onChange={(e) => set({ rvT: e.target.value })}>{['Return', 'Exchange', 'Replacement'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">Reason<select className={sel} value={RR_UI.rvR} onChange={(e) => set({ rvR: e.target.value })}>{RET_R.map((x) => <option key={x}>{x}</option>)}</select></label>
            <Button variant="primary" disabled={!eligible.length} onClick={create}>Create request</Button>
          </div>
        </Card>
      )}
      <Card title="Reverse shipments">
        {R.length ? (
          <Table cols={['Request', 'Type', 'Original', 'Customer', 'Reason', 'Status', '']}>
            {R.slice().reverse().map((r) => (
              <tr key={r.id}>
                <Td className="font-mono">{r.id}<br /><small>{r.rawb}</small></Td><Td>{r.type}</Td>
                <Td>{fo(r.ord) ? <AwbLink o={fo(r.ord)} /> : r.awb}</Td>
                <Td>{r.cust}<br /><small className="text-muted">{STATIONS[r.stn].name}</small></Td>
                <Td>{r.reason}</Td>
                <Td><RBadge st={r.st} />{r.rider && <><br /><small className="text-muted">{r.rider}</small></>}</Td>
                <Td>{!readOnly && btn(r)}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No reverse requests</Empty>}
      </Card>
      {pk && (
        <Modal title={`Pickup ${pk.id} · ${pk.type}`} onClose={() => setPk(null)} footer={<><Button variant="red" onClick={() => { pickFail(pk); toast(`${pk.id} QC failed`, true); setPk(null) }}>QC failed · cancel pickup</Button><Button variant="primary" onClick={ok}>QC passed · picked up</Button></>}>
          <dl className="mb-3 grid grid-cols-[110px_1fr] gap-y-1 text-[14.5px]">
            <dt className="text-muted">Customer</dt><dd>{pk.cust}</dd><dt className="text-muted">Address</dt><dd>{pk.addr}</dd>
            <dt className="text-muted">Reason</dt><dd>{pk.reason}</dd><dt className="text-muted">Rider</dt><dd>{pk.rider}</dd>
          </dl>
          <fieldset className="mb-3"><legend className="mb-1 font-semibold">Doorstep QC</legend>
            {qcList(pk).map((x) => <label key={x} className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" checked={!!ck[x]} onChange={(e) => setCk({ ...ck, [x]: e.target.checked })} />{x}</label>)}
          </fieldset>
          <Field label="Notes for FC"><input className={inputCls} placeholder="Condition notes, photos taken" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          {err && <p className="font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
