import { DATE_RANGES, STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { qPass, qReport } from './services/quality.js'
import { Sub } from './components/shared.jsx'

/* ---------- Quality performance report ---------- */
export default function QualityReports() {
  const { scope, stations } = useNetwork()
  const R = qReport(scope.rng, stations)
  return (
    <>
      <PageHead title="Quality performance report" sub="Quality indicators by hub for the selected date range." />
      <Card title="By hub">
        <Sub>Overall quality pass rate {qPass(scope.rng)}% · {DATE_RANGES.find((r) => r[0] === scope.rng)?.[1]}.</Sub>
        <Table cols={['Hub', 'Delivered#', 'Damage or loss per 1,000#', 'POD compliance', 'Complaints per 1,000#', 'Last audit', 'Open CAPA#']} empty>
          {R.map((r) => <tr key={r.k}><Td>{STATIONS[r.k].name}</Td><Td num>{r.n}</Td><Td num>{r.dm}</Td><Td>{r.pod}</Td><Td num>{r.cp}</Td><Td>{r.au}</Td><Td num>{r.capa}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
