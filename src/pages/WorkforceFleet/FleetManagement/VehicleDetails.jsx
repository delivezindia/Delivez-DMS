import { useState } from 'react'
import { Link } from 'react-router-dom'
import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fD, fT, inr } from '@/utils/format.js'
import { BD, DIMS, FLEET_UI, JOBS, SVCKM, WKS, accidents, baseName, clsName, clsOf, daysTo, day0, fInfo, gpsOf, inspItems, inspOf, isEV, jobCost, spec, tco, util } from './services/fleet.js'
import { Bar, KV, docTone, useFleet } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'

/* ---------- Vehicle details ---------- */
const VDT = ['Overview', 'Specifications', 'Allocation', 'Telemetry', 'Inspection', 'Maintenance', 'Expenses', 'Documents', 'Incidents', 'Utilization', 'Ownership costs']

export default function VehicleDetails() {
  const { V } = useFleet(false)
  const [tab, setTab] = useState('Overview')
  if (!V.length) return <><PageHead title="Vehicle details" /><Empty>No vehicles in this scope</Empty></>
  const f = V.find((x) => x.id === FLEET_UI.vd) ?? V[0]
  const i = fInfo(f)
  const s = spec(f)
  const g = gpsOf(f)
  const u = util(f)
  const c = tco(f)
  const body = {
    Overview: <KV rows={[['Vehicle ID', <span key="i" className="font-mono">VH-{10000 + Math.floor((f.id.charCodeAt(3) * 37) % 89999)}</span>], ['Registration', f.id], ['Type', `${clsName(clsOf(f))} · ${f.t}`], ['Ownership', f.own], ['Make and model', `${s.make} (${s.yr})`], ['Status', <Badge key="s" tone={i.av[1]}>{i.av[0]}</Badge>]]} />,
    Specifications: <KV rows={[['Payload · GVW', `${f.cap} ${clsOf(f) === '2W' ? 'drops' : 'kg'} · ${s.gvw}`], ['Dimensions', DIMS[clsOf(f)]], ['Fuel type', s.fuel], ['Chassis', s.chassis], ['Tyres', `${clsOf(f) === '2W' ? 2 : clsOf(f) === 'T32' ? 10 : 4}`]]} />,
    Allocation: <KV rows={[['Driver', i.drv], ['Hub', baseName(f.base)], ['Current trip', i.cur ? `${i.cur.id} · ${i.cur.st}` : i.run ? 'On delivery run' : 'None'], ['Availability', i.av[0]]]} />,
    Telemetry: <KV rows={[['GPS', `${i.gps} · ${g.st} · ping ${g.ping} min ago`], ['Speed', i.av[0] === 'In use' ? `${20 + (f.id.length % 30)} km/h` : '0 km/h'], ['Mileage', `${f.odo.toLocaleString('en-IN')} km`], [isEV(f) ? 'Battery' : 'Fuel', <Bar key="l" p={i.lvl} warn={i.lvl < 25} />], ['Device', `${g.imei} · ${g.sim}`]]} />,
    Inspection: (
      <>
        <Table cols={['Item', 'Pre-trip', 'Post-trip']}>
          {inspItems(f).map((it, n) => { const pre = inspOf(f, 'pre'); const post = inspOf(f, 'post'); const m = (x) => (x ? (x.ok[n] ? <span className="text-ok">OK</span> : <span className="font-semibold text-accent">Defect</span>) : '—'); return <tr key={it}><Td>{it}</Td><Td>{m(pre)}</Td><Td>{m(post)}</Td></tr> })}
        </Table>
        <p className="mt-2 text-[13.5px]"><Link to="/fleet-management/daily-inspection" className="font-semibold text-info">Record today’s inspection</Link></p>
      </>
    ),
    Maintenance: (
      <>
        <KV rows={[['Next service', `${f.next.toLocaleString('en-IN')} km (${(f.next - f.odo).toLocaleString('en-IN')} km left)`], ['Interval', `Every ${SVCKM[clsOf(f)].toLocaleString('en-IN')} km or 90 days`]]} />
        <Table cols={['Date', 'Odometer#', 'Work', 'Workshop', 'Cost#']}>
          {JOBS.filter((j) => j.v === f.id).map((j) => <tr key={j.id}><Td>{fT(j.t)}</Td><Td num>{j.odo.toLocaleString('en-IN')}</Td><Td>{j.fault} <Badge tone={j.st === 'Closed' ? 'g' : 'y'}>{j.st}</Badge></Td><Td>{j.wk}</Td><Td num>{inr(jobCost(j))}</Td></tr>)}
          {[1, 2].map((n) => <tr key={n}><Td>{fD(day0() - n * 95 * DAY)}</Td><Td num>{Math.max(0, f.odo - n * SVCKM[clsOf(f)]).toLocaleString('en-IN')}</Td><Td>Periodic service</Td><Td>{WKS[n % 2]}</Td><Td num>{inr(clsOf(f) === '2W' ? 1200 : 6500)}</Td></tr>)}
        </Table>
      </>
    ),
    Expenses: <KV rows={[[isEV(f) ? 'Charging' : 'Fuel', inr(c.eng / 12)], ['Tolls', inr(clsOf(f) === 'T32' ? c.kmy * 0.25 : 0)], ['Parking', inr(clsOf(f) === '2W' ? 0 : 1200)], ['Repairs', inr(c.rep / 12)], ['Period', 'Monthly average']]} />,
    Documents: (
      <Table cols={['Document', 'Valid till', 'Status']}>
        {[['Insurance', f.ins], ['Registration certificate', null], ['Fitness', f.fit], ...(isEV(f) ? [] : [['PUC', f.fit]]), ...(['T14', 'T32', 'REEF', 'MINI', 'SPEC'].includes(clsOf(f)) ? [['Goods permit', f.fit]] : [])].map(([l, d]) => (
          <tr key={l}><Td>{l}</Td><Td>{d ? fD(d) : s.rc.replace('RC valid till ', '')}</Td><Td>{d ? <Badge tone={docTone(d)}>{daysTo(d) < 0 ? 'Expired' : daysTo(d) < 30 ? 'Due soon' : 'Valid'}</Badge> : <Badge tone="g">Valid</Badge>}</Td></tr>
        ))}
      </Table>
    ),
    Incidents: (() => {
      const L = [...BD().filter((b) => b.veh === f.id).map((b) => [b.t, `Breakdown · ${b.iss}`, b.st]), ...accidents().filter((a) => a.veh === f.id).map((a) => [a.t, `Accident · ${a.desc}`, a.st])]
      return L.length ? <Table cols={['When', 'What', 'Status']}>{L.map((x) => <tr key={x[0] + x[1]}><Td>{fT(x[0])}</Td><Td>{x[1]}</Td><Td>{x[2]}</Td></tr>)}</Table> : <p className="text-muted">No breakdowns, accidents or damage recorded</p>
    })(),
    Utilization: <Kpis items={[{ v: `${u.u}%`, l: 'Utilisation' }, { v: u.km, l: 'Loaded km per day' }, { v: `${u.idle} h`, l: 'Idle hours per day' }, { v: i.tr.length || (i.run ? 1 : 0), l: 'Productive trips or runs' }]} />,
    'Ownership costs': <KV rows={[['Depreciation a year', inr(c.dep)], ['Fuel / energy a year', inr(c.eng)], ['Repairs a year', inr(c.rep)], ['Tyres a year', inr(c.tyr)], ['Insurance a year', inr(c.ins)], ['Total a year', <b key="t">{inr(c.tot)}</b>], ['Per km', `₹${c.perKm.toFixed(2)}`], ['Book value', inr(c.book)]]} />,
  }
  return (
    <>
      <PageHead
        title={<span className="font-mono">{f.id}</span>}
        sub={`${f.t} · ${s.make} · ${baseName(f.base)}`}
        actions={<label className="flex flex-col gap-1 text-[13.5px] text-muted">Vehicle<select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={f.id} onChange={(e) => { FLEET_UI.vd = e.target.value; bump() }}>{V.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.t}</option>)}</select></label>}
      />
      <Segment value={tab} onChange={setTab} items={VDT.map((t) => [t, t])} />
      <Card title={tab}>{body[tab]}</Card>
    </>
  )
}
