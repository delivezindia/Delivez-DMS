// Delivery lifecycle: every shipment in scope placed at one of 9 stages, with the action that moves it on.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NOW, VCAP, fcCity } from '@/data/network.js'
import { Button, Card, Chip, Empty, Kpis, Meter, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import * as L from './services/lifecycle.js'
import { BulkBar, Check, ServiceChips, ShipLink } from './components/parts.jsx'

const NAMES = ['Aditi Sharma', 'Karan Malhotra', 'Pooja Hegde', 'Varun Iyer', 'Sneha Kapoor', 'Manish Gowda', 'Leela Thomas']
const ITEMS = ['EL-HP-220', 'AP-TS-M', 'FW-RN-08', 'BT-SK-05', 'EL-SW-02', 'HM-BS-QN']

const Sla = ({ o }) => {
  const s = L.slaLeft(o)
  return <span className={s.late ? 'font-semibold text-accent' : ''}>{s.text}</span>
}
const SubHead = ({ children }) => <h3 className="mb-1.5 mt-4 font-display text-lg font-bold first:mt-0">{children}</h3>

export default function DeliveryLifecycle({ readOnly }) {
  const net = useNetwork()
  const toast = useToast()
  const [stage, setStage] = useState(0)
  const [sel, setSel] = useState(() => new Set())

  const by = Array.from({ length: 9 }, () => [])
  net.orders.forEach((o) => {
    const s = L.lcStage(o)
    if (s < 9) by[s].push(o)
  })
  const rows = by[stage]
  const picked = rows.filter((o) => sel.has(o.id))
  const target = picked.length ? picked : rows
  const toggle = (id, on) => setSel((p) => {
    const n = new Set(p)
    if (on) n.add(id)
    else n.delete(id)
    return n
  })
  const allOn = rows.length > 0 && rows.every((o) => sel.has(o.id))
  const toggleAll = (on) => setSel(on ? new Set(rows.map((o) => o.id)) : new Set())
  const go = (i) => {
    setStage(i)
    setSel(new Set())
  }

  const pull = () => {
    const n = 4 + Math.floor(Math.random() * 4)
    for (let i = 0; i < n; i++) {
      const stn = Object.keys(STATIONS)[Math.floor(Math.random() * 10)]
      const cod = Math.random() < 0.4
      const o = L.createOrder({
        stn, pin: STATIONS[stn].pins[0], name: NAMES[i % NAMES.length], phone: `+91 98${String(Math.random()).slice(2, 10)}`,
        addr: `${10 + i * 7}, Main Road, ${STATIONS[stn].area}`, sku: ITEMS[i % ITEMS.length], qty: 1,
        opt: ['Standard', 'Express', 'Same day', 'Standard'][i % 4], pay: cod ? 'COD' : 'Prepaid', via: 'OMS order confirmed', src: i % 3 ? 'OMS' : 'WMS',
      })
      o.vld = false
      o.rd = 0
      o.ev[0].note = `Order pushed from ${o.src} (${o.ch})`
    }
    go(0)
    toast(`${n} new orders received from OMS and WMS`)
  }

  /* ---- stage actions ---- */
  const validateMany = () => {
    let a = 0
    let b = 0
    target.forEach((o) => (L.validate(o) ? a++ : b++))
    setSel(new Set())
    toast(`${a} validated${b ? ` · ${b} failed and need a fix` : ''}`, a === 0 && b > 0)
  }
  const readyMany = () => {
    target.forEach((o) => L.readyStep(o))
    setSel(new Set())
    toast(`${plural(target.length, 'order')} moved one readiness step`)
  }
  const createMany = () => {
    const n = target.filter((o) => L.createAwb(o)).length
    setSel(new Set())
    toast(`${n} deliveries created · AWBs and labels ready`)
  }
  const allocMany = () => {
    const mfs = new Set(target.map((o) => L.manifest(o)).filter(Boolean))
    setSel(new Set())
    toast(`${plural(target.length, 'shipment')} routed into ${plural(mfs.size, 'manifest')}`)
  }
  const podMany = () => {
    const L7 = target.filter((o) => o.st !== 'NDR')
    L7.forEach((o) => L.recordPod(o))
    setSel(new Set())
    toast(`${plural(L7.length, 'shipment')} delivered with POD`)
  }
  const closeMany = () => {
    let a = 0
    let b = 0
    target.forEach((o) => (L.closeOrder(o) ? a++ : b++))
    setSel(new Set())
    toast(`${a} closed${b ? ` · ${b} blocked by open checks` : ''}`, !a)
  }

  /* ---- stage 4/5/6 data ---- */
  const lanes = {}
  by[4].filter((o) => o.st === 'MAN' && !o.trip).forEach((o) => (lanes[L.laneOf(o)] ??= []).push(o))
  const atStation = by[4].filter((o) => o.st === 'DS')
  const plannedTrips = [...new Set(by[5].map((o) => o.trip))].map((id) => net.trips.find((t) => t.id === id)).filter(Boolean)
  const roadTrips = net.trips.filter((t) => t.st === 'Departed')
  const looseLH = by[6].filter((o) => o.st === 'LH' && !roadTrips.some((t) => t.id === o.trip))
  const arrived = by[6].filter((o) => o.st === 'INB')

  const assignAll = () => {
    const trips = Object.values(lanes).map((g) => L.assignVehicle(g))
    atStation.forEach((o) => L.assignRider(o, L.bestRider(o)[0]))
    toast(`${plural(trips.length, 'trip')} created · ${plural(atStation.length, 'shipment')} assigned to riders`)
  }

  const tiles = [
    { v: net.orders.length, l: 'Shipments in scope' },
    { v: by.slice(0, 8).reduce((a, x) => a + x.length, 0), l: 'Open in the lifecycle' },
    { v: net.orders.filter((o) => L.lcStage(o) < 8 && o.sla < NOW).length, l: 'Past SLA', tone: 'r' },
    { v: by[8].length, l: 'Waiting for closure' },
    { v: net.orders.filter((o) => o.cls).length, l: 'Closed' },
  ]

  const selCol = rows.length ? [<Check key="all" checked={allOn} onChange={toggleAll} label="Select all" />] : ['']
  const SelTd = ({ o }) => (
    <Td>
      <Check checked={sel.has(o.id)} onChange={(on) => toggle(o.id, on)} label={`Select ${o.id}`} />
    </Td>
  )
  const Bulk = ({ label, onClick }) =>
    !readOnly && rows.length > 0 && (
      <BulkBar>
        <b>{picked.length ? `${picked.length} selected` : `${plural(rows.length, 'shipment')} in this stage`}</b>
        <Button small onClick={onClick}>
          {label} {picked.length ? 'selected' : 'all'}
        </Button>
      </BulkBar>
    )

  let body
  if (stage === 0)
    body = (
      <>
        <Bulk label="Validate" onClick={validateMany} />
        <Table cols={[...selCol, 'Order', 'Source', 'Service', 'Payment', 'Checks', 'Waiting', '']}>
          {rows.map((o) => {
            const bad = L.valChecks(o).filter((c) => !c[1])
            return (
              <tr key={o.id} className={o.vErr ? '[&>td]:bg-[#fde8ea]' : ''}>
                <SelTd o={o} />
                <Td><ShipLink o={o} sub={o.cust} /></Td>
                <Td>{o.src} · {o.ch}<br /><small className="text-muted">{o.ref}</small></Td>
                <Td><ServiceChips o={o} /></Td>
                <Td>{o.pay}{o.cod > 0 && <><br /><small>{inr(o.cod)}</small></>}</Td>
                <Td>
                  {o.vErr ? (
                    <>
                      {o.vErr.map((e) => <span key={e} className="mr-0.5 inline-block rounded-md bg-[#fde8ea] px-1.5 text-xs font-semibold text-accent">{e}</span>)}
                      <br />
                      <small className="text-accent">{bad.map((c) => c[2]).join('; ')}</small>
                    </>
                  ) : (
                    <small className="text-muted">Not yet checked</small>
                  )}
                </Td>
                <Td>{L.ago(o.created)}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex flex-wrap gap-1.5">
                      {o.vErr && L.valFixes(o).map(([k, l]) => (
                        <Button key={k} small onClick={() => toast(L.applyFix(o, k) ? `${o.id} fixed and validated` : `${o.id} still has issues`, false)}>{l}</Button>
                      ))}
                      <Button small variant="primary" onClick={() => toast(L.validate(o) ? `${o.id} validated` : `${o.id} failed validation`, !o.vld)}>Validate</Button>
                    </div>
                  )}
                </Td>
              </tr>
            )
          })}
        </Table>
      </>
    )
  else if (stage === 1)
    body = (
      <>
        <Bulk label="Confirm next step for" onClick={readyMany} />
        <Table cols={[...selCol, 'Order', 'Readiness from', 'Progress', 'Waiting', '']}>
          {rows.map((o) => {
            const steps = L.RDS[o.rdm]
            return (
              <tr key={o.id}>
                <SelTd o={o} />
                <Td><ShipLink o={o} sub={o.cust} /></Td>
                <Td>{o.rdm === 'WMS' ? `WMS · ${FCS[o.fc].name}` : `Merchant pickup · ${o.cust}`}</Td>
                <Td>
                  {steps.map((s, k) => (
                    <span key={s} className={`mb-0.5 mr-0.5 inline-block rounded-md border px-1.5 text-xs font-semibold ${k < o.rd ? 'border-transparent bg-[#e1f4ea]' : 'border-line'}`}>
                      {k < o.rd ? '✓ ' : ''}{s}
                    </span>
                  ))}
                </Td>
                <Td>{L.ago(L.lastEventAt(o))}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => toast(`${o.id}: ${L.readyStep(o)}`)}>Confirm: {steps[o.rd]}</Button>}</Td>
              </tr>
            )
          })}
        </Table>
      </>
    )
  else if (stage === 2)
    body = (
      <>
        <Bulk label="Create delivery for" onClick={createMany} />
        <Table cols={[...selCol, 'Order', 'Delivery tasks to create', 'Service', 'SLA', '']}>
          {rows.map((o) => (
            <tr key={o.id}>
              <SelTd o={o} />
              <Td><ShipLink o={o} sub={`${o.pcs} pcs · ${o.wt} kg`} /></Td>
              <Td>{L.lcTasks(o).map((t) => <Chip key={t}>{t}</Chip>)}</Td>
              <Td><ServiceChips o={o} /></Td>
              <Td><Sla o={o} /></Td>
              <Td>{!readOnly && <Button small variant="yellow" onClick={() => { L.createAwb(o); toast(`${o.awb} created · label ready`) }}>Create AWB & labels</Button>}</Td>
            </tr>
          ))}
        </Table>
      </>
    )
  else if (stage === 3)
    body = (
      <>
        <Bulk label="Allocate & manifest" onClick={allocMany} />
        <Table cols={[...selCol, 'Shipment', 'Origin hub → destination hub', 'Movement legs', 'SLA', '']}>
          {rows.map((o) => (
            <tr key={o.id}>
              <SelTd o={o} />
              <Td><ShipLink o={o} sub={o.cust} /></Td>
              <Td>{HUBS[fcCity(o.fc)].name} → {HUBS[o.city].name}</Td>
              <Td>{L.legs(o).map(([a, b, k], i) => <div key={k} className="text-[13.5px]">{i + 1}. {k}: {a} → {b}</div>)}</Td>
              <Td><Sla o={o} /></Td>
              <Td>{!readOnly && <Button small variant="primary" onClick={() => toast(`${o.awb} bagged in ${L.manifest(o)}`)}>Allocate & manifest</Button>}</Td>
            </tr>
          ))}
        </Table>
      </>
    )
  else if (stage === 4)
    body = (
      <>
        {!readOnly && rows.length > 0 && (
          <BulkBar>
            <b>{plural(Object.keys(lanes).length, 'lane')} need a vehicle · {plural(atStation.length, 'shipment')} need a rider</b>
            <Button small onClick={assignAll}>Assign all by capacity, skills and SLA</Button>
          </BulkBar>
        )}
        <SubHead>Vehicles for line-haul and feeder</SubHead>
        {Object.keys(lanes).length ? (
          <Table cols={['Lane', 'Manifests', 'Load#', 'Suggested vehicle', 'Capacity used', 'Driver', '']}>
            {Object.entries(lanes).map(([k, g]) => {
              const [kind, a, b] = k.split('|')
              const wt = g.reduce((s, o) => s + o.wt, 0)
              const vt = L.suggestVehicle(wt, kind === 'F')
              return (
                <tr key={k}>
                  <Td><b>{kind === 'F' ? `Feeder · ${FCS[a].name} → ${STATIONS[b].name}` : `${CITIES[a]} → ${CITIES[b]} line-haul`}</b></Td>
                  <Td>{[...new Set(g.map((o) => o.mf))].map((m) => <Chip key={m}>{m}</Chip>)}</Td>
                  <Td num>{wt.toFixed(1)} kg<br /><small>{plural(g.length, 'shipment')}</small></Td>
                  <Td>{vt}</Td>
                  <Td className="min-w-[120px]"><Meter value={Math.max(1, Math.round((wt / VCAP[vt]) * 100))} /></Td>
                  <Td>Murugan S<br /><small className="text-muted">Available · licence valid</small></Td>
                  <Td>{!readOnly && <Button small variant="primary" onClick={() => { const t = L.assignVehicle(g); toast(`${t.id}: ${t.vt} assigned for ${plural(g.length, 'shipment')}`) }}>Assign vehicle</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No manifests waiting for a vehicle</Empty>
        )}
        <SubHead>Riders for last mile</SubHead>
        {atStation.length ? (
          <Table cols={['Shipment', 'Station', 'Skills needed', 'Suggested rider', 'SLA', '']}>
            {atStation.map((o) => {
              const [r, load] = L.bestRider(o)
              return (
                <tr key={o.id}>
                  <Td><ShipLink o={o} sub={o.cust} /></Td>
                  <Td>{STATIONS[o.stn].name}<br /><small className="font-mono">Bay B{String((+o.pin.slice(-2) % 12) + 1).padStart(2, '0')}</small></Td>
                  <Td>
                    {[o.ob && 'Open box', o.qc && 'Doorstep QC', o.ch === 'B2B' && 'B2B dock'].filter(Boolean).map((s) => <Chip key={s}>{s}</Chip>)}
                    {!o.ob && !o.qc && o.ch !== 'B2B' && <Chip>Standard</Chip>}
                    {o.pay === 'COD' && <Chip>COD {inr(o.cod)}</Chip>}
                  </Td>
                  <Td><b>{r}</b><br /><small className="text-muted">{load} on run · at station · vehicle ready</small></Td>
                  <Td><Sla o={o} /></Td>
                  <Td>{!readOnly && <Button small variant="primary" onClick={() => { L.assignRider(o, r); toast(`${o.awb} assigned to ${r}`) }}>Assign {r.split(' ')[0]}</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No shipments waiting for a rider</Empty>
        )}
      </>
    )
  else if (stage === 5)
    body = (
      <>
        {!readOnly && plannedTrips.length > 0 && (
          <BulkBar>
            <b>{plural(plannedTrips.length, 'trip')} loaded and waiting</b>
            <Button
              small
              onClick={() => {
                const ok = plannedTrips.filter((t) => L.startTrip(t)).length
                const blocked = plannedTrips.length - ok
                toast(`${plural(ok, 'trip')} departed${blocked ? ` · ${blocked} blocked until warehouse handover is complete` : ''}`, !ok)
              }}
            >
              Start all handed-over trips
            </Button>
          </BulkBar>
        )}
        {plannedTrips.length ? (
          <Table cols={['Trip', 'Lane', 'Vehicle & driver', 'Handover checks', 'ETD', '']}>
            {plannedTrips.map((t) => (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}<br /><small className="font-sans">{t.kind}</small></Td>
                <Td>{t.kind === 'Feeder' ? `${CITIES[t.from]} → ${STATIONS[t.to]?.name}` : `${CITIES[t.from]} → ${CITIES[t.to]}`}</Td>
                <Td><span className="font-mono">{t.veh}</span><br /><small>{t.vt} · {t.drv}</small></Td>
                <Td>
                  <L_Checks items={[['Bags scanned', true, `${plural(t.bags, 'bag')}`], ['Seal applied', true, t.seal], ['Handover', !!t.handover, t.handover ? `Confirmed ${fT(t.handover)}` : 'Not confirmed']]} />
                </Td>
                <Td>{fT(t.etd)}</Td>
                <Td>
                  {!readOnly &&
                    (t.handover ? (
                      <Button small variant="primary" onClick={() => { L.startTrip(t); toast(`${t.id} scanned and departed`) }}>Start trip</Button>
                    ) : (
                      <Button small onClick={() => { L.confirmHandover(t); toast(`${t.id}: warehouse handover confirmed`) }}>Confirm handover</Button>
                    ))}
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No trips loaded and waiting</Empty>
        )}
      </>
    )
  else if (stage === 6)
    body = (
      <>
        {!readOnly && (roadTrips.length > 0 || arrived.length > 0) && (
          <BulkBar>
            <b>{plural(roadTrips.length, 'trip')} moving · {plural(arrived.length, 'shipment')} awaiting station scan</b>
            <Button
              small
              onClick={() => {
                roadTrips.forEach((t) => L.arriveTrip(t))
                looseLH.forEach((o) => L.arriveOrder(o))
                const scans = net.orders.filter((o) => o.st === 'INB').map((o) => L.inboundScan(o)).length
                toast(`${plural(roadTrips.length, 'trip')} arrived · ${scans} station scans`)
              }}
            >
              Record arrivals and scans
            </Button>
          </BulkBar>
        )}
        <SubHead>Trips on the road</SubHead>
        {roadTrips.length ? (
          <Table cols={['Trip', 'Lane', 'GPS', 'ETA', 'Exceptions', 'Shipments#', '']}>
            {roadTrips.map((t, i) => {
              const late = t.eta < NOW
              const dev = i % 4 === 1
              return (
                <tr key={t.id}>
                  <Td className="font-mono">{t.id}</Td>
                  <Td>{t.from} → {STATIONS[t.to]?.name ?? t.to}</Td>
                  <Td>Ping {2 + (i % 5)} min ago<br /><small className="text-muted">{dev ? 'Off planned route by 3.4 km' : 'On planned route'}</small></Td>
                  <Td className={late ? 'font-semibold text-accent' : ''}>{fT(t.eta)}{late && <><br /><small>overdue {Math.round((NOW - t.eta) / 60e3)} min</small></>}</Td>
                  <Td>{late && <Chip>ETA breach</Chip>}{dev && <Chip>Route deviation</Chip>}{!late && !dev && <small className="text-muted">None</small>}</Td>
                  <Td num>{t.shp}</Td>
                  <Td>{!readOnly && <Button small onClick={() => { L.arriveTrip(t); toast(`${t.id} arrived · seal intact`) }}>Mark arrived</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No trips on the road</Empty>
        )}
        {looseLH.length > 0 && (
          <>
            <SubHead>Shipments in line-haul</SubHead>
            <Table cols={['Shipment', 'Lane', 'Last scan', 'SLA', '']}>
              {looseLH.map((o) => (
                <tr key={o.id}>
                  <Td><ShipLink o={o} sub={o.cust} /></Td>
                  <Td>{CITIES[fcCity(o.fc)]} → {CITIES[o.city]}</Td>
                  <Td>{L.ago(L.lastEventAt(o))} ago</Td>
                  <Td><Sla o={o} /></Td>
                  <Td>{!readOnly && <Button small onClick={() => { L.arriveOrder(o); toast(`${o.awb} arrived at ${HUBS[o.city].name}`) }}>Mark arrived</Button>}</Td>
                </tr>
              ))}
            </Table>
          </>
        )}
        <SubHead>Arrived, waiting for station inbound scan</SubHead>
        {arrived.length ? (
          <Table cols={['Shipment', 'Last scan', 'Station', 'Seal', '']}>
            {arrived.map((o) => (
              <tr key={o.id}>
                <Td><ShipLink o={o} sub={o.cust} /></Td>
                <Td>{o.ev[o.ev.length - 1].note}<br /><small className="text-muted">{L.ago(L.lastEventAt(o))} ago</small></Td>
                <Td>{STATIONS[o.stn].name}</Td>
                <Td>Intact</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => { L.inboundScan(o); toast(`${o.awb}: received at ${STATIONS[o.stn].name}`) }}>Inbound scan</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Nothing waiting for an inbound scan</Empty>
        )}
      </>
    )
  else if (stage === 7)
    body = (
      <>
        <Bulk label="Complete POD (demo) for" onClick={podMany} />
        <Table cols={[...selCol, 'Shipment', 'Status', 'With', 'POD required', 'Attempts', '']}>
          {rows.map((o) => (
            <tr key={o.id}>
              <SelTd o={o} />
              <Td><ShipLink o={o} sub={o.cust} /></Td>
              <Td><StatusBadge st={o.st} /></Td>
              <Td>{o.st === 'HOLD' ? 'Station counter' : o.rider}<br /><small className="text-muted">{STATIONS[o.stn].name}</small></Td>
              <Td>{L.podReq(o).map((p) => <Chip key={p}>{p}</Chip>)}</Td>
              <Td>{o.att} of 3</Td>
              <Td>
                {o.st === 'NDR' ? (
                  <Link to="/exceptions-ndr/failed-deliveries" className="font-semibold text-info">Resolve NDR</Link>
                ) : (
                  !readOnly && <Button small variant="yellow" onClick={() => { L.recordPod(o); toast(`${o.awb} delivered`) }}>{o.st === 'HOLD' ? 'Hand over' : 'Record POD'}</Button>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      </>
    )
  else
    body = (
      <>
        <Bulk label="Reconcile & close" onClick={closeMany} />
        <Table cols={[...selCol, 'Shipment', 'Outcome', 'Reconciliation checks', '']}>
          {rows.map((o) => (
            <tr key={o.id}>
              <SelTd o={o} />
              <Td><ShipLink o={o} sub={o.cust} /></Td>
              <Td><StatusBadge st={o.st} /></Td>
              <Td><L_Checks items={L.clChecks(o)} /></Td>
              <Td>
                {L.clOk(o) ? (
                  !readOnly && <Button small variant="primary" onClick={() => { const b = L.closeOrder(o); toast(b ? `${o.awb} closed · ${b}` : 'Reconciliation checks are not complete', !b) }}>Close</Button>
                ) : o.st === 'RTO' ? (
                  <Link to="/returns-rto/wms-handover" className="font-semibold text-info">Warehouse handover</Link>
                ) : (
                  <Link to="/lastmile-dispatch/riders-on-run" className="font-semibold text-info">Close run sheet</Link>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      </>
    )

  return (
    <>
      <PageHead
        title="Delivery lifecycle"
        sub="Every shipment in scope, placed at its stage from OMS order to closure. Each stage checks what it needs before a shipment can move on."
        actions={!readOnly && <Button variant="yellow" onClick={pull}>Receive new orders from OMS / WMS</Button>}
      />
      <Kpis items={tiles} />

      <div className="mb-3 grid snap-x grid-cols-[repeat(9,minmax(112px,1fr))] gap-2 overflow-x-auto pb-2">
        {L.LC.map(([name], i) => {
          const L0 = by[i]
          const late = L0.filter((o) => o.sla < NOW).length
          const oldest = L0.length ? Math.min(...L0.map((o) => L.lastEventAt(o))) : 0
          const on = i === stage
          return (
            <button key={name} onClick={() => go(i)} className={`snap-start rounded-xl border-[1.5px] p-2.5 text-left ${on ? 'border-ink bg-brand text-ink' : 'border-line bg-panel hover:border-ink'}`}>
              <i className={`font-mono text-[11.5px] font-bold not-italic ${on ? 'text-[#333]' : 'text-muted'}`}>{String(i + 1).padStart(2, '0')}</i>
              <b className="my-1.5 block font-display text-[32px] font-extrabold leading-none">{L0.length}</b>
              <span className="block text-[13.5px] font-bold leading-tight">{name}</span>
              <small className={`mt-1 block text-xs ${on ? 'text-[#333]' : 'text-muted'}`}>
                {L0.length ? <>oldest {L.ago(oldest)}{late > 0 && <span className="font-bold text-accent"> · {late} past SLA</span>}</> : 'clear'}
              </small>
            </button>
          )
        })}
      </div>

      <Card title={`${stage + 1}. ${L.LC[stage][0]} · ${plural(rows.length, 'shipment')}`}>
        <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">{L.LC[stage][1]}</p>
        {rows.length || stage === 6 || stage === 5 ? body : <Empty>No shipments at this stage in the current scope</Empty>}
      </Card>
    </>
  )
}

function L_Checks({ items }) {
  return (
    <ul className="text-[13px]">
      {items.map(([l, ok, note]) => (
        <li key={l} className="flex gap-1.5">
          <b className={ok === true ? 'text-ok' : ok === false ? 'text-accent' : 'text-muted'}>{ok === true ? '✓' : ok === false ? '✕' : '–'}</b>
          <span>{l}{note && <span className="text-muted"> · {note}</span>}</span>
        </li>
      ))}
    </ul>
  )
}
