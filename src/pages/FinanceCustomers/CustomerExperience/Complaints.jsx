import { useState } from 'react'
import { fo } from '@/data/hub.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { CATS, PRI, TSTEPS, tickets, tkCreate, tkNext, tkOpen, tkSla } from './services/cx.js'
import { say } from './components/shared.jsx'

/* ---------- Complaints ---------- */
export default function Complaints({ readOnly }) {
  useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const [f, setF] = useState({ awb: '', cat: CATS[0], pri: 'P2' })
  const T = tickets().slice().reverse()
  const left = (t) => { const m = Math.round((tkSla(t) - Date.now()) / 6e4); return m < 0 ? `${Math.floor(-m / 60)} h ${-m % 60} min over` : `${Math.floor(m / 60)} h ${m % 60} min left` }
  return (
    <>
      <PageHead title="Complaints" sub="Every complaint with its resolution deadline: P1 in 4 hours, P2 in 24 hours, P3 in 72 hours." />
      <Kpis items={[{ v: T.filter(tkOpen).length, l: 'Open' }, { v: T.filter((t) => tkOpen(t) && Date.now() > tkSla(t)).length, l: 'Past deadline', tone: 'r' }, { v: T.filter((t) => !tkOpen(t)).length, l: 'Resolved or closed' }]} />
      <Card title="Tickets">
        <Table cols={['Ticket', 'Shipment', 'Category', 'Priority', 'Channel', 'Owner', 'Deadline', 'Status', '']}>
          {T.map((t) => {
            const nx = TSTEPS[TSTEPS.indexOf(t.st) + 1]
            const over = tkOpen(t) && Date.now() > tkSla(t)
            return (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}</Td><Td>{fo(t.o) && <AwbLink o={fo(t.o)} />}</Td><Td className="text-[13.5px]">{t.cat}</Td><Td><Badge tone={t.pri === 'P1' ? 'r' : t.pri === 'P2' ? 'y' : 'n'}>{t.pri}</Badge></Td><Td>{t.ch}</Td><Td>{t.own}</Td>
                <Td className={over ? 'font-semibold text-accent' : ''}>{tkOpen(t) ? left(t) : '—'}</Td>
                <Td><Badge tone={tkOpen(t) ? 'y' : 'g'}>{t.st}</Badge></Td>
                <Td>{nx && !readOnly && <Button small onClick={() => tkNext(t, user?.name ?? 'CX agent')}>{nx === 'In progress' ? 'Start' : nx === 'Resolved' ? 'Resolve' : 'Close'}</Button>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      {!readOnly && (
        <Card title="New ticket">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">AWB<input className={`${inputCls} font-mono`} value={f.awb} onChange={(e) => setF({ ...f, awb: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Category<select className={inputCls} value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })}>{CATS.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Priority<select className={inputCls} value={f.pri} onChange={(e) => setF({ ...f, pri: e.target.value })}>{Object.keys(PRI).map((x) => <option key={x}>{x}</option>)}</select></label>
            <Button variant="primary" onClick={() => { const r = tkCreate(f.awb, f.cat, f.pri); say(toast, r); if (r.msg) setF({ ...f, awb: '' }) }}>Create ticket</Button>
          </div>
        </Card>
      )}
    </>
  )
}
