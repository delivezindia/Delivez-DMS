import { useStoreVersion } from '@/data/store.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { LMS } from './services/local.js'
import { St } from './components/shared.jsx'

export default function B2BBoard() {
  useStoreVersion()
  return (
    <>
      <PageHead title="B2B shipment board" sub="Every Delivez Local B2B order with its buyer, order and invoice references." />
      <Card title="Shipments">
        <Table cols={['Shipment', 'Merchant', 'Business buyer', 'Order ref', 'Invoice ref', 'Packages#', 'Status']}>
          {LMS.map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{x.mer}</Td><Td>{x.buyer}</Td><Td className="font-mono text-[13px]">{x.ord}</Td><Td className="font-mono text-[13px]">{x.inv}</Td><Td num>{x.pk}</Td><Td><St s={x.st} /></Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
