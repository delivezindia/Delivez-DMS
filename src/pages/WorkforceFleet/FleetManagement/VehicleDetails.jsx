import { Link } from 'react-router-dom'
import { DATE_RANGES, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { onRun, stnName } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { VVOL, expEst } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'
import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fD, fT, fmtN, inr } from '@/utils/format.js'
import { BD, DIMS, FLEET_UI, INSP, JOBS, KMC, KMPL, SVCKM, accidents, clmSt, clsName, clsOf, daysTo, day0, fInfo, fuelLog, fwOf, gpsOf, h01, inspOf, isEV, jobCost, pol, rOK, spec, svcDate, svcHist, tco, tyreN, util, vhId, ymd } from './services/fleet.js'
import { Bar, KV, useFleet } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveVehicleDetails } from './components/LiveFleet.jsx'

/* ---------- Vehicle details (artifact fl-vd / vdTab) ---------- */
const VDT = ['Overview', 'Specifications', 'Allocation', 'Telemetry', 'Inspection', 'Maintenance', 'Expenses', 'Documents', 'Incidents', 'Utilization', 'Ownership costs']
const mono = (t) => <span className="font-mono">{t}</span>
const st = (e) => (daysTo(e) < 0 ? <Badge tone="r">Expired</Badge> : daysTo(e) < 30 ? <Badge tone="y">Due soon</Badge> : <Badge tone="g">Valid</Badge>)

