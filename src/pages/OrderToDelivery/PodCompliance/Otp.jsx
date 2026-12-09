import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { otpTries } from './services/pod.js'

export default function Otp() {
  const { orders } = useNetwork()
  const D = orders.filter((o) => o.st === 'DEL' && o.pod).sort((a, b) => b.pod.t - a.pod.t)
  const multi = D.filter((o) => otpTries(o) > 1)

  return (
    <>
      <PageHead title={`${D.length ? 100 : 0}% of deliveries OTP-verified`} sub="Every delivery is closed only with the customer’s one-time code. Wrong attempts before success are logged." />
      <Kpis items={[
        { v: D.length, l: 'OTP-verified deliveries' },
        { v: multi.length, l: 'Needed more than one try', tone: multi.length ? 'r' : undefined },
        { v: 0, l: 'Supervisor overrides' },
      ]} />
      <Card title="OTP log">
        {D.length ? (
          <Table cols={['Shipment', 'Received by', 'Tries#', 'Verified at']}>
            {D.map((o) => (
              <tr key={o.id}>
                <Td><AwbLink o={o} /></Td>
                <Td>{o.pod.rcv ?? o.cust}{o.pod.rel ? ` (${o.pod.rel})` : ''}</Td>
                <Td num className={otpTries(o) > 1 ? 'font-semibold text-accent' : ''}>{otpTries(o)}</Td>
                <Td className="whitespace-nowrap">{fT(o.pod.t)}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No deliveries yet</Empty>}
      </Card>
    </>
  )
}
