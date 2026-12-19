import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { codSignals, secInc } from './services/security.js'
import { say, useBy } from './components/shared.jsx'

/* ---------- COD fraud ---------- */
export default function CodFraud({ readOnly }) {
  const { drs, stations } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const R = codSignals(drs, stations)
  return (
    <>
      <PageHead title="COD fraud detection" sub="Unusual collection and deposit patterns: short hand-ins, delayed deposits, odd cash share and shared UPI IDs." />
      <Kpis items={[{ v: R.length, l: 'Signals' }, { v: R.filter((r) => r[3] === 'High').length, l: 'High severity', tone: 'r' }]} />
      <Card title="Signals">
        <Table empty cols={['Signal', 'Who', 'Detail', 'Severity', '']}>
          {R.map((r, i) => (
            <tr key={i} className={r[3] === 'High' ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td>{r[0]}</Td>
              <Td>{r[1]}</Td>
              <Td><small>{r[2]}</small></Td>
              <Td><Badge tone={r[3] === 'High' ? 'r' : 'y'}>{r[3]}</Badge></Td>
              <Td>{!readOnly && <Button small onClick={() => say(toast, secInc('COD fraud', `${r[1]}: ${r[2]}`, by))}>Investigate</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
