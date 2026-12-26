// OTP log on live data (api mode). Same screen and wording as the reference; every proof of delivery (doorstep and
// station counter) of the last 30 days, with the wrong OTP tries before it (Backend src/dms/services/tracking.js).
import { useEffect, useState } from 'react'
import { trackingApi } from '@/services/dmsApi.js'
import { Card, Kpis, LinkBtn, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'

export function LiveOtp() {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const load = () => { setErr(''); trackingApi.otpLog().then(setD, (e) => setErr(e.message || 'Could not load the OTP log')) }
  useEffect(load, [])
  const pct = d?.total ? Math.round((d.verified / d.total) * 100) : 0
  return (
    <>
      <PageHead title={`${pct}% of deliveries OTP-verified`} sub="Every delivery is closed only with the customer’s one-time code. Wrong attempts before success are logged." />
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <Kpis items={[
        { v: d?.verified ?? 0, l: 'OTP-verified deliveries' },
        { v: d?.multi ?? 0, l: 'Needed more than one try', tone: d?.multi ? 'r' : undefined },
        { v: d?.overrides ?? 0, l: 'Supervisor overrides' },
      ]} />
      <Card title="OTP log">
        <Table cols={['Shipment', 'Received by', 'Tries#', 'Verified at']} empty>
          {(d?.rows || []).map((o, i) => (
            <tr key={`${o.orderId}${i}`}>
              <Td><span className="font-mono">{o.awb || o.orderId}</span>{o.awb && <small className="ml-1 font-mono text-muted">{o.orderId}</small>}{o.place === 'counter' && <><br /><small className="text-muted">Station counter</small></>}</Td>
              <Td>{o.receivedBy} ({o.relation || 'Self'})</Td>
              <Td num className={o.tries > 1 ? 'font-semibold text-accent' : ''}>{o.otp === 'verified' ? o.tries : o.otp === 'not_required' && !o.tries ? '—' : <small className="text-muted">{o.tries ? `${o.tries} wrong · ` : ''}no OTP on order</small>}</Td>
              <Td className="whitespace-nowrap">{o.otp === 'verified' ? fT(o.at) : '—'}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
