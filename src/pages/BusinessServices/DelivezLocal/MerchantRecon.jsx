import { useStoreVersion } from '@/data/store.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { recon } from './services/local.js'

export default function MerchantRecon() {
  useStoreVersion()
  return (
    <>
      <PageHead title="Merchant reconciliation" sub="Fulfilment, delivery outcomes and finance references per merchant, shared back with Delivez Local." />
      <Card title="Merchants">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Finance references are the settlement IDs sent to Delivez Local for merchant payouts.</p>
        <Table cols={['Merchant', 'Shipments#', 'Delivered#', 'Refused#', 'Open#', 'Finance references']}>
          {recon().map((x) => <tr key={x.m}><Td><b>{x.m}</b></Td><Td num>{x.n}</Td><Td num>{x.d}</Td><Td num className={x.r ? 'font-semibold text-accent' : ''}>{x.r}</Td><Td num>{x.o}</Td><Td className="font-mono text-[13px]">{x.fin.join(', ') || '—'}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
