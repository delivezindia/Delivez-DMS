import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { dest, fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { rVeh } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { clsOf } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { tickets } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fD, fT, fmtN, inr } from '@/utils/format.js'
import { ASSETS, COURSES, CR_UI, DEPT, EDOCS, PCYC, RSK, SKN, astOf, attOf, attOn, crew, dayTs, day0, docOf, empId, h01, hrs, incidents, joinOf, licExp, licOk, now, pcSt, periods, rosOf, shiftOf, sosList, stnName, tasksOf, trOf, vcOf } from './services/crew.js'
import { Avatar, KV, useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveCrewProfile } from './components/LiveCrew.jsx'

/* ---------- Crew profile ---------- */
const CRT = ['Overview', 'Employment', 'Attendance', 'Shift schedule', 'Assigned tasks', 'Vehicle', 'Assets', 'Skills', 'Performance', 'Incidents', 'Payroll interface', 'Documents']
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const desig = (c) => (c.r === 'Rider' ? 'Delivery associate' : c.r === 'Sorter' ? 'Sort associate' : 'Station supervisor')
const tm = (t) => fT(t).split(', ').pop()
const slaL = (o) => {
  const h = (o.sla - now()) / 36e5
  return h < 0 ? <span className="text-accent">{Math.round(-h)} h late</span> : `${Math.round(h)} h left`
}
const docTone = (s) => (s === 'Verified' ? 'g' : s === 'Expired' ? 'r' : s === 'Not required' ? 'n' : 'y')

