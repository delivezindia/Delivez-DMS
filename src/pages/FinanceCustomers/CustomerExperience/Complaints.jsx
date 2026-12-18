import { useState } from 'react'
import { fo } from '@/data/hub.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { CATS, PRI, TSTEPS, tickets, tkCreate, tkNext, tkOpen, tkSla } from './services/cx.js'
import { lcAgo } from '@/pages/OrderToDelivery/CourierBags/components/parts.jsx'
import { RED, say, usePriv } from './components/shared.jsx'

/* ---------- Complaint management ---------- */
export default function Complaints({ readOnly }) {
  useNetwork()
  const { by } = usePriv()
  const toast = useToast()
  const [f, setF] = useState({ awb: '', cat: CATS[0], pri: 'P2' })
  const T = tickets().slice().reverse()
  return (
    <>
      <PageHead title="Complaint management" sub="Tickets from every channel, with priority, owner, SLA and resolution." />
      <Kpis items={[{ v: T.filter(tkOpen).length, l: 'Open' }, { v: T.filter((t) => tkOpen(t) && Date.now() > tkSla(t)).length, l: 'Past SLA', tone: 'r' }, { v: T.filter((t) => !tkOpen(t)).length, l: 'Resolved' }]} />
      <Card title="Tickets">
        <Table empty cols={['Ticket', 'Shipment', 'Category', 'Priority', 'Channel', 'Owner', 'SLA', 'Status', '']}>
          {T.map((t) => {
            const nx = TSTEPS[TSTEPS.indexOf(t.st) + 1]
            const over = tkOpen(t) && Date.now() > tkSla(t)
            return (
              <tr key={t.id} className={over ? RED : ''}>
                <Td className="font-mono">{t.id}</Td><Td>{fo(t.o) && <AwbLink o={fo(t.o)} />}</Td><Td>{t.cat}</Td><Td><Badge tone={t.pri === 'P1' ? 'r' : t.pri === 'P2' ? 'y' : 'n'}>{t.pri}</Badge></Td><Td>{t.ch}</Td><Td>{t.own}</Td>
                <Td>{!tkOpen(t) ? '—' : over ? <span className="text-accent">{lcAgo(tkSla(t))} over</span> : `${Math.round((tkSla(t) - Date.now()) / 36e5)} h left`}</Td>
                <Td>{t.st}</Td>
                <Td>{nx && !readOnly && <Button small onClick={() => tkNext(t, by)}>{nx}</Button>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">SLA: P1 4 hours, P2 24 hours, P3 72 hours.</p>
      </Card>
      {!readOnly && (
        <Card title="New ticket">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">AWB<input className={`${inputCls} font-mono`} placeholder="DZ…" value={f.awb} onChange={(e) => setF({ ...f, awb: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Category<select className={inputCls} value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })}>{CATS.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Priority<select className={inputCls} value={f.pri} onChange={(e) => setF({ ...f, pri: e.target.value })}>{Object.keys(PRI).map((x) => <option key={x}>{x}</option>)}</select></label>
            <Button variant="primary" onClick={() => { const r = tkCreate(f.awb, f.cat, f.pri, by); say(toast, r); if (r.msg) setF({ awb: '', cat: CATS[0], pri: 'P2' }) }}>Create ticket</Button>
          </div>
        </Card>
      )}
    </>
  )
}
