import { Link } from 'react-router-dom'
import { NETWORK } from '@/data/network.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { outEvents } from '@/pages/System/Integrations/services/integrations.js'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { NT_CH, NT_EV, OUTBOX, ntOn, ntSet } from './services/cx.js'

const P = '/customer-experience/'
const LINKS = [['SMS', 'sms'], ['WhatsApp', 'whatsapp'], ['Email', 'email'], ['Push', 'push-notifications']]

/* ---------- Notification centre ---------- */
export default function CommunicationCentre({ readOnly }) {
  useNetwork()
  // Every status update sent back to OMS, plus the updates sent from customer experience.
  const sent = outEvents(NETWORK.orders).filter((e) => e.sys === 'oms').length + OUTBOX.length
  return (
    <>
      <PageHead title="Notification centre" sub="Which customer messages go out on which channel. Edit message templates in Customer Communications." />
      <Kpis items={[{ v: sent, l: 'Updates sent' }, { v: '98.2%', l: 'SMS delivered' }, { v: '96.7%', l: 'WhatsApp read' }, { v: '41%', l: 'Email opened' }]} />
      <Card title="Event × channel">
        <Table cols={['Event', ...NT_CH]}>
          {NT_EV.map((e) => (
            <tr key={e}>
              <Td><b>{e}</b></Td>
              {NT_CH.map((c) => (
                <Td key={c}>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" disabled={readOnly} checked={ntOn(e, c)} onChange={(x) => ntSet(e, c, x.target.checked)} aria-label={`${e} by ${c}`} />
                    {ntOn(e, c) ? 'On' : 'Off'}
                  </label>
                </Td>
              ))}
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Customers who opt out of a channel are skipped automatically. Hearing-impaired customers get messages instead of calls.</p>
      </Card>
      <Card title="Templates">
        <p>{LINKS.map(([n, k], i) => <span key={k}>{i > 0 && ' · '}<Link to={`${P}${k}`} className="font-semibold text-info hover:underline">{n}</Link></span>)}</p>
      </Card>
    </>
  )
}