function Tab({ f, t, rng }) {
  const s = spec(f)
  const i = fInfo(f)
  const g = gpsOf(f)
  const ev = isEV(f)
  const cls = clsOf(f)
  switch (t) {
    case 'Overview':
      return <KV rows={[['Vehicle ID', mono(vhId(f))], ['Registration', mono(f.id)], ['Type', `${clsName(cls)} · ${f.t}`], ['Ownership', f.own], ['Make and model', `${s.make} (${s.yr})`], ['Status', <Badge key="s" tone={i.av[1]}>{i.av[0]}</Badge>]]} />
    case 'Specifications':
      return <KV rows={[['Payload', `${fmtN(f.cap)} ${f.cap > 50 ? 'kg' : 'drops'} · GVW ${s.gvw}`], ['Dimensions', DIMS[cls]], ['Volume', `${VVOL[f.t] || (cls === '2W' ? 0.08 : '—')} m³`], ['Fuel type', s.fuel], ['Chassis', mono(s.chassis)], ['Tyres', tyreN(f)]]} />
    case 'Allocation':
      return <KV rows={[['Driver', i.drv], ['Hub', STATIONS[f.base] ? stnName(f.base) : HUBS[f.base]?.name ?? f.base], ['Current trip', i.cur ? <span key="c"><span className="font-mono">{i.cur.id}</span> · {dest(i.cur.to)}</span> : f.who && onRun(f.who, f.base) ? 'On delivery run' : 'None'], ['Availability', <Badge key="a" tone={i.av[1]}>{i.av[0]}</Badge>]]} />
    case 'Telemetry':
      return (
        <KV rows={[
          ['GPS', `${i.gps} · ${g.st} · last ping ${g.ping} min ago`],
          ['Speed', i.av[0] === 'In use' ? `${Math.round((cls === '2W' ? 14 : 38) + h01(f.id + Math.floor(Date.now() / 6e4)) * 22)} km/h` : '0 km/h (parked)'],
          ['Mileage', `${fmtN(f.odo)} km odometer${KMPL[f.t] ? ` · ${KMPL[f.t]} km/l benchmark` : ''}`],
          [ev ? 'Battery' : 'Fuel', <Bar key="l" p={i.lvl} />],
          ['Device', `${g.imei} · ${g.sim} · firmware ${fwOf(f)}`],
        ]} />
      )
    case 'Inspection': {
      const pre = inspOf(f, 'pre')
      const post = inspOf(f, 'post')
      const m = (x, j) => (x ? (x.ok[j] ? <span className="text-ok">OK</span> : <span className="font-semibold text-accent">Issue</span>) : '—')
      return (
        <>
          <Table cols={['Checklist item', 'Pre-trip', 'Post-trip']}>{INSP.map((x, j) => <tr key={x}><Td>{x}</Td><Td>{m(pre, j)}</Td><Td>{m(post, j)}</Td></tr>)}</Table>
          <p className="mt-2 text-[13.5px] text-muted">Pre-trip: {pre ? `${fT(pre.t)} by ${pre.by}` : 'not done today'} · post-trip: {post ? fT(post.t) : 'not done'}. <Link to="/fleet-management/daily-inspection" className="font-semibold text-info">Daily inspection</Link></p>
        </>
      )
    }
    case 'Maintenance': {
      const H = svcHist(f)
      const J = JOBS.filter((j) => j.v === f.id)
      return (
        <>
          <KV rows={[['Next service', `${fmtN(f.next)} km (${fmtN(f.next - f.odo)} km to go) · around ${fD(svcDate(f))}`], ['Interval', `${fmtN(SVCKM[cls])} km`]]} />
          <Table empty cols={['Date', 'Odometer#', 'Work', 'Workshop', 'Cost#']}>
            {J.map((j) => <tr key={j.id}><Td>{fD(j.t)}</Td><Td num>{fmtN(j.odo)}</Td><Td>{j.fault} <Badge tone={j.st === 'Closed' ? 'g' : 'y'}>{j.st}</Badge></Td><Td>{j.wk}</Td><Td num>{inr(jobCost(j))}</Td></tr>)}
            {H.map((x) => <tr key={x.km}><Td>{fD(x.t)}</Td><Td num>{fmtN(x.km)}</Td><Td>Periodic service · {x.items}</Td><Td>{x.wk}</Td><Td num>{inr(x.cost)}</Td></tr>)}
          </Table>
        </>
      )
    }
    case 'Expenses': {
      const F2 = fuelLog().filter((x) => x.veh === f.id)
      const ex = i.tr.filter((x) => rOK(x.etd ?? x.dep ?? Date.now())).map(expEst)
      const rep = svcHist(f).slice(0, 2).reduce((a, x) => a + x.cost, 0) + BD().filter((b) => b.veh === f.id).length * 4500 + accidents().filter((a) => a.veh === f.id).reduce((a, x) => a + (x.est || 0), 0)
      const fu = F2.reduce((a, x) => a + (x.amt || 0), 0) || ex.reduce((a, x) => a + x.fuel, 0) || Math.round(util(f).km * 7 * KMC(f) * 0.6)
      return <KV rows={[[ev ? 'Charging' : 'Fuel', inr(Math.round(fu))], ['Tolls', inr(Math.round(ex.reduce((a, x) => a + x.toll, 0)))], ['Parking', inr(Math.round(ex.reduce((a, x) => a + x.park, 0)) || (cls === '2W' ? 0 : 600))], ['Repairs', inr(rep)], ['Period', DATE_RANGES.find((r) => r[0] === rng)?.[1] ?? '']]} />
    }
    case 'Documents': {
      const p = pol(f)
      const permit = ['T14', 'T32', 'REEF', 'MINI', 'SPEC'].includes(cls)
      const rows = [
        ['Insurance', `${p.ins} · ${p.ty}`, f.ins],
        ['Registration (RC)', s.rc.replace('RC valid till ', ''), null],
        ['Fitness certificate', 'RTO fitness', f.fit],
        ['Pollution (PUC)', ev ? 'Not required for EV' : 'PUC certificate', ev ? null : ymd(day0() + Math.round(-5 + h01(`${f.id}puc`) * 180) * DAY)],
        ...(permit ? [['Goods permit', cls === 'T32' ? 'National permit' : 'State goods permit', ymd(day0() + Math.round(30 + h01(`${f.id}pm`) * 700) * DAY)]] : []),
      ]
      return <Table cols={['Document', 'Number or detail', 'Valid until', 'Status']}>{rows.map(([d, n, e]) => <tr key={d}><Td>{d}</Td><Td><small>{n}</small></Td><Td>{e ? fD(e) : '—'}</Td><Td>{e ? st(e) : <Badge tone="g">Valid</Badge>}</Td></tr>)}</Table>
    }
    case 'Incidents': {
      const B = BD().filter((b) => b.veh === f.id)
      const AC = accidents().filter((a) => a.veh === f.id)
      return B.length || AC.length ? (
        <Table cols={['Ref', 'Type', 'Where', 'When', 'Status']}>
          {B.map((b) => <tr key={b.id}><Td className="font-mono">{b.id}</Td><Td>Breakdown · {b.iss}</Td><Td><small>{b.loc}</small></Td><Td>{fT(b.t)}</Td><Td>{b.st}</Td></tr>)}
          {AC.map((a) => <tr key={a.id}><Td className="font-mono">{a.id}</Td><Td>Accident · {a.desc}</Td><Td><small>{a.loc}</small></Td><Td>{fT(a.t)}</Td><Td>{clmSt(a)}</Td></tr>)}
        </Table>
      ) : <Empty>No breakdowns, accidents or damage recorded</Empty>
    }
    case 'Utilization': {
      const u = util(f)
      const tr = i.tr.filter((x) => rOK(x.etd ?? x.dep ?? Date.now()))
      return <Kpis items={[{ v: `${u.u}%`, l: 'Utilisation' }, { v: `${fmtN(u.km)} km`, l: 'Loaded km per day' }, { v: `${u.idle} h`, l: 'Idle hours per day' }, cls === '2W' ? { v: NETWORK.orders.filter((o) => o.pod && (o.pod.rider ?? o.rider) === f.who && rOK(o.pod.t)).length, l: 'Productive drops' } : { v: tr.length, l: 'Productive trips' }]} />
    }
    default: {
      const c = tco(f)
      return <KV rows={[['Acquisition', inr(s.cost)], ['Book value', inr(Math.round(c.book))], ['Depreciation', `${inr(Math.round(c.dep))} a year`], ['Energy', `${inr(Math.round(c.eng))} a year`], ['Repairs and tyres', `${inr(Math.round(c.rep + c.tyr))} a year`], ['Insurance', `${inr(Math.round(c.ins))} a year`], ['Total cost per km', `₹${c.perKm.toFixed(2)}`]]} />
    }
  }
}

function SampleVehicleDetails() {
  const { V, scope } = useFleet(false)
  if (!V.length) return <Empty>No vehicles in scope</Empty>
  const f = V.find((x) => x.id === FLEET_UI.vd) ?? V[0]
  const t = FLEET_UI.vdT || 'Overview'
  return (
    <>
      <PageHead
        title={<span className="font-mono">{f.id}</span>}
        sub={`${f.t} · ${spec(f).make} · ${STATIONS[f.base]?.name ?? f.base}`}
        actions={<select aria-label="Vehicle" className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={f.id} onChange={(e) => { FLEET_UI.vd = e.target.value; bump() }}>{V.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.t}</option>)}</select>}
      />
      <Segment value={t} onChange={(k) => { FLEET_UI.vdT = k; bump() }} items={VDT.map((x) => [x, x])} />
      <Card title={t}><Tab f={f} t={t} rng={scope.rng} /></Card>
    </>
  )
}

// api mode: the live screen (components/LiveFleet.jsx); otherwise the reference sample
export default function VehicleDetails(props) {
  return USE_API ? <LiveVehicleDetails {...props} /> : <SampleVehicleDetails {...props} />
}
