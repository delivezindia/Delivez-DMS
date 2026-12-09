import { useStoreVersion } from '@/data/store.js'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { bulkGroups, lm } from './services/local.js'
import { say } from './components/shared.jsx'

export default function BulkDispatch({ readOnly }) {
  useStoreVersion()
  const toast = useToast()
  const G = bulkGroups()
  return (
    <>
      <PageHead title="Bulk dispatch" sub="Consolidate picked shipments going to the same area into one vehicle within its capacity." />
      <Card title="By delivery area">
        {G.length ? (
          <Table cols={['Area', 'Shipments', 'Packages#', 'Weight#', 'Vehicle', '']}>
            {G.map((g) => (
              <tr key={g.area}>
                <Td><b>{g.area}</b></Td><Td className="font-mono text-[13px]">{g.L.map((x) => x.id).join(', ')}</Td><Td num>{g.pk}</Td><Td num>{g.kg} kg</Td>
                <Td>{g.v ? `${g.v[0]} (${Math.round((g.kg / g.v[2]) * 100)}% full)` : <span className="font-semibold text-accent">Split load</span>}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => say(toast, lm.consolidate(g))}>Consolidate</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Nothing picked and waiting</Empty>}
      </Card>
    </>
  )
}
