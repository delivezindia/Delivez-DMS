import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Grid, Kpis, LinkBtn, Meter, PageHead, Table, Td, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { CFG, DG_MAX, MAX_DROPS, PLAN_UI, POOLS, ROUTES, VEH, buildRoute, fo, inPlanning, recalcPool, runPool } from './services/planning.js'
import { CLASS_LABEL, DateSelect, Head, NoStations, NumIn, StationSelect, usePlanning } from './components/parts.jsx'

const TUNE = [
  ['maxStops', 'Maximum stops per load', 4, MAX_DROPS],
  ['sectors', 'Zones around the station', 1, 12],
]
const cfgKey = () => JSON.stringify(CFG)

export default function PoolingEngine({ readOnly }) {
  const { L, stations, stn, date } = usePlanning()
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const who = user?.roleLabel ?? 'Ops user'
  const P = POOLS.filter((p) => p.stn === stn && p.d === date && p.st !== 'Rejected')
  const ex = PLAN_UI.excluded?.k === stn && PLAN_UI.excluded?.d === date ? PLAN_UI.excluded.ex : []
  const stale = P.some((p) => p.st === 'Proposed') && PLAN_UI.poolCfg && PLAN_UI.poolCfg !== cfgKey()

  const run = () => {
    const n = runPool(stn, date, L)
    PLAN_UI.poolCfg = cfgKey()
    toast(n ? `${plural(n, 'pool')} proposed` : 'Nothing to pool for this station and day', !n)
  }
  const approve = (p) => {
    const gone = p.ids.filter((id) => !fo(id) || !inPlanning(fo(id)))
    if (gone.length) {
      p.ids = p.ids.filter((id) => !gone.includes(id))
      recalcPool(p)
    }
    if (!p.ids.length) {
      p.st = 'Rejected'
      bump()
      return toast(`${p.id} has no shipments left to deliver`, true)
    }
    p.st = 'Approved'
    p.by = who
    bump()
    toast(gone.length ? `${p.id} approved without ${gone.join(', ')} (cancelled, merged or dispatched)` : `${p.id} approved`)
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
        <>
          <Kpis
            items={[
              { v: P.length, l: 'Pools' },
              { v: P.reduce((a, p) => a + p.ids.length, 0), l: 'Shipments pooled' },
              { v: `${Math.round(P.reduce((a, p) => a + p.solo - p.km, 0))} km`, l: 'Saved against single trips' },
              { v: P.length ? `${Math.round(P.reduce((a, p) => a + p.fill, 0) / P.length)}%` : '—', l: 'Average vehicle fill' },
            ]}
          />
          <Card title="Proposed loads">
            {stale && <p className="mb-2 text-sm font-semibold text-accent">Settings changed since these loads were proposed. Run pooling again to apply them.</p>}
            {P.length ? (
              <>
                <Table cols={['Pool', 'Type', 'Slot', 'Stops#', 'Weight#', 'Vehicle', 'Fill', 'Single trips#', 'Pooled#', 'Status', '']}>
                  {P.map((p) => (
                    <tr key={p.id}>
                      <Td className="font-mono">{p.id}</Td>
                      <Td><Badge tone={CLASS_LABEL[p.cl][1]}>{CLASS_LABEL[p.cl][0]}</Badge></Td>
                      <Td>{p.sl === 'flex' ? 'Any time' : p.sl}</Td>
                      <Td num>{p.ids.length}</Td>
                      <Td num>{p.wt} kg</Td>
                      <Td>{VEH[p.veh].n}</Td>
                      <Td className="min-w-[110px]"><Meter value={p.fill} /></Td>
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
                        {!readOnly && p.st === 'Approved' && <Button small variant="yellow" disabled={!p.ids.length} onClick={() => route(p)}>Build route</Button>}
                        {p.st === 'Routed' && <LinkBtn onClick={() => openRoute(p)}>Open route</LinkBtn>}
                      </Td>
                    </tr>
                  ))}
                </Table>
                <p className="mt-2 text-[13.5px] text-muted">Single trips: each shipment delivered on its own out-and-back trip. Pooled: one shared route.</p>
              </>
            ) : (
              <Empty>No pools yet. Run pooling to group this station’s shipments.</Empty>
            )}
          </Card>
          <Grid>
            {ex.length > 0 && (
              <Card title="Not pooled">
                <Table cols={['Shipment', 'Reason']}>
                  {ex.map(([id, why]) => <tr key={id}><Td className="font-mono">{id}</Td><Td>{why}</Td></tr>)}
                </Table>
              </Card>
            )}
            <Card title="Rules">
              <h3 className="mb-1 font-bold">Hard rules (always on)</h3>
              <ul className="mb-3 text-sm">
                {['Load never exceeds vehicle capacity (600 kg maximum)', `Dangerous goods travel on their own load (never with food, pharma or any other cargo), at most ${DG_MAX} stops`, `High-value shipments limited to ${CFG.hvMax} per load`, 'Cold chain, pharma and dangerous goods go on the mini van'].map((x) => (
                  <li key={x} className="py-0.5"><b className="text-ok">✓</b> {x}</li>
                ))}
              </ul>
              <label className="mb-3 flex max-w-[260px] flex-col gap-1 text-[13px] text-muted">
                High-value shipments per load (limit)
                <NumIn min={1} max={6} disabled={readOnly} value={CFG.hvMax} onCommit={(v) => setCfg('hvMax', v)} />
              </label>
              <h3 className="mb-1 font-bold">Tunable</h3>
              {[['sepTemp', 'Keep temperature-controlled cargo separate'], ['sameSlot', 'Pool by delivery slot']].map(([k, l]) => (
                <label key={k} className="flex cursor-pointer items-center gap-2.5 py-1 text-sm">
                  <input type="checkbox" className="size-4 accent-ink" disabled={readOnly} checked={!!CFG[k]} onChange={(e) => setCfg(k, e.target.checked ? 1 : 0)} />
                  {l}
                </label>
              ))}
              <div className="mt-2 grid grid-cols-2 gap-2">
                {TUNE.map(([k, l, mn, mx]) => (
                  <label key={k} className="flex flex-col gap-1 text-[13px] text-muted">
                    {l} ({mn}–{mx})
                    <NumIn min={mn} max={mx} disabled={readOnly} value={CFG[k]} onCommit={(v) => setCfg(k, v)} />
                  </label>
                ))}
              </div>
              <p className="mt-2 text-[13px] text-muted">Maximum stops cannot exceed {MAX_DROPS}, the drops a rider carries per run. Changes apply the next time pooling runs.</p>
            </Card>
          </Grid>
        </>
      )}
    </>
  )
}
