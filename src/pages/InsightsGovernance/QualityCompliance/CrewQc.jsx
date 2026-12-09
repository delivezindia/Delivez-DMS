import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { QCREW, crewCheck, pctOk, qScore } from './services/quality.js'
import { CheckModal, Ok } from './components/shared.jsx'

/* ---------- Crew QC ---------- */
export default function CrewQc({ readOnly }) {
  const { stations } = useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const [m, setM] = useState(null)
  const R = crew().filter((c) => c.r === 'Rider' && stations.includes(c.stn)).map((c) => [c, qScore(`${c.id}cr`, QCREW.length)])
  return (
    <>
      <PageHead title="Crew QC" sub="Spot checks on uniform, equipment and service standards. Two or more misses, or a skipped OTP, raise a coaching nonconformance." />
      <Kpis items={[{ v: `${R.length ? Math.round(R.reduce((a, [, q]) => a + pctOk(q), 0) / R.length) : 0}%`, l: 'Average score' }, { v: R.filter(([, q]) => q.ok.filter((x) => !x).length >= 2 || !q.ok[6]).length, l: 'Need coaching', tone: 'r' }]} />
      <Card title="Spot checks">
        <Table cols={['Rider', ...QCREW.map((x) => x[0]), 'Score', '']}>
          {R.map(([c, q]) => <tr key={c.id} className={pctOk(q) < 80 || !q.ok[6] ? '[&>td]:bg-[#fdeff0]' : ''}><Td><b>{c.n}</b><br /><small className="text-muted">{STATIONS[c.stn].name} · {fD(q.t)}</small></Td>{q.ok.map((x, i) => <Td key={i}><Ok v={x} /></Td>)}<Td>{pctOk(q)}%</Td><Td>{!readOnly && <Button small onClick={() => setM(c)}>Check now</Button>}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">{QCREW.map((x) => `${x[0]}: ${x[1]}`).join(' · ')}</p>
      </Card>
      {m && <CheckModal title={`Spot check · ${m.n}`} items={QCREW.map((x) => x[1])} onClose={() => setM(null)} onSave={(ok) => { toast(crewCheck(m, ok, user?.name ?? 'QA')); setM(null) }} />}
    </>
  )
}
