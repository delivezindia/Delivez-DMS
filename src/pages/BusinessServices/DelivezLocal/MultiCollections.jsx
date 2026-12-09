import { useStoreVersion } from '@/data/store.js'
import { Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { collectionRoutes } from './services/local.js'

export default function MultiCollections() {
  useStoreVersion()
  const R = collectionRoutes()
  return (
    <>
      <PageHead title="Multi-merchant collections" sub="Compatible pickup routes that collect from several merchants in one run." />
      <Card title="Routes">
        {R.length ? (
          <Table cols={['Route', 'Stops#', 'Merchants', 'Packages#', 'Distance#']}>
            {R.map((r) => <tr key={r.id}><Td className="font-mono">{r.id}<br /><small className="font-sans text-muted">{r.br}</small></Td><Td num>{r.L.length}</Td><Td>{r.L.map((x) => `${x.mer}${x.rdy ? '' : ' (packing)'}`).join(' → ')}</Td><Td num>{r.pk}</Td><Td num>{r.km} km</Td></tr>)}
          </Table>
        ) : <Empty>No pickups to route</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Merchants in the same branch area are grouped; packing merchants are visited last.</p>
      </Card>
    </>
  )
}
