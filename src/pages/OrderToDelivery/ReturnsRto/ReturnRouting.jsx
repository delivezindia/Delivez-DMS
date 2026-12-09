import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { HO, revPath } from './services/returns.js'
import { RLink, useRR } from './components/parts.jsx'

export default function ReturnRouting() {
  const { R, rtos } = useRR()
  const rows = [
    ...R.filter((r) => ['Picked up', 'In transit to FC'].includes(r.st)).map((r) => ({ k: r.id, id: <RLink r={r} />, stn: r.stn, fc: r.fc })),
    ...rtos.filter((o) => !HO[o.id] && !o.rtoRecv).map((o) => ({ k: o.id, id: <><span className="font-mono">R{o.awb}</span><br /><small className="text-muted">RTO of {o.awb}</small></>, stn: o.stn, fc: o.fc })),
  ]

  return (
    <>
      <PageHead title="Return routing" sub="Origin, destination and the reverse hub allocated for each return." />
      <Card title="Reverse routes">
        {rows.length ? (
          <Table cols={['Reverse ID', 'Origin', 'Destination', 'Path', 'Reverse hub']}>
            {rows.map((x) => {
              const p = revPath(x.stn, x.fc)
              return <tr key={x.k}><Td>{x.id}</Td><Td>{STATIONS[x.stn].name}</Td><Td>{FCS[x.fc].name}</Td><Td>{p.txt}</Td><Td>{HUBS[p.hub]?.name ?? '—'}</Td></tr>
            })}
          </Table>
        ) : <Empty>No returns on the move</Empty>}
      </Card>
    </>
  )
}
