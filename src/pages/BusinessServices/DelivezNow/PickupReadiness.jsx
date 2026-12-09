import { Link } from 'react-router-dom'
import { Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { NOWO, NOW_UI, nowM, nowRdy } from './services/now.js'
import { St, hm, mins, useNow } from './components/shared.jsx'

/* ---------- Pickup readiness ---------- */
export default function PickupReadiness() {
  useNow()
  const L = NOWO.filter((o) => ['Preparing', 'Ready', 'Delayed'].includes(o.st)).sort((a, b) => nowRdy(a) - nowRdy(b))
  return (
    <>
      <PageHead title="Pickup readiness" sub="Merchant branch and promised preparation time, so riders arrive as the order is ready." />
      <Card title="Pickups">
        {L.length ? (
          <Table cols={['Order', 'Merchant branch', 'Promised ready', 'Status', 'Rider']}>
            {L.map((o) => {
              const m = mins(nowRdy(o))
              return (
                <tr key={o.id}>
                  <Td className="font-mono">{o.id}</Td><Td>{nowM(o)[0]}<br /><small className="text-muted">{nowM(o)[1]}</small></Td>
                  <Td>{hm(nowRdy(o))}<br /><small className={m < 0 ? 'font-semibold text-accent' : 'text-muted'}>{m < 0 ? `${-m} min late` : `in ${m} min`}</small></Td>
                  <Td><St o={o} /></Td>
                  <Td>{o.rider || <Link to="/delivez-now/rider-dispatch" onClick={() => (NOW_UI.o = o.id)} className="font-semibold text-info">Assign</Link>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>Nothing being prepared</Empty>}
      </Card>
    </>
  )
}
