import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Card, Empty, PageHead, Table, Td, inputCls } from '@/components/ui'
import { CR_UI, ROLE_LABEL, attOf, attTone, empId, shiftOf } from './services/crew.js'
import { CrewLink, useCrew } from './components/parts.jsx'

/* ---------- Crew directory ---------- */
export default function CrewDirectory() {
  const { C } = useCrew()
  const q = CR_UI.q.trim().toLowerCase()
  const L = C.filter((c) => !q || c.n.toLowerCase().includes(q) || empId(c).toLowerCase().includes(q))
  return (
    <>
      <PageHead title={`${C.length} employees`} sub="Delivez Crew directory: every rider, sort associate and supervisor on the payroll, with today’s status." />
      <Card>
        <label className="flex max-w-md flex-col gap-1 text-[13.5px] text-muted">Search<input className={inputCls} placeholder="Name or employee ID" value={CR_UI.q} onChange={(e) => { CR_UI.q = e.target.value; bump() }} /></label>
      </Card>
      <Card title="Employees">
        {L.length ? (
          <Table cols={['Employee', 'Designation', 'Hub', 'Today', 'Shift']}>
            {L.map((c) => (
              <tr key={c.id}>
                <Td><CrewLink c={c} /><br /><small className="font-mono text-muted">{empId(c)}</small></Td>
                <Td>{ROLE_LABEL[c.r]}</Td><Td>{STATIONS[c.stn].name}</Td>
                <Td><Badge tone={attTone(attOf(c))}>{attOf(c)}</Badge></Td><Td>{shiftOf(c)}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No employee matches “{CR_UI.q}”</Empty>}
      </Card>
    </>
  )
}
