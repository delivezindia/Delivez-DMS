import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT, inr } from '@/utils/format.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { fo } from '@/data/hub.js'
import { IN_UI, OMSET, day0, oeAccept, oeReject, oeSim, omse } from './services/integrations.js'
import { IP, say, useMe } from './components/shared.jsx'

/* ---------- OMS event log ---------- */
const oeTone = (s) => (s === 'Processed' ? 'g' : s === 'Failed' ? 'r' : s === 'Rejected' ? 'n' : 'y')

export default function OmsEventLog({ readOnly }) {
  const { orders, stations } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const ids = new Set(orders.map((o) => o.id))
  const L = omse().filter((e) => !e.o || ids.has(e.o))
  const f = IN_UI.oef
  const sel = L.find((e) => e.id === IN_UI.oes)
  const so = sel?.o && fo(sel.o)
  const n = (s) => L.filter((e) => e.st === s).length
  return (
    <>
      <PageHead
        title="OMS event log"
        sub="Every event received from Delivez OMS: what it was, how long processing took, the outcome and every retry. Test events act on real shipments in this scope."
        actions={!readOnly && (
          <div className="flex gap-2">
            <select className={inputCls} value={IN_UI.oeT} onChange={(e) => { IN_UI.oeT = e.target.value; bump() }}>{OMSET.map((t) => <option key={t[0]}>{t[0]}</option>)}</select>
            <Button variant="yellow" onClick={() => say(toast, oeSim(IN_UI.oeT, orders, stations, by))}>Receive test event</Button>
          </div>
        )}
      />
      <Kpis items={[{ v: L.filter((e) => e.t >= day0()).length, l: 'Events today' }, { v: n('Processed'), l: 'Processed', tone: 'g' }, { v: n('Failed'), l: 'Failed', tone: 'r', to: `${IP}failed-transactions` }, { v: n('Awaiting review'), l: 'Amendments to review', tone: 'y' }, { v: `${Math.round(L.reduce((a, e) => a + e.ms, 0) / Math.max(1, L.length))} ms`, l: 'Average processing' }]} />
      {sel && (
        <Card title={`Event ${sel.id}`}>
          <div className="grid gap-1 text-[14.5px] sm:grid-cols-2">
            <div><b>Type:</b> {sel.ty}</div><div><b>OMS order:</b> {sel.ord}</div>
            <div><b>Received:</b> {fT(sel.t)}</div><div><b>Processing:</b> {sel.ms} ms</div>
            <div><b>Status:</b> <Badge tone={oeTone(sel.st)}>{sel.st}</Badge></div><div><b>Shipment:</b> {so ? <AwbLink o={so} /> : '—'}</div>
            {sel.err && <div className="sm:col-span-2 text-accent"><b>Error:</b> {sel.err}</div>}
            <div className="sm:col-span-2"><b>Retries:</b> {sel.rt.length ? sel.rt.map((r) => `${fT(r.t)} · ${r.r}`).join('  ·  ') : 'No retries'}</div>
            {sel.resp && <div className="sm:col-span-2"><b>DMS response:</b> {sel.resp}</div>}
          </div>
          {sel.rev && (
            <Table cols={['Field', 'Version 1', 'Version 2']}>
              {sel.rev.map(([a, b, c]) => <tr key={a}><Td>{a}</Td><Td>{typeof b === 'number' ? inr(b) : b}</Td><Td className="font-semibold">{typeof c === 'number' ? inr(c) : c}</Td></tr>)}
            </Table>
          )}
          {!readOnly && sel.st === 'Awaiting review' && <div className="mt-2 flex gap-2"><Button variant="primary" onClick={() => say(toast, oeAccept(sel, by))}>Accept amendment</Button><Button variant="red" onClick={() => say(toast, oeReject(sel, by))}>Reject and tell OMS</Button></div>}
          {sel.st === 'Failed' && <p className="mt-2 text-[13.5px]">Retry it from <Link className="font-semibold underline" to={`${IP}failed-transactions`}>Failed transactions</Link>.</p>}
        </Card>
      )}
      <Card title="Event → required DMS response">
        <Table cols={['Integration event', 'DMS response', 'Received#']}>
          {OMSET.map(([t, d]) => <tr key={t}><Td>{t}</Td><Td>{d}</Td><Td num>{L.filter((e) => e.ty === t).length}</Td></tr>)}
        </Table>
      </Card>
      <Segment value={f} onChange={(k) => { IN_UI.oef = k; bump() }} items={[['', 'All'], ['Failed', 'Failed'], ['Awaiting review', 'Awaiting review'], ['Processed', 'Processed'], ['Rejected', 'Rejected']]} />
      <Card title="Events">
        {L.length ? (
          <Table cols={['Event ID', 'Order', 'Type', 'Received', 'Processing#', 'Status', 'Error', 'Retries#']}>
            {L.filter((e) => !f || e.st === f).slice().reverse().slice(0, 40).map((e) => (
              <tr key={e.id} className={e.st === 'Failed' ? 'bg-accent/5' : ''}>
                <Td><button className="font-mono font-semibold underline" onClick={() => { IN_UI.oes = e.id; bump() }}>{e.id}</button></Td>
                <Td>{e.ord}</Td><Td>{e.ty}</Td><Td className="whitespace-nowrap">{fT(e.t)}</Td><Td num>{e.ms} ms</Td>
                <Td><Badge tone={oeTone(e.st)}>{e.st}</Badge></Td><Td className="text-[13px] text-accent">{e.err}</Td><Td num>{e.rt.length}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No OMS events in this scope</Empty>}
      </Card>
    </>
  )
}
