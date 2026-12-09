import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { IS, SEC_UI, SI_OWN, SI_TYPES, incAll, siNew, siNext, siOwn } from './services/security.js'
import { say, sevTone, useMe } from './components/shared.jsx'

/* ---------- Incident management ---------- */
export default function IncidentManagement({ readOnly }) {
  const { stations } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const [f, setF] = useState({ ty: SI_TYPES[0], d: '', sev: 'Medium' })
  const all = incAll(stations)
  const L = all.filter((i) => SEC_UI.incF === 'all' || i.open)
  return (
    <>
      <PageHead title="Incident management" sub="All security and safety investigations in one place: theft, tamper, fraud, data access, crew safety, bag cases and vehicle accidents." />
      <Kpis items={[{ v: all.filter((i) => i.open).length, l: 'Open' }, { v: all.filter((i) => i.open && i.sev === 'High').length, l: 'High severity open', tone: 'r' }, { v: all.length, l: 'All incidents' }]} />
      <Segment value={SEC_UI.incF} onChange={(k) => { SEC_UI.incF = k; bump() }} items={[['open', 'Open'], ['all', 'All']]} />
      <Card title="Incidents">
        {L.length ? (
          <Table cols={['Ref', 'Source', 'Type', 'Detail', 'Severity', 'Owner', 'Status', '']}>
            {L.map((i) => {
              const nx = i.x && IS[IS.indexOf(i.st) + 1]
              return (
                <tr key={i.id}>
                  <Td className="font-mono">{i.id}</Td>
                  <Td>{i.src}</Td>
                  <Td>{i.ty}</Td>
                  <Td className="text-[13.5px]">{i.d}<br /><small className="text-muted">{fT(i.t)}</small></Td>
                  <Td><Badge tone={sevTone(i.sev)}>{i.sev}</Badge></Td>
                  <Td>{i.x && !readOnly && i.open ? <select className={inputCls} value={i.own} onChange={(e) => siOwn(i.x, e.target.value, by)}>{SI_OWN.map((o) => <option key={o}>{o}</option>)}</select> : i.own}</Td>
                  <Td><Badge tone={i.open ? 'y' : 'g'}>{i.st}</Badge></Td>
                  <Td>{i.x ? nx && !readOnly && <Button small onClick={() => say(toast, siNext(i.x, by))}>{nx === 'Closed' ? 'Close' : `Move to ${nx.toLowerCase()}`}</Button> : <Link className="font-semibold underline" to={i.to}>Open in {i.src}</Link>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No open incidents</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Security incidents are worked here. Crew safety, bag cases and accidents are read from their own modules and progressed there.</p>
      </Card>
      {!readOnly && (
        <Card title="Report a security incident">
          <div className="grid gap-2.5 sm:grid-cols-[1fr_2fr_1fr_auto] sm:items-end">
            <Field label="Type"><select className={inputCls} value={f.ty} onChange={(e) => setF({ ...f, ty: e.target.value })}>{SI_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="What happened"><input className={inputCls} placeholder="e.g. Hub side door found unlocked at night shift start" value={f.d} onChange={(e) => setF({ ...f, d: e.target.value })} /></Field>
            <Field label="Severity"><select className={inputCls} value={f.sev} onChange={(e) => setF({ ...f, sev: e.target.value })}>{['Low', 'Medium', 'High'].map((s) => <option key={s}>{s}</option>)}</select></Field>
            <Button variant="primary" onClick={() => { const r = siNew({ ...f, by }); say(toast, r); if (!r.err) setF({ ...f, d: '' }) }}>Report</Button>
          </div>
        </Card>
      )}
    </>
  )
}
