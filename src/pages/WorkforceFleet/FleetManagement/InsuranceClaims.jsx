import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, inr } from '@/utils/format.js'
import { accidents, clmNext, clmSt, CS, daysTo, insRenew, pol } from './services/fleet.js'
import { ClassTabs, useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveInsuranceClaims } from './components/LiveFleetRecords.jsx'

/* ---------- Insurance ---------- */
function SampleInsuranceClaims({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const A = accidents()
  const P = V.slice().sort((a, b) => daysTo(a.ins) - daysTo(b.ins)).slice(0, 60)
  return (
    <>
      <PageHead title="Insurance management" sub="Policy coverage and renewal for every vehicle, and the claims raised from accidents." />
      <ClassTabs />
      <Kpis items={[{ v: V.filter((f) => daysTo(f.ins) < 0).length, l: 'Expired', tone: 'r' }, { v: V.filter((f) => daysTo(f.ins) >= 0 && daysTo(f.ins) < 30).length, l: 'Renew in 30 days' }, { v: inr(V.reduce((a, f) => a + pol(f).prem, 0)), l: 'Annual premium' }, { v: A.filter((a) => clmSt(a) !== 'Settled').length, l: 'Open claims' }]} />
      <Card title="Claims">
          <Table empty cols={['Claim', 'Accident', 'Vehicle', 'Estimate#', 'Status', '']}>
            {A.map((a) => {
              const nx = CS[CS.indexOf(clmSt(a)) + 1]
              return <tr key={a.id}><Td className="font-mono">{a.claim}</Td><Td className="font-mono">{a.id}</Td><Td className="font-mono text-[13px]">{a.veh}</Td><Td num>{inr(a.est)}</Td><Td><Badge tone={clmSt(a) === 'Settled' ? 'g' : 'y'}>{clmSt(a)}</Badge></Td><Td>{nx && !readOnly && <Button small onClick={() => clmNext(a)}>{nx}</Button>}</Td></tr>
            })}
          </Table>
      </Card>
      <Card title="Policies">
        <Table cols={['Vehicle', 'Insurer', 'Policy', 'Cover', 'IDV#', 'Premium#', 'Expires', '']} empty>
          {P.map((f) => {
            const p = pol(f)
            const d = daysTo(f.ins)
            return (
              <tr key={f.id} className={d < 0 ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono text-[13px]">{f.id}<br /><small className="font-sans text-muted">{f.t}</small></Td><Td>{p.ins}</Td><Td className="font-mono"><small>{p.no}</small></Td><Td>{p.ty}</Td><Td num>{inr(p.idv)}</Td><Td num>{inr(p.prem)}</Td>
                <Td className={d < 0 ? 'font-semibold text-accent' : d < 30 ? 'font-semibold text-[#b06000]' : ''}>{fD(f.ins)}{d < 0 ? ' · expired' : d < 30 ? ` · ${d} d` : ''}</Td>
                <Td>{d < 30 && !readOnly && <Button small onClick={() => toast(insRenew(f))}>Renew</Button>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveFleetRecords.jsx); otherwise the reference sample
export default function InsuranceClaims(props) {
  return USE_API ? <LiveInsuranceClaims {...props} /> : <SampleInsuranceClaims {...props} />
}
