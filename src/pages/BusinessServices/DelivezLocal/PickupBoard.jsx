import { useStoreVersion } from '@/data/store.js'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { LMS, lm } from './services/local.js'
import { say } from './components/shared.jsx'

export default function PickupBoard({ readOnly }) {
  useStoreVersion()
  const toast = useToast()
  const L = LMS.filter((x) => ['Awaiting pickup', 'Ready for pickup'].includes(x.st))
  return (
    <>
      <PageHead title="Merchant pickup board" sub="Delivez Local merchants and branches with orders to collect. Delivez Local runs merchant registration and the B2B marketplace; the DMS executes the logistics." />
      <Card title="Pickups">
          <Table empty cols={['Shipment', 'Merchant', 'Branch', 'Packages#', 'Readiness', '']}>
            {L.map((x) => (
              <tr key={x.id}>
                <Td className="font-mono">{x.id}</Td><Td><b>{x.mer}</b></Td><Td>{x.br}</Td><Td num>{x.pk}</Td>
                <Td>{x.rdy ? <Badge tone="g">Ready</Badge> : <Badge tone="y">Packing</Badge>}</Td>
                <Td>{!readOnly && x.rdy && <Button small variant="primary" onClick={() => say(toast, lm.pick(x))}>Mark picked</Button>}</Td>
              </tr>
            ))}
          </Table>
      </Card>
    </>
  )
}
