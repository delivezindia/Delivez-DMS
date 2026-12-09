import { Badge, Button, Card, Chip, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fmtN, inr, plural } from '@/utils/format.js'
import { bagOf, consLanes, consT, hubLabel } from './services/transport.js'
import { useTM } from './components/parts.jsx'

export default function FreightConsolidation({ readOnly }) {
  const { cityOK } = useTM()
  const toast = useToast()
  const R = consLanes(cityOK)

  return (
    <>
      <PageHead title="Freight consolidation" sub="Bags on the same lane that would otherwise travel on separate vehicles, combined where the cargo is compatible." />
      <Card title={`${plural(R.length, 'lane')} with freight to combine`}>
        {R.length ? (
          <Table cols={['Lane', 'Bags', 'Cargo', 'Compatible', 'Weight#', 'Vehicles saved#', 'Saving#', '']}>
            {R.map((r) => (
              <tr key={r.k} className={r.ok ? '' : '[&>td]:bg-[#fdeff0]'}>
                <Td>{hubLabel(r.a)} → {hubLabel(r.b)}</Td>
                <Td className="font-mono text-[13px]">{r.L.map(bagOf).join(', ')}</Td>
                <Td>{r.cls.map((c) => <Chip key={c}>{c}</Chip>)}</Td>
                <Td>{r.ok ? <Badge tone="g">Yes</Badge> : <Badge tone="r">Separate high value from B2B</Badge>}</Td>
                <Td num>{fmtN(r.wt)} kg</Td><Td num>{r.saved}</Td><Td num>{inr(r.saving)}</Td>
                <Td>{r.ok && !readOnly && <Button small variant="primary" onClick={() => { const x = consT(r); toast(`${x.t.id}: ${plural(x.n, 'bag')} on one vehicle`) }}>Consolidate</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No lane has more than one bag waiting</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Saving assumes each bag would otherwise get its own part-load vehicle.</p>
      </Card>
    </>
  )
}
