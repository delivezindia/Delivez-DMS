import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { BUSINESSES, FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { CH_TO_BIZ, NETWORK } from '@/data/network.js'
import { MER } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, PageHead, StatusBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { clientOf } from '@/pages/OrderToDelivery/DeliveryManagement/components/deliveryColumns.jsx'
import { LC, createAwb, lcStage, slaLeft } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { plural } from '@/utils/format.js'
import { NETPLAN, consGroups, consolidate, fulfilType, moWaiting, multiOrigin, splitCandidates, splitOrder } from './services/networkPlan.js'

const FT = ['WMS fulfilment', 'Merchant pickup', 'Multi-origin', 'Split', 'Consolidated']
const BIZ = BUSINESSES.filter((b) => b[0])
const bizName = (o) => (BIZ.find((b) => b[0] === CH_TO_BIZ[o.ch]) || ['', o.ch])[1]

export default function OrderOrchestration({ readOnly }) {
  const { orders, stations } = useNetwork()
  const toast = useToast()
  const [f, setF] = useState({ q: '', biz: '', mer: '', ft: '', sla: '' })
  const set = (k) => (e) => setF((q) => ({ ...q, [k]: e.target.value }))
  const groups = consGroups(orders)
  const inGroup = (o) => groups.find((g) => g.includes(o))
  const splits = splitCandidates(orders)
  const mos = NETPLAN.mo.filter((m) => stations.includes(m.stn))
  const now = Date.now()
  const merchants = [...new Set([...MER, ...NETWORK.orders.filter((o) => o.ch === 'B2B').map((o) => o.cust)])]

  const rows = orders.filter(
    (o) =>
      ['NEW', 'RTD'].includes(o.st) &&
      (!f.q || [o.id, o.ref, o.awb].join(' ').toUpperCase().includes(f.q.toUpperCase())) &&
      (!f.biz || CH_TO_BIZ[o.ch] === f.biz) &&
      (!f.mer || clientOf(o) === f.mer) &&
      (!f.ft || fulfilType(o) === f.ft) &&
      (!f.sla || (f.sla === 'breach' ? o.sla < now : o.sla - now < +f.sla * 3600e3)),
  )

  const doCons = (G, into) => {
    if (!consolidate(G)) return toast('These orders can no longer be consolidated', true)
    toast(into ? `${plural(G.length, 'order')} consolidated into ${G[0].id}` : `${plural(G.length, 'order')} consolidated`)
  }
  const doSplit = (o) => {
    const kids = splitOrder(o)
    toast(kids.length ? `Split into ${kids.join(', ')}` : 'This order can no longer be split', !kids.length)
  }
  const doMulti = () => {
    try {
      const id = multiOrigin(stations)
      toast(id ? `${id} received · two shipments from two warehouses` : 'No delivery station in this scope', !id)
    } catch (e) {
      toast(e.message || 'The order could not be created', true)
    }
  }
  const doCreate = (o) => {
    if (lcStage(o) !== 2) return toast('Validate the order and confirm readiness first (Delivery lifecycle)', true)
    createAwb(o)
    toast(`${o.awb} created · labels ready`)
  }

  return (
    <>
      <PageHead
        title="Order orchestration"
        sub="Splits orders that should travel separately, consolidates orders going to the same customer, and coordinates orders shipped from more than one warehouse."
        actions={!readOnly && <Button onClick={doMulti}>Receive a multi-origin order</Button>}
      />
      <Card title="Orders">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-x-3">
          <Field label="Order ID"><input className={inputCls} placeholder="OMS-… / SO-…" value={f.q} onChange={set('q')} /></Field>
          <Field label="Business"><select className={inputCls} value={f.biz} onChange={set('biz')}><option value="">All</option>{BIZ.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Merchant"><select className={inputCls} value={f.mer} onChange={set('mer')}><option value="">All</option>{merchants.map((m) => <option key={m}>{m}</option>)}</select></Field>
          <Field label="Fulfilment type"><select className={inputCls} value={f.ft} onChange={set('ft')}><option value="">All</option>{FT.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="SLA"><select className={inputCls} value={f.sla} onChange={set('sla')}>{[['', 'Any'], ['12', 'Due within 12 h'], ['24', 'Due within 24 h'], ['breach', 'Breached']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        </div>
        {rows.length ? (
          <Table cols={['Order', 'Business', 'Merchant', 'Fulfilment', 'SLA', 'Stage', '']}>
            {rows.map((o) => {
              const s = slaLeft(o)
              const st = lcStage(o)
              const g = inGroup(o)
              return (
                <tr key={o.id}>
                  <Td><ShipLink o={o} /><br /><small className="text-muted">{o.ref}</small></Td>
                  <Td>{bizName(o)}</Td>
                  <Td>{clientOf(o)}</Td>
                  <Td>{fulfilType(o)}</Td>
                  <Td className={s.late ? 'font-semibold text-accent' : ''}>{s.text}</Td>
                  <Td><small>{st + 1}. {LC[st]?.[0]}</small></Td>
                  <Td>
                    {!readOnly && (
                      <div className="flex gap-1.5">
                        {o.st === 'NEW' && o.items.length > 1 && !o.cons && <Button small onClick={() => doSplit(o)}>Split</Button>}
                        {g && <Button small onClick={() => doCons(g)}>Consolidate</Button>}
                        {o.st === 'NEW' && <Button small variant="primary" title={st === 2 ? undefined : 'Validate and confirm readiness first'} onClick={() => doCreate(o)}>Create shipment</Button>}
                      </div>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>Nothing to show in this scope</Empty>
        )}
        <p className="mt-2 text-[13.5px] text-muted">Create shipment generates the AWB and labels. It works once the order is validated and ready.</p>
      </Card>
      <Card title={`Consolidate · ${groups.length} groups`}>
        {groups.length ? (
          <Table cols={['Customer', 'Orders', 'Station', 'Items#', '']}>
            {groups.map((G) => (
              <tr key={G[0].id}>
                <Td>{G[0].cust}<br /><small className="text-muted">{G[0].phone}</small></Td>
                <Td><span className="flex flex-wrap gap-x-1.5">{G.map((o) => <ShipLink key={o.id} o={o} />)}</span></Td>
                <Td>{STATIONS[G[0].stn].name}</Td>
                <Td num>{G.reduce((a, o) => a + o.items.length, 0)}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => doCons(G, true)}>Consolidate</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Nothing to show in this scope</Empty>
        )}
        <p className="mt-2 text-[13.5px] text-muted">Open orders for the same customer and station become one shipment: one AWB, one delivery.</p>
      </Card>
      <Card title={`Split · ${splits.length} candidates`}>
        {splits.length ? (
          <Table cols={['Order', 'Items', 'Weight#', 'Why', '']}>
            {splits.map((o) => (
              <tr key={o.id}>
                <Td><ShipLink o={o} /></Td>
                <Td>{o.items.map((i, n) => <div key={n}>{i.n}</div>)}</Td>
                <Td num>{o.wt} kg</Td>
                <Td><small>{o.wt > 20 ? 'Heavy order · separate cartons' : 'High-value serialised item ships alone'}</small></Td>
                <Td>{!readOnly && <Button small onClick={() => doSplit(o)}>Split</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Nothing to show in this scope</Empty>
        )}
      </Card>
      <Card title={`Multi-origin orders · ${mos.length}`}>
        {mos.length ? (
          <Table cols={['Order', 'Customer', 'Shipments', 'Delivery', '']}>
            {mos.slice().reverse().map((m) => (
              <tr key={m.id}>
                <Td className="font-mono">{m.id}</Td>
                <Td>{m.cust}<br /><small className="text-muted">{STATIONS[m.stn].name}</small></Td>
                <Td>{m.kids.map((id) => NETWORK.orders.find((o) => o.id === id)).filter(Boolean).map((o) => <div key={o.id} className="mb-0.5"><ShipLink o={o} /> <small className="text-muted">{FCS[o.fc].name}</small> <StatusBadge st={o.st} /></div>)}</Td>
                <Td>{m.tog ? (moWaiting(m) ? <Badge tone="y">Holding until all arrive</Badge> : <Badge tone="g">Deliver together</Badge>) : 'Deliver as they arrive'}</Td>
                <Td>{!readOnly && <Button small onClick={() => { m.tog = m.tog ? 0 : 1; bump() }}>{m.tog ? 'Deliver separately' : 'Deliver together'}</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Nothing to show in this scope</Empty>
        )}
        <p className="mt-2 text-[13.5px] text-muted">Shipments from different warehouses wait at the station so the customer gets one delivery.</p>
      </Card>
    </>
  )
}
