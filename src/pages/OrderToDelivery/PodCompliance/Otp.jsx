import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { otpRetry, otpTries } from './services/pod.js'
import { USE_API } from '@/config/env.js'
import { LiveOtp } from './components/LivePod.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function Otp(props) {
  return USE_API ? <LiveOtp {...props} /> : <SampleOtp {...props} />
}

function SampleOtp() {
  const { orders } = useNetwork()
  // Every delivery in scope, in shipment order, as the artifact OTP log.
  const D = orders.filter((o) => o.st === 'DEL' && o.pod)
  const multi = D.filter(otpRetry)

  return (
    <>
      <PageHead title={`${D.length ? 100 : 0}% of deliveries OTP-verified`} sub="Every delivery is closed only with the customer’s one-time code. Wrong attempts before success are logged." />
      <Kpis items={[
        { v: D.length, l: 'OTP-verified deliveries' },
        { v: multi.length, l: 'Needed more than one try', tone: multi.length ? 'r' : undefined },
        { v: 0, l: 'Supervisor overrides' },
      ]} />
      <Card title="OTP log">
        <Table cols={['Shipment', 'Received by', 'Tries#', 'Verified at']} empty>
          {D.map((o) => (
            <tr key={o.id}>
              <Td><AwbLink o={o} /></Td>
              <Td>{o.pod.rcv} ({o.pod.rel})</Td>
              <Td num className={otpRetry(o) ? 'font-semibold text-accent' : ''}>{otpTries(o)}</Td>
              <Td className="whitespace-nowrap">{fT(o.pod.t)}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
