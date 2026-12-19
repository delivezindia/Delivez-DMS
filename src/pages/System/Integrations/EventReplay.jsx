import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { IN_UI, evReplay, sysN, webhooks } from './services/integrations.js'
import { Mono, od, say, useMe } from './components/shared.jsx'

/* ---------- Event replay and webhook history ---------- */
export default function EventReplay({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const f = IN_UI.evf
  const W = webhooks().slice(0, 50).filter((w) => !f || w.sys === f)
  return (
    <>
      <PageHead title="Event replay and webhook history" sub="Every message sent and received, with response code and time. Replay any event to re-send it safely; idempotency keys stop it running twice." />
      <Segment value={f} onChange={(k) => { IN_UI.evf = k; bump() }} items={[['', 'All'], ['oms', 'OMS'], ['wms', 'WMS'], ['mer', 'Merchant webhooks']]} />
      <Card title="History">
        <Table empty cols={['Time', 'System', 'Direction', 'Event', 'Reference', 'Response', 'Time taken', '']}>
          {W.map((w, i) => (
            <tr key={`${w.t}${w.ref}${w.ev}${i}`} className={od(w.code >= 400)}>
              <Td className="whitespace-nowrap">{fT(w.t)}</Td><Td>{sysN(w.sys)}</Td><Td>{w.dir}</Td><Td>{w.ev}</Td>
              <Td><Mono>{w.ref}</Mono></Td><Td><Badge tone={w.code < 300 ? 'g' : 'r'}>{w.code}</Badge></Td><Td className="whitespace-nowrap">{w.ms} ms</Td>
              <Td>{!readOnly && <Button small onClick={() => say(toast, evReplay(w, by))}>Replay</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
