import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Kpis, Table, Td } from '@/components/ui'
import { MER, day0, history, merOf } from './services/integrations.js'
import { Adapter, FailNote, IP, ago } from './components/shared.jsx'

/* ---------- Merchant systems ---------- */
export default function MerchantIntegration({ readOnly }) {
  const { orders } = useNetwork()
  const H = history(orders).filter((e) => e.sys === 'mer')
  return (
    <Adapter k="mer" title="Merchant systems" sub="D2C merchants book shipments by API and receive status webhooks for out for delivery, failed, delivered and returning." readOnly={readOnly}>
      <Kpis items={[{ v: H.filter((e) => e.t >= day0()).length, l: 'Webhooks sent today' }, { v: H.filter((e) => e.code >= 400).length, l: 'Failed webhooks', tone: 'r', to: `${IP}failed-transactions` }, { v: orders.filter((o) => o.ch === 'D2C').length, l: 'D2C shipments in scope' }]} />
      <FailNote k="mer" />
      <Card title="Merchants">
        <Table cols={['Merchant', 'Shipments#', 'Webhooks sent#', 'Failed#', 'Last webhook']}>
          {MER.map((m) => {
            const L = H.filter((e) => e.mer === m)
            return <tr key={m}><Td>{m}</Td><Td num>{orders.filter((o) => o.ch === 'D2C' && merOf(o) === m).length}</Td><Td num>{L.length}</Td><Td num className={L.some((e) => e.code >= 400) ? 'font-semibold text-accent' : ''}>{L.filter((e) => e.code >= 400).length}</Td><Td>{L.length ? ago(L[0].t) : '—'}</Td></tr>
          })}
        </Table>
      </Card>
    </Adapter>
  )
}