function ProfileTab({ c, tab }) {
  const rider = c.r === 'Rider'
  const f = rider ? rVeh(c.n, c.stn) : null
  const sup = crew().find((x) => x.stn === c.stn && x.r === 'Supervisor')
  if (tab === 'Overview')
    return (
      <div className="flex flex-wrap items-start gap-5">
        <Avatar c={c} />
        <KV rows={[['Employee ID', <span key="e" className="font-mono">{empId(c)}</span>], ['Name', c.n], ['Designation', desig(c)], ['Assigned hub', stnName(c.stn)], ['Today', `${attOf(c)} · ${shiftOf(c)}`], ['Reports to', sup && sup !== c ? sup.n : 'City operations manager']]} />
      </div>
    )
  if (tab === 'Employment') {
    const j = joinOf(c)
    const ten = now() - j
    return <KV rows={[['Employment status', attOf(c) === 'On leave' ? 'Active · on approved leave' : 'Active'], ['Employment type', 'Full-time employee on Delivez payroll'], ['Department', DEPT[c.r]], ['Joining date', fD(j)], ['Tenure', `${Math.floor(ten / (365 * DAY))} years ${Math.floor((ten % (365 * DAY)) / (30 * DAY))} months`], ['Payroll cycle', `${PCYC[c.r][0]} · ${PCYC[c.r][1]}`], ['HR system of record', 'HRMS (employee master, salary, statutory)']]} />
  }
  if (tab === 'Attendance')
    return (
      <Table empty cols={['Date', 'Status', 'Check-in', 'Check-out', 'Break#', 'Overtime#']}>
        {Array.from({ length: 7 }, (_, i) => day0() - i * DAY).map((d) => {
          const a = attOn(c, d)
          const t = dayTs(c, d)
          return (
            <tr key={d}>
              <Td>{fD(d)}</Td><Td><Badge tone={a === 'Present' ? 'g' : a === 'Late' ? 'y' : a === 'Weekly off' ? 'n' : 'r'}>{a}</Badge></Td>
              <Td>{t ? tm(t.in) : '—'}</Td>
              <Td>{t && t.out ? tm(t.out) : t ? 'On duty' : '—'}</Td>
              <Td num>{t ? `${Math.round(t.br)} min` : '—'}</Td><Td num>{t && t.ot ? hrs(t.ot) : '—'}</Td>
            </tr>
          )
        })}
      </Table>
    )
  if (tab === 'Shift schedule') {
    const D = Array.from({ length: 14 }, (_, i) => day0() + i * DAY)
    const ot = Array.from({ length: 7 }, (_, i) => dayTs(c, day0() - i * DAY)).reduce((a, t) => a + (t ? t.ot : 0), 0)
    const LB = { M: 'Morning', E: 'Evening', N: 'Night', OFF: 'Off', LV: 'Leave' }
    return (
      <>
        <KV rows={[['Usual shift', shiftOf(c)], ['Weekly off', DAYS[Math.floor(h01(`${c.id}wo`) * 7)]], ['Overtime last 7 days', hrs(ot)]]} />
        <div className="mt-3 grid grid-cols-7 gap-1">
          {D.map((d) => {
            const r = rosOf(c, d)
            return <div key={d} className={`rounded-md border border-line p-1.5 text-center ${r === 'OFF' || r === 'LV' ? 'bg-panel-2 text-muted' : 'bg-white'}`}><small className="block text-[12px] text-muted">{DAYS[(new Date(d).getDay() + 6) % 7]} {new Date(d).getDate()}</small><b className="text-[13px]">{LB[r] || r}</b></div>
          })}
        </div>
      </>
    )
  }
  if (tab === 'Assigned tasks') {
    const T = tasksOf(c)
    if (!(rider || T.del.length || T.pk.length)) return <Empty>{c.r === 'Sorter' ? 'Works sort lines; tasks are assigned by bay in Hub Operations.' : 'Supervises the station; no delivery tasks.'}</Empty>
    return (
      <>
        <Card title={`Deliveries · ${T.del.length}`}>{T.del.length ? <Table cols={['Shipment', 'Address', 'SLA']}>{T.del.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td><small>{o.pin}</small></Td><Td>{slaL(o)}</Td></tr>)}</Table> : <Empty>No deliveries out now</Empty>}</Card>
        <Card title={`Pickups · ${T.pk.length}`}>{T.pk.length ? <Table cols={['Pickup', 'Merchant', 'Window']}>{T.pk.map((p) => <tr key={p.id}><Td className="font-mono">{p.id}</Td><Td>{p.mer}</Td><Td>{p.win || p.slot}</Td></tr>)}</Table> : <Empty>No pickups assigned</Empty>}</Card>
        <Card title={`Transfers · ${T.tr.length}`}>{T.tr.length ? <Table cols={['Trip', 'Route']}>{T.tr.map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{dest(x.to)}</Td></tr>)}</Table> : <Empty>No transfers</Empty>}</Card>
      </>
    )
  }
  if (tab === 'Vehicle') {
    if (!f) return <Empty>No company vehicle assigned</Empty>
    const vc = vcOf(f)
    const H = Array.from({ length: 5 }, (_, i) => {
      const d = day0() - (i + 1) * DAY
      return ['M', 'E', 'N'].includes(rosOf(c, d)) ? [d, f.odo - Math.round((i + 1) * (40 + h01(f.id + i) * 40))] : null
    }).filter(Boolean)
    return (
      <>
        <KV rows={[['Vehicle', <><span className="font-mono">{f.id}</span> · {f.t}</>], ['Ownership', f.own], ['Status', f.st], ['Odometer', `${fmtN(f.odo)} km`]]} />
        <Table empty cols={['Date', 'Handed out', 'Returned', 'Condition']}>
          {vc && <tr><Td>Today</Td><Td>{tm(vc.out.t)} · {fmtN(vc.out.odo)} km · {vc.out.lvl}%</Td><Td>{vc.back ? `${tm(vc.back.t)} · ${fmtN(vc.back.odo)} km · ${vc.back.lvl}%` : 'With rider'}</Td><Td>{vc.back ? vc.back.cond : '—'}</Td></tr>}
          {H.map(([d, o]) => <tr key={d}><Td>{fD(d)}</Td><Td>{fmtN(o)} km</Td><Td>{fmtN(o + Math.round(30 + h01(f.id + d) * 50))} km</Td><Td>OK</Td></tr>)}
        </Table>
      </>
    )
  }
  if (tab === 'Assets')
    return (
      <Table empty cols={['Asset', 'Asset ID', 'Issued', 'Condition']}>
        {ASSETS.map(([k, l]) => { const a = astOf(c, k); return <tr key={k}><Td>{l}</Td><Td className="font-mono">{a.aid || '—'}</Td><Td>{a.t ? fD(a.t) : <span className="text-[#b35c00]">Not issued</span>}</Td><Td>{a.cond || '—'}</Td></tr> })}
      </Table>
    )
  if (tab === 'Skills') {
    const lic = licExp(c.n)
    return (
      <Table empty cols={['Training or certification', 'Status', 'Valid until']}>
        {COURSES.map(([k, l]) => { const x = trOf(c, k); return <tr key={k}><Td>{l}</Td><Td><Badge tone={x.st === 'Certified' ? 'g' : x.st === 'Expired' ? 'r' : 'n'}>{x.st}</Badge></Td><Td>{x.exp ? fD(x.exp) : '—'}</Td></tr> })}
        {rider && <tr><Td>Vehicle qualification · {f && clsOf(f) !== '2W' ? 'LMV transport' : 'Two-wheeler (MCWG)'}</Td><Td><Badge tone={licOk(c.n) ? 'g' : 'r'}>{licOk(c.n) ? 'Valid licence' : 'Licence expired'}</Badge></Td><Td>{fD(lic)}</Td></tr>}
        {rider && Object.keys(SKN).map((k) => <tr key={k}><Td>{SKN[k]}</Td><Td>{RSK(c.n)[k] ? <Badge tone="g">Qualified</Badge> : <Badge tone="n">Not qualified</Badge>}</Td><Td>—</Td></tr>)}
      </Table>
    )
  }
  if (tab === 'Performance') {
    const inc = incidents().filter((i) => i.c === c.id).length
    if (!rider) return <KV rows={[['Shifts on time (30 days)', `${Math.round(88 + h01(`${c.id}pt`) * 11)}%`], ['Sort accuracy', `${(99 + h01(`${c.id}sa`)).toFixed(1)}%`], ['Safety incidents', inc]]} />
    const D = NETWORK.orders.filter((o) => o.pod && o.pod.rider === c.n)
    const N = NETWORK.orders.filter((o) => o.rider === c.n && o.st === 'NDR')
    const succ = D.length + N.length ? Math.round((D.length / (D.length + N.length)) * 100) : 0
    const cm = Math.floor(h01(`${c.n}cm`) * 3)
    return (
      <>
        <Kpis items={[{ v: `${succ}%`, l: 'Delivery success', tone: succ >= 90 ? 'g' : 'y' }, { v: (D.length / Math.max(1, 7 * 8)).toFixed(1), l: 'Drops per working hour' }, { v: `${Math.max(0, 100 - cm * 8)}`, l: 'Quality score' }, { v: inc ? 'Review' : 'Good', l: 'Safety', tone: inc ? 'y' : 'g' }]} />
        <KV rows={[['Delivered (7 days)', D.length], ['Failed attempts', N.length], ['Complaints', cm], ['Incidents', inc]]} />
      </>
    )
  }
  if (tab === 'Incidents') {
    const I = incidents().filter((i) => i.c === c.id)
    const SO = sosList().filter((x) => x.c === c.id)
    const TK = tickets().filter((x) => x.cat === 'Rider behaviour' && fo(x.o)?.pod?.rider === c.n)
    if (!(I.length || SO.length || TK.length)) return <Empty>No accidents, complaints, emergencies or investigations</Empty>
    return (
      <Table cols={['Ref', 'Type', 'Where or what', 'Status']}>
        {I.map((i) => <tr key={i.id}><Td className="font-mono">{i.id}</Td><Td>{i.ty}</Td><Td><small>{i.loc} · {i.act}</small></Td><Td>{i.st}</Td></tr>)}
        {SO.map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>Emergency (SOS)</Td><Td><small>{x.why}</small></Td><Td>{x.st}</Td></tr>)}
        {TK.map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>Customer complaint</Td><Td><small>{x.cat}</small></Td><Td>{x.st}</Td></tr>)}
      </Table>
    )
  }
  if (tab === 'Payroll interface') {
    const P = periods(c.r)
    const p = P[P.length - 1]
    const days = []
    for (let d = p[0]; d <= Math.min(p[1], day0()); d += DAY) days.push(d)
    const T = days.map((d) => dayTs(c, d))
    const pres = T.filter(Boolean).length
    const ot = T.reduce((a, t) => a + (t ? t.ot : 0), 0)
    const hh = T.reduce((a, t) => a + (t ? ((t.out || now()) - t.in) / 36e5 - t.br / 60 : 0), 0)
    const D = rider ? NETWORK.orders.filter((o) => o.pod && o.pod.rider === c.n && o.pod.t >= p[0]).length : 0
    const inc = rider ? Math.max(0, D - pres * 12) * 8 : 0
    return (
      <>
        <KV rows={[['Pay period', `${fD(p[0])} – ${fD(p[1])} (${PCYC[c.r][0].toLowerCase()})`], ['Approved attendance', `${pres} of ${days.length} days`], ['Approved duty hours', hrs(hh)], ['Overtime hours', hrs(ot)], ['Eligible incentive', rider ? `${D} deliveries · ${inc ? `${inr(inc)} (above daily target)` : 'below target'}` : 'Not applicable'], ['HRMS sync', pcSt(c.r, p, false)]]} />
        <p className="mt-2 text-[13.5px] text-muted">The DMS sends verified attendance, hours and incentive eligibility. Salary, deductions and statutory contributions are calculated in the HRMS.</p>
      </>
    )
  }
  return (
    <Table empty cols={['Document', 'Status', 'Expires']}>
      {EDOCS.map(([k, l]) => { const d = docOf(c, k); return <tr key={k}><Td>{l}</Td><Td><Badge tone={docTone(d.st)}>{d.st}</Badge></Td><Td>{d.exp ? fD(d.exp) : '—'}</Td></tr> })}
    </Table>
  )
}

