import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { fo } from '@/data/hub.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { IN_UI, OMSET, day0, oeAcc, oeRej, oeRetry, oeSim, omse } from './services/integrations.js'
import { Cap, Mono, od, say, useMe } from './components/shared.jsx'

/* ---------- OMS event log ---------- */
const oeBd = (st) => <Badge tone={st === 'Processed' ? 'g' : st === 'Failed' ? 'r' : 'y'}>{st}</Badge>
const Kv = ({ rows }) => (
  <dl className="grid grid-cols-[minmax(110px,auto)_1fr] gap-x-4 gap-y-1.5 text-[14.5px]">
    {rows.map(([k, v]) => [<dt key={`${k}t`} className="text-muted">{k}</dt>, <dd key={`${k}d`} className="min-w-0 break-words">{v}</dd>])}
  </dl>
)

export default function OmsEventLog({ readOnly }) {
  const { orders, stations } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const L = omse(orders)
  const f = IN_UI.oef
  const sel = L.find((e) => e.id === IN_UI.oes)
  const so = sel?.sh && fo(sel.sh)
  const sim = () => {
    const r = oeSim(IN_UI.oeT, orders, stations)
    toast(r.msg, r.err)
  }
  return (
    <>
      <PageHead
        title="OMS event log"
        sub="Every event received from Delivez OMS: what it was, how long processing took, the payload reference, the outcome and every retry."
        actions={!readOnly && (
          <div className="flex flex-wrap gap-2">
            <select aria-label="Event type" className={`${inputCls} w-auto`} value={IN_UI.oeT} onChange={(e) => { IN_UI.oeT = e.target.value; bump() }}>{OMSET.map((t) => <option key={t[0]}>{t[0]}</option>)}</select>
            <Button variant="yellow" onClick={sim}>Receive test event</Button>
          </div>
        )}
      />
      <Kpis items={[{ v: L.filter((e) => e.t > day0()).length, l: 'Events today' }, { v: L.filter((e) => e.st === 'Processed').length, l: 'Processed', tone: 'g' }, { v: L.filter((e) => e.st === 'Failed').length, l: 'Failed', tone: 'r' }, { v: L.filter((e) => e.st === 'Awaiting review').length, l: 'Amendments to review', tone: 'y' }, { v: `${Math.round(L.reduce((a, e) => a + e.ms, 0) / Math.max(1, L.length))} ms`, l: 'Average processing' }]} />
      <Card title="Event → required DMS response">
        <Table cols={['Integration event', 'DMS response', 'Received#']}>
          {OMSET.map(([t, r]) => <tr key={t}><Td>{t}</Td><Td>{r}</Td><Td num>{L.filter((e) => e.ty === t).length}</Td></tr>)}
        </Table>
      </Card>
      {sel && (
        <Card title={`Event ${sel.id}`}>
          <Kv rows={[['Event ID', <Mono key="i">{sel.id}</Mono>], ['OMS order', sel.ord], ['Event type', sel.ty], ['Received', fT(sel.t)], ['Processing time', `${sel.ms} ms`], ['Payload reference', <Mono key="p">{sel.pl}</Mono>], ['Status', oeBd(sel.st)], ['Shipment', so ? <AwbLink o={so} /> : '—'], ['Error', sel.err ? <span className="font-semibold text-accent">{sel.err}</span> : '—'], ['Retry history', sel.rt.length ? sel.rt.map((r, i) => <span key={i} className="block">{fT(r.t)} · {r.r}</span>) : 'No retries']]} />
          {sel.rev && (
            <>
              <h3 className="mb-1.5 mt-3.5 font-display text-[16px] font-bold">Version comparison</h3>
              <Table cols={['Field', `Version ${sel.rev.v1}`, `Version ${sel.rev.v1 + 1}`]}>
                {sel.rev.d.map(([k, a, b]) => <tr key={k}><Td>{k}</Td><Td>{a}</Td><Td className="font-semibold">{b}</Td></tr>)}
              </Table>
              {!readOnly && sel.st === 'Awaiting review' && <div className="mt-2 flex flex-wrap gap-2"><Button small variant="primary" onClick={() => oeAcc(sel, by)}>Accept amendment</Button><Button small onClick={() => oeRej(sel, by)}>Reject and tell OMS</Button></div>}
            </>
          )}
          {!readOnly && sel.st === 'Failed' && <Button small variant="yellow" className="mt-2" onClick={() => say(toast, oeRetry(sel))}>Retry now</Button>}
          {sel.resp && <Cap>{sel.resp}</Cap>}
        </Card>
      )}
      <Card title="Events">
        <Segment value={f} onChange={(k) => { IN_UI.oef = k; bump() }} items={['', 'Failed', 'Retrying', 'Awaiting review', 'Processed'].map((k) => [k, k || 'All'])} />
        <Table empty cols={['Event ID', 'Order', 'Type', 'Received', 'Processing#', 'Payload', 'Status', 'Shipment', 'Error', 'Retries#']}>
          {L.filter((e) => !f || e.st === f).slice().reverse().slice(0, 40).map((e) => (
            <tr key={e.id + e.t} className={od(e.st === 'Failed')}>
              <Td><button className="font-mono text-[13px] font-semibold text-info hover:underline" onClick={() => { IN_UI.oes = e.id; bump(); window.scrollTo(0, 0) }}>{e.id}</button></Td>
              <Td><Mono>{e.ord}</Mono></Td><Td>{e.ty}</Td><Td className="whitespace-nowrap">{fT(e.t)}</Td><Td num>{e.ms} ms</Td>
              <Td><Mono className="text-[12px]">{e.pl.split('/').pop()}</Mono></Td><Td>{oeBd(e.st)}</Td>
              <Td>{e.sh ? <Mono>{e.sh}</Mono> : '—'}</Td><Td className="text-[13px]">{e.err || '—'}</Td><Td num>{e.rt.length}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
