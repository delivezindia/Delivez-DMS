import { Badge, Button, Card, Table, Td, useToast } from '@/components/ui'
import { GOVC, availNow, go } from './services/go.js'
import { GoHead, GoSum, useGo } from './components/parts.jsx'
import { say } from './components/shared.jsx'

/* ---------- Vehicle matching ---------- */
export default function VehicleMatching({ readOnly }) {
  const { b } = useGo()
  const toast = useToast()
  return (
    <>
      <GoHead title="Vehicle matching" sub="Two-wheelers, electric loaders, cargo three-wheelers and trucks up to 20 ft, matched to payload." b={b} />
      <GoSum b={b} />
      <Card title="Categories">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Smallest category that fits is the cheapest; switch only before allocation.</p>
        <Table cols={['Category', 'Payload#', 'Volume#', 'Fits this booking', 'Available now#', '']}>
          {GOVC.map((v) => {
            const fits = b.kg <= v[2]
            const cur = v[0] === b.vc
            return (
              <tr key={v[0]} className={cur ? '[&>td]:bg-brand/10' : ''}>
                <Td>{v[1]}</Td><Td num>{v[2]} kg</Td><Td num>{v[3]} m³</Td>
                <Td>{fits ? <span className="font-semibold text-ok">Yes</span> : <span className="font-semibold text-accent">No, {b.kg - v[2]} kg over</span>}</Td>
                <Td num>{availNow(v[0])}</Td>
                <Td>{cur ? <Badge tone="b">Selected</Badge> : fits && b.st === 'Requested' && !readOnly && <Button small onClick={() => say(toast, go.category(b, v[0]))}>Use this</Button>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
