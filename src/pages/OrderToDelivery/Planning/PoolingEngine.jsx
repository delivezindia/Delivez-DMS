import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Grid, Kpis, LinkBtn, Meter, PageHead, Table, Td, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { plural } from '@/utils/format.js'
import { CFG, CFG_LIM, PLAN_UI, POOLS, ROUTES, VEH, buildRoute, fo, inPlanning, recalcPool, runPool } from './services/planning.js'
import { CLASS_LABEL, DateSelect, Head, NoStations, NumIn, StationSelect, usePlanning } from './components/parts.jsx'

const TUNE = [
  ['maxStops', 'Maximum stops per load'],
  ['sectors', 'Zones around the station'],
  ['hvMax', 'High-value shipments per load'],
]

export default function PoolingEngine({ readOnly }) {
  const { L, stations, stn, date } = usePlanning()
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const who = user?.roleLabel ?? 'Ops user'
  const P = POOLS.filter((p) => p.stn === stn && p.d === date && p.st !== 'Rejected')
  const ex = PLAN_UI.excluded?.k === stn && PLAN_UI.excluded?.d === date ? PLAN_UI.excluded.ex : []

  const run = () => {
    const n = runPool(stn, date, L)
    toast(n ? `${plural(n, 'pool')} proposed` : 'Nothing to pool for this station and day', !n)
  }
  const approve = (p) => {
    // Shipments cancelled, merged or dispatched since the run leave the load first.
    const gone = p.ids.filter((id) => !fo(id) || !inPlanning(fo(id)))
    if (gone.length) {
      p.ids = p.ids.filter((id) => !gone.includes(id))
      recalcPool(p)
    }
    p.st = p.ids.length ? 'Approved' : 'Rejected'
    p.by = who
    bump()
  }
  const route = (p) => {
    const r = buildRoute(p, who)
    PLAN_UI.route = r.id
    PLAN_UI.result = null
    toast(`${r.id} built from ${p.id}`)
    navigate('/planning/route-builder')
  }
  const openRoute = (p) => {
    PLAN_UI.route = ROUTES.find((r) => r.pool === p.id)?.id ?? ''
    navigate('/planning/route-builder')
  }
  const setCfg = (k, v) => {
    CFG[k] = v
    bump()
  }

  return (
    <>
      <PageHead
        title="Pooling engine"
        sub="Groups pool shipments into loads that can share a vehicle. Safety, cargo compatibility and vehicle capacity are hard rules; zone, slot and size are tunable."
        actions={<Head><StationSelect stations={stations} value={stn} /><DateSelect value={date} />{!readOnly && stations.length > 0 && <Button variant="yellow" onClick={run}>Run pooling</Button>}</Head>}
      />
      {!stations.length ? (
        <Card><NoStations /></Card>
      ) : (
        <Grid cols="g21">
          <div className="min-w-0">
            <Kpis
              items={[
                { v: P.length, l: 'Pools' },
                { v: P.reduce((a, p) => a + p.ids.length, 0), l: 'Shipments pooled' },
                { v: `${Math.round(P.reduce((a, p) => a + p.solo - p.km, 0))} km`, l: 'Saved against single trips' },
                { v: P.length ? `${Math.round(P.reduce((a, p) => a + p.fill, 0) / P.length)}%` : '—', l: 'Average vehicle fill' },
              ]}
            />
            <Card title="Proposed loads">
              {P.length ? (
                <Table cols={['Pool', 'Type', 'Slot', 'Stops#', 'Weight#', 'Vehicle', 'Fill', 'Single trips#', 'Pooled#', 'Status', '']}>
                  {P.map((p) => (
                    <tr key={p.id}>
                      <Td className="font-mono">{p.id}</Td>
                      <Td><Badge tone={CLASS_LABEL[p.cl][1]}>{CLASS_LABEL[p.cl][0]}</Badge></Td>
                      <Td>{p.sl === 'flex' ? 'Any time' : p.sl}</Td>
                      <Td num>{p.ids.length}</Td>
                      <Td num>{p.wt} kg</Td>
                      <Td>{VEH[p.veh].n}</Td>
                      <Td className="min-w-[80px]"><Meter value={p.fill} /></Td>
                      <Td num>{p.solo} km</Td>
                      <Td num><b>{p.km} km</b></Td>
                      <Td><Badge tone={p.st === 'Approved' ? 'g' : p.st === 'Routed' ? 'b' : 'y'}>{p.st}</Badge></Td>
                      <Td>
                        {!readOnly && p.st === 'Proposed' && (
                          <div className="flex items-center gap-2">
                            <Button small variant="primary" onClick={() => approve(p)}>Approve</Button>
                            <LinkBtn onClick={() => { p.st = 'Rejected'; bump() }}>Reject</LinkBtn>
                          </div>
                        )}
                        {!readOnly && p.st === 'Approved' && <Button small onClick={() => route(p)}>Build route</Button>}
                        {p.st === 'Routed' && <LinkBtn onClick={() => openRoute(p)}>Open route</LinkBtn>}
                      </Td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty>No pools yet. Run pooling to group this station’s shipments.</Empty>
              )}
              <p className="mt-2 text-[13.5px] text-muted">Single trips: each shipment delivered on its own out-and-back trip. Pooled: one shared route.</p>
            </Card>
            {ex.length > 0 && (
              <Card title="Not pooled">
                <Table cols={['Shipment', 'Reason']}>
                  {ex.map(([id, why]) => <tr key={id}><Td>{fo(id) ? <ShipLink o={fo(id)} /> : id}</Td><Td><small>{why}</small></Td></tr>)}
                </Table>
              </Card>
            )}
          </div>
          <div className="min-w-0">
            <Card title="Rules">
              <p className="mb-1 text-[13.5px] text-muted"><b>Hard rules (always on)</b></p>
              <ul className="mb-3 text-sm">
                {['Load never exceeds vehicle capacity (600 kg maximum)', 'Dangerous goods never share with food, pharma or temperature-controlled cargo', 'High-value shipments limited per load'].map((x) => (
                  <li key={x} className="py-0.5 text-ok">✓ <span className="text-ink">{x}</span></li>
                ))}
              </ul>
              <p className="mb-1 text-[13.5px] text-muted"><b>Tunable</b></p>
              {[['sepTemp', 'Keep temperature-controlled cargo separate'], ['sepDG', 'Dangerous goods on their own load (maximum 6)', 'safety rule'], ['sameSlot', 'Pool by delivery slot']].map(([k, l, s]) => (
                <label key={k} className="flex cursor-pointer items-center gap-2.5 py-1 text-sm">
                  <input type="checkbox" className="size-4 accent-ink" disabled={readOnly} checked={!!CFG[k]} onChange={(e) => setCfg(k, e.target.checked ? 1 : 0)} />
                  {l} {s && <small className="text-muted">{s}</small>}
                </label>
              ))}
              <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
                {TUNE.map(([k, l]) => (
                  <label key={k} className="flex flex-col gap-1 text-[13px] text-muted">
                    {l}
                    <NumIn min={CFG_LIM[k][0]} max={CFG_LIM[k][1]} disabled={readOnly} value={CFG[k]} onCommit={(v) => setCfg(k, v)} />
                  </label>
                ))}
              </div>
            </Card>
          </div>
        </Grid>
      )}
    </>
  )
}
