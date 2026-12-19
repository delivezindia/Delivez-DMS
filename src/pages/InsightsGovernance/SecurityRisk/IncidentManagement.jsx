import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Field, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { IS, SI_TYPES, incAll, siNew, siNext } from './services/security.js'
import { say, sevTone, useBy } from './components/shared.jsx'

/* ---------- Incident management ---------- */
const open = (i) => !['Closed', 'Settled'].includes(i.st)
export default function IncidentManagement({ readOnly }) {
  useNetwork()
  const by = useBy()
  const toast = useToast()
  const [f, setF] = useState({ ty: SI_TYPES[0], d: 'Hub side door found unlocked at night shift start', sev: 'Medium' })
  const L = incAll()
  return (
    <>
      <PageHead title="Incident management" sub="All security and safety investigations in one place: theft, tamper, fraud, data access, crew safety and accidents." />
      <Kpis items={[{ v: L.filter(open).length, l: 'Open' }, { v: L.filter((i) => i.sev === 'High' && open(i)).length, l: 'High severity open', tone: 'r' }, { v: L.length, l: 'All incidents' }]} />
      <Card title="Incidents">
        <Table empty cols={['Ref', 'Source', 'Type', 'Detail', 'Severity', 'Owner', 'Status', '']}>
          {L.map((i) => (
            <tr key={i.id}>
              <Td className="font-mono">{i.id}</Td>
              <Td>{i.src}</Td>
              <Td>{i.ty}</Td>
              <Td><small>{i.d}</small></Td>
              <Td><Badge tone={sevTone(i.sev)}>{i.sev}</Badge></Td>
              <Td>{i.own}</Td>
              <Td>{i.st}</Td>
              <Td>{i.x && i.st !== 'Closed' && !readOnly && <Button small onClick={() => say(toast, siNext(i.x, by))}>{IS[IS.indexOf(i.st) + 1]}</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {!readOnly && (
        <Card title="Report a security incident">
          <div className="grid gap-2.5 sm:grid-cols-[1fr_2fr_1fr]">
            <Field label="Type"><select className={inputCls} value={f.ty} onChange={(e) => setF({ ...f, ty: e.target.value })}>{SI_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="What happened"><input className={inputCls} value={f.d} onChange={(e) => setF({ ...f, d: e.target.value })} /></Field>
            <Field label="Severity"><select className={inputCls} value={f.sev} onChange={(e) => setF({ ...f, sev: e.target.value })}>{['Low', 'Medium', 'High'].map((s) => <option key={s}>{s}</option>)}</select></Field>
          </div>
          <Button className="mt-2" variant="primary" onClick={() => say(toast, siNew({ ...f, by }))}>Report</Button>
        </Card>
      )}
    </>
  )
}