function SampleCrewProfile() {
  const { C } = useCrew()
  let c = C.find((x) => x.id === CR_UI.p)
  if (!c) {
    c = C[0]
    CR_UI.p = c?.id ?? ''
  }
  if (!c) return <Empty>No crew in scope</Empty>
  const t = CR_UI.tab || 'Overview'
  const q = CR_UI.q.toLowerCase()
  return (
    <>
      <PageHead
        title={c.n}
        sub={`${empId(c)} · ${desig(c)} · ${stnName(c.stn)}. Delivez Crew are employees on payroll, not gig partners.`}
        actions={<select aria-label="Employee" className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={c.id} onChange={(e) => { CR_UI.p = e.target.value; bump() }}>{C.filter((x) => !q || x.n.toLowerCase().includes(q) || empId(x).toLowerCase().includes(q)).map((x) => <option key={x.id} value={x.id}>{x.n} · {x.r} · {STATIONS[x.stn].name}</option>)}</select>}
      />
      <Segment value={t} onChange={(k) => { CR_UI.tab = k; bump() }} items={CRT.map((x) => [x, x])} />
      <Card title={t}><ProfileTab c={c} tab={t} /></Card>
    </>
  )
}

// api mode: the live screen (components/LiveCrew.jsx); otherwise the reference sample
export default function CrewProfile(props) {
  return USE_API ? <LiveCrewProfile {...props} /> : <SampleCrewProfile {...props} />
}
