import { HUBS } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { Badge, Button, Card, Chip, PageHead, Td, useToast } from '@/components/ui'
import { inr, plural } from '@/utils/format.js'
import { bagOf, consLanes, consT } from './services/transport.js'
import { HT, Sub, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveFreightConsolidation } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function FreightConsolidation(props) {
  return USE_API ? <LiveFreightConsolidation {...props} /> : <SampleFreightConsolidation {...props} />
}

function SampleFreightConsolidation({ readOnly }) {
  const { bags } = useTM()
  const toast = useToast()
  const G = consLanes(bags)
  const go = (r) => {
    const x = consT(r)
    toast(`${x.t.id}: ${plural(x.n, 'bag')} on one vehicle`)
  }

  return (
    <>
      <PageHead title="Freight consolidation" sub="Bags on the same lane that would otherwise travel on separate vehicles, combined where the cargo is compatible." />
      <Card title={`${plural(G.length, 'lane')} with freight to combine`}>
        <Sub>Saving assumes each bag would otherwise get its own part-load vehicle.</Sub>
        <HT cols={['Lane', 'Bags', 'Cargo', 'Compatible', 'Weight#', 'Vehicles saved', 'Saving#', '']}>
          {G.map((r) => (
            <tr key={r.k} className={r.ok ? '' : '[&>td]:bg-[#fde8ea]'}>
              <Td>{HUBS[r.a]?.name ?? r.a} → {HUBS[r.b] ? HUBS[r.b].name : dest(r.b)}</Td>
              <Td className="font-mono">{r.L.map(bagOf).join(', ')}</Td>
              <Td><div className="flex flex-wrap gap-1">{r.cls.map((c) => <Chip key={c}>{c}</Chip>)}</div></Td>
              <Td>{r.ok ? <Badge tone="g">Yes</Badge> : <Badge tone="r">Separate high value from B2B</Badge>}</Td>
              <Td num>{r.wt.toFixed(0)} kg</Td>
              <Td num>{r.saved}</Td>
              <Td num>{inr(r.saving)}</Td>
              <Td>{r.ok && !readOnly && <Button small variant="primary" onClick={() => go(r)}>Consolidate</Button>}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}
