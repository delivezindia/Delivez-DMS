import { USE_API } from '@/config/env.js'
import { LiveShipmentPool } from './components/LivePlanning.jsx'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty, Kpis, PageHead, StatusBadge, Table, Td } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fT, inr } from '@/utils/format.js'
import { PLCG, cgOf, plDay, plEst, plSlot, poolOf } from './services/planning.js'
import { CargoBadge, DateSelect, Head, NoStations, StationSelect, usePlanning } from './components/parts.jsx'

export default function ShipmentPool(props) {
  return USE_API ? <LiveShipmentPool {...props} /> : <SampleShipmentPool {...props} />
}

function SampleShipmentPool() {
  const { L: all, stations, stn, date } = usePlanning()
  const [tab, setTab] = useState('all')
  const L = all.filter((o) => o.stn === stn && plDay(o) === date)
  const pooled = (o) => ['Proposed', 'Approved', 'Routed'].includes(poolOf(o)?.st)
  const TABS = [['all', 'All', () => true], ['ds', 'At station', (o) => o.st === 'DS'], ['np', 'Not pooled', (o) => !pooled(o)], ['p', 'Pooled', pooled], ...PLCG.map((c) => [c, c, (o) => cgOf(o) === c])]
  const fn = (TABS.find((t) => t[0] === tab) ?? TABS[0])[2]
  const rows = L.filter(fn)

  return (
    <>
      <PageHead
        title="Shipment pool"
        sub="Every shipment due out of a station on a day, with what the pooling engine needs: readiness, slot, weight and cargo type."
        actions={
          <Head>
            <StationSelect stations={stations} value={stn} />
            <DateSelect value={date} />
            {stations.length > 0 && <Link to="/planning/pooling-engine" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Run pooling engine</Link>}
          </Head>
        }
      />
      {!stations.length ? <Card><NoStations /></Card> : <>
      <Kpis
        items={[
          { v: L.length, l: 'In the pool' },
          { v: L.filter((o) => o.st === 'DS').length, l: 'At station now' },
          { v: L.filter((o) => o.st !== 'DS').length, l: 'Still on the way' },
          { v: L.filter(pooled).length, l: 'Already pooled' },
          { v: `${L.reduce((a, o) => a + o.wt, 0).toFixed(0)} kg`, l: 'Total weight' },
        ]}
      />
      <div className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b-[1.5px] border-line">
        {TABS.map(([k, l, f]) => (
          <button key={k} onClick={() => setTab(k)} className={`-mb-[1.5px] shrink-0 border-b-[3px] px-3 py-2 font-semibold ${tab === k ? 'border-brand' : 'border-transparent text-muted'}`}>
            {l} <small className="text-muted">{L.filter(f).length}</small>
          </button>
        ))}
      </div>
      <Card title={`${rows.length} shipments`}>
        {rows.length ? (
          <Table cols={['Shipment', 'Stage', 'Slot', 'Weight#', 'Cargo', 'Payment', 'Promised by', 'Pool']}>
            {rows.map((o) => {
              const p = poolOf(o)
              return (
                <tr key={o.id}>
                  <Td><ShipLink o={o} sub={o.cust} /></Td>
                  <Td><StatusBadge st={o.st} />{plEst(o) && <><br /><small className="text-muted">estimated</small></>}</Td>
                  <Td>{plSlot(o)}</Td>
                  <Td num>{o.wt} kg</Td>
                  <Td><CargoBadge cg={cgOf(o)} /></Td>
                  <Td>{o.pay === 'COD' ? `COD ${inr(o.cod)}` : o.pay}</Td>
                  <Td>{fT(o.sla)}</Td>
                  <Td>{p ? <><span className="font-mono">{p.id}</span> <small className="text-muted">{p.st}</small></> : '—'}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No shipments for this station and day</Empty>
        )}
      </Card>
      </>}
    </>
  )
}
