import { Link } from 'react-router-dom'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { NOWO, nowM, nowRdy } from './services/now.js'
import { St, hm, useNow } from './components/shared.jsx'

/* ---------- Pickup readiness ---------- */
export default function PickupReadiness({ readOnly }) {
  useNow()
  const L = NOWO.filter((o) => ['Preparing', 'Ready', 'Delayed'].includes(o.st)).sort((a, b) => nowRdy(a) - nowRdy(b))
  return (
    <>
      <PageHead title="Pickup readiness" sub="Merchant branch and promised preparation time, so riders arrive as the order is ready." />
      <Card title="Pickups">
          <Table empty cols={['Order', 'Merchant branch', 'Promised ready', 'Status', 'Rider']}>
            {L.map((o) => {
              const late = Date.now() > nowRdy(o)
              const m = Math.round(Math.abs(nowRdy(o) - Date.now()) / 6e4)
              return (
                <tr key={o.id}>
                  <Td className="font-mono">{o.id}</Td><Td>{nowM(o)[0]}<br /><small className="text-muted">{nowM(o)[1]}</small></Td>
                  <Td>{hm(nowRdy(o))}<br /><small className={late ? 'font-semibold text-accent' : 'text-muted'}>{late ? `${m} min late` : `in ${m} min`}</small></Td>
                  <Td><St o={o} /></Td>
                  <Td>{o.rider || (readOnly ? '—' : <Link to="/delivez-now/rider-dispatch" className="font-semibold text-info">Assign</Link>)}</Td>
                </tr>
              )
            })}
          </Table>
      </Card>
    </>
  )
}
