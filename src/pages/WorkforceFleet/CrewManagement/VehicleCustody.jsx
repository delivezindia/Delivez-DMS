import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { custodyFleet, hm, vcIssue, vcOf, vcReturn } from './services/crew.js'
import { useCrew } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveVehicleCustody } from './components/LiveCrewCare.jsx'

/* ---------- Vehicle custody ---------- */
function SampleVehicleCustody({ readOnly }) {
  const { stations } = useCrew()
  const toast = useToast()
  const F = custodyFleet(stations).map((f) => ({ f, v: vcOf(f) }))
  return (
    <>
      <PageHead title="Vehicle custody" sub="Company vehicles issued to crew at the start of a shift and returned at the end, with odometer, charge or fuel and condition both ways." />
      <Kpis items={[
        { v: F.filter((x) => x.v && !x.v.back).length, l: 'With crew now' }, { v: F.filter((x) => x.v?.back).length, l: 'Returned today' },
        { v: F.filter((x) => !x.v).length, l: 'In yard' }, { v: F.filter((x) => x.v?.back && x.v.back.cond !== 'OK').length, l: 'Returned with damage', tone: 'r' },
      ]} />
      <Card title="Today">
        <Table cols={['Vehicle', 'Type', 'Issued to', 'Issued', 'Returned', 'Km#', '']}>
          {F.map(({ f, v }) => (
            <tr key={f.id} className={v?.back && v.back.cond !== 'OK' ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td className="font-mono"><b>{f.id}</b></Td><Td>{f.t}</Td><Td>{v?.who ?? '—'}</Td>
              <Td className="text-[13px]">{v ? `${hm(v.out.t)} · ${v.out.odo.toLocaleString('en-IN')} km · ${v.out.lvl}%` : '—'}</Td>
              <Td className="text-[13px]">{v ? (v.back ? <>{hm(v.back.t)} · {v.back.lvl}% · {v.back.cond}</> : <Badge tone="y">With crew</Badge>) : '—'}</Td>
              <Td num>{v?.back ? v.back.odo - v.out.odo : '—'}</Td>
              <Td>{!v ? (f.st !== 'Active' ? <Badge tone="r">{f.st === 'Maintenance' ? 'In workshop' : f.st}</Badge> : !readOnly && <Button small variant="primary" onClick={() => toast(vcIssue(f))}>Issue</Button>) : !readOnly && !v.back && <Button small onClick={() => toast(vcReturn(f))}>Return</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}

export default function VehicleCustody(props) {
  return USE_API ? <LiveVehicleCustody {...props} /> : <SampleVehicleCustody {...props} />
}
