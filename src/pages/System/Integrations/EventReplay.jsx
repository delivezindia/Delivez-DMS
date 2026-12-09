import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Chip, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { IDEM, IN_UI, day0, history, replay, sysN } from './services/integrations.js'
import { IP, say, useMe } from './components/shared.jsx'

/* ---------- Event replay & webhooks ---------- */
export default function EventReplay({ readOnly }) {
  const { orders } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const f = IN_UI.evf
  const all = history(orders)
  const W = all.filter((e) => !f || e.sys === f).slice(0, 60)
  return (
    <>
      <PageHead title="Event replay and webhook history" sub="Every message sent and received, with response code and time. Replay any event to re-send it safely; idempotency keys stop it running twice." />
      <Kpis items={[{ v: all.filter((e) => e.t >= day0()).length, l: 'Messages today' }, { v: all.filter((e) => e.code >= 400).length, l: 'Failed responses', tone: 'r' }, { v: IDEM.length, l: 'Duplicates blocked', to: `${IP}failed-transactions` }]} />
      <Segment value={f} onChange={(k) => { IN_UI.evf = k; bump() }} items={[['', 'All'], ['oms', 'OMS'], ['wms', 'WMS'], ['mer', 'Merchant webhooks']]} />
      <Card title="History">
        {W.length ? (
          <Table cols={['Time', 'System', 'Direction', 'Event', 'Reference', 'Response', 'Time taken', '']}>
            {W.map((e) => (
              <tr key={e.key} className={e.code >= 400 ? 'bg-accent/5' : ''}>
                <Td className="whitespace-nowrap">{fT(e.t)}</Td><Td>{sysN(e.sys)}</Td><Td><Chip>{e.dir}</Chip></Td><Td>{e.ev}</Td>
                <Td className="font-mono text-[13px]">{e.ref}</Td><Td><Badge tone={e.code < 300 ? 'g' : 'r'}>{e.code}</Badge></Td><Td>{e.ms} ms</Td>
                <Td>{!readOnly && <Button small onClick={() => say(toast, replay(e, by))}>{e.code >= 400 ? 'Retry' : 'Replay'}</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No messages</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Outbound messages come from each shipment&apos;s status history, so every module that moves a shipment shows here. Showing the latest 60.</p>
      </Card>
    </>
  )
}
