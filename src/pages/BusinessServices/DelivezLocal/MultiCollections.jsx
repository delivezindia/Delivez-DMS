import { useStoreVersion } from '@/data/store.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { collectionRoutes } from './services/local.js'

export default function MultiCollections() {
  useStoreVersion()
  const R = collectionRoutes()
  return (
    <>
      <PageHead title="Multi-merchant collections" sub="Compatible pickup routes that collect from several merchants in one run." />
      <Card title="Routes">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Merchants in the same branch area are grouped; packing merchants are visited last.</p>
          <Table empty cols={['Route', 'Stops#', 'Merchants', 'Packages#', 'Distance#']}>
            {R.map((r) => <tr key={r.id}><Td className="font-mono">{r.id}</Td><Td num>{r.L.length}</Td><Td><small>{r.L.map((x) => `${x.mer}${x.rdy ? '' : ' (packing)'}`).join(' → ')}</small></Td><Td num>{r.pk}</Td><Td num>{r.km} km</Td></tr>)}
          </Table>
      </Card>
    </>
  )
}
