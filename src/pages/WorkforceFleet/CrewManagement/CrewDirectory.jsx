import { useNavigate } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, PageHead, Table, Td, inputCls } from '@/components/ui'
import { CR_UI, attOf, empId, shiftOf } from './services/crew.js'
import { useCrew } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveCrewDirectory } from './components/LiveCrew.jsx'

/* ---------- Crew directory ---------- */
function SampleCrewDirectory() {
  const { C } = useCrew()
  const nav = useNavigate()
  const q = CR_UI.q.toLowerCase()
  const L = C.filter((c) => !q || c.n.toLowerCase().includes(q) || empId(c).toLowerCase().includes(q))
  const open = (c) => {
    CR_UI.p = c.id
    CR_UI.tab = 'Overview'
    nav('/crew-management/crew-profile')
  }
  return (
    <>
      <PageHead title={`${C.length} employees`} sub="Delivez Crew directory: every rider, sort associate and supervisor on the payroll, with today’s status." />
      <Card>
        <label className="flex max-w-md flex-col gap-1 text-[13.5px] text-muted">Search<input className={inputCls} placeholder="Name or employee ID" value={CR_UI.q} onChange={(e) => { CR_UI.q = e.target.value; bump() }} /></label>
      </Card>
      <Card title="Employees">
        <Table empty cols={['Employee', 'Designation', 'Hub', 'Today', 'Shift', '']}>
          {L.map((c) => {
            const a = attOf(c)
            return (
              <tr key={c.id}>
                <Td><b>{c.n}</b><br /><small className="font-mono text-muted">{empId(c)}</small></Td>
                <Td>{c.r}</Td><Td>{STATIONS[c.stn].name}</Td>
                <Td><Badge tone={a === 'Present' ? 'g' : a === 'Late' ? 'y' : 'r'}>{a}</Badge></Td><Td><small>{shiftOf(c)}</small></Td>
                <Td><Button small onClick={() => open(c)}>Profile</Button></Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveCrew.jsx); otherwise the reference sample
export default function CrewDirectory(props) {
  return USE_API ? <LiveCrewDirectory {...props} /> : <SampleCrewDirectory {...props} />
}
