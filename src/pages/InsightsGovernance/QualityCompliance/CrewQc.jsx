import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { QCREW, crewCheck, crewOfScope, pctOk, qScore } from './services/quality.js'
import { Ok, Sub } from './components/shared.jsx'

/* ---------- Crew QC ---------- */
export default function CrewQc({ readOnly }) {
  const { stations } = useNetwork()
  const R = crewOfScope(stations).filter((c) => c.r === 'Rider').map((c) => [c, qScore(`${c.id}cr`, QCREW)])
  const okN = (q) => q.ok.filter(Boolean).length
  return (
    <>
      <PageHead title="Crew QC" sub="Spot checks on uniform, equipment and service standards." />
      <Kpis items={[{ v: `${Math.round((R.reduce((a, [, q]) => a + okN(q), 0) / Math.max(1, R.length * QCREW.length)) * 100)}%`, l: 'Average score' }, { v: R.filter(([, q]) => okN(q) < QCREW.length - 1).length, l: 'Need coaching', tone: 'r' }]} />
      <Card title="Spot checks">
        <Sub>Columns: {QCREW.join(' · ')}</Sub>
        <Table cols={['Rider', ...QCREW.map((x) => x.split(' ')[0]), 'Score', '']} empty>
          {R.map(([c, q]) => { const sc = pctOk(q, QCREW.length); return <tr key={c.id} className={sc < 80 ? '[&>td]:bg-[#fde8ea]' : ''}><Td><b>{c.n}</b><br /><small className="text-muted">{STATIONS[c.stn].name} · {fD(q.t)}</small></Td>{q.ok.map((x, i) => <Td key={i}><Ok v={x} /></Td>)}<Td>{sc}%</Td><Td>{!readOnly && <Button small onClick={() => crewCheck(c)}>Check now</Button>}</Td></tr> })}
        </Table>
      </Card>
    </>
  )
}
