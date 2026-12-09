import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { rVeh } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Card, Empty, Grid, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fD, fT, inr, pct } from '@/utils/format.js'
import { ASSETS, COURSES, attOn, dayTimes, CR_UI, DEPT, EDOCS, PCYC, RSK, SHC, SKN, ROLE_LABEL, astOf, attOf, attTone, cOf, day0, docOf, empId, hm, hrs, incidents, joinOf, licExp, licOk, needA, otEntries, quality, riderStats, rosOf, shiftOf, stnName, tasksOf, trLabel, trOf, tsOT, tsOf, vcOf, weeklyOff, wk0 } from './services/crew.js'
import { Avatar, KV, useCrew } from './components/parts.jsx'
import { DAY, SFT, dLabel } from './components/shared.jsx'

/* ---------- Crew profile ---------- */
const CRT = ['Overview', 'Employment', 'Attendance', 'Shift schedule', 'Assigned tasks', 'Vehicle', 'Assets', 'Skills', 'Performance', 'Incidents', 'Payroll interface', 'Documents']

function ProfileTab({ c, tab, orders }) {
  const sup = cOf(`${c.stn}-SUP`)
  if (tab === 'Overview')
    return (
      <div className="flex flex-wrap items-start gap-5">
        <Avatar c={c} />
        <KV rows={[['Employee ID', <span key="e" className="font-mono">{empId(c)}</span>], ['Name', c.n], ['Designation', ROLE_LABEL[c.r]], ['Assigned hub', stnName(c.stn)], ['Today', `${attOf(c)} · ${shiftOf(c)}`], ['Reports to', c.r === 'Supervisor' ? 'City operations manager' : sup?.n ?? '—']]} />
      </div>
    )
  if (tab === 'Employment') {
    const j = joinOf(c)
    const m = Math.round((Date.now() - j) / (30 * DAY))
    return <KV rows={[['Employment status', 'Active'], ['Type', 'Full-time employee on Delivez payroll'], ['Department', DEPT[c.r]], ['Joining date', fD(j)], ['Tenure', `${Math.floor(m / 12)} y ${m % 12} m`], ['Payroll cycle', `${PCYC[c.r][0]} · ${PCYC[c.r][1]}`], ['HR system of record', 'Delivez HRMS']]} />
  }
  if (tab === 'Attendance')
    return (
      <Table cols={['Date', 'Status', 'Check-in', 'Check-out', 'Break#', 'Overtime#']}>
        {Array.from({ length: 7 }, (_, i) => day0() - i * DAY).map((d, i) => {
          const a = attOn(c, d)
          const t = i === 0 ? tsOf(c) : dayTimes(c, d)
          const ot = i === 0 ? tsOT(t) : t?.ot ?? 0
          return (
            <tr key={d}>
              <Td>{dLabel(d)}</Td><Td><Badge tone={attTone(a)}>{a}</Badge></Td>
              <Td>{t ? hm(t.in) : '—'}</Td>
              <Td>{t ? (t.out ? hm(t.out) : 'On duty') : '—'}</Td>
              <Td num>{t ? '30 min' : '—'}</Td><Td num>{ot ? hrs(ot) : '—'}</Td>
            </tr>
          )
        })}
      </Table>
    )
  if (tab === 'Shift schedule')
    return (
      <>
        <KV rows={[['Usual shift', shiftOf(c)], ['Weekly off', weeklyOff(c)], ['Overtime last 7 days', hrs(otEntries([c.stn]).filter((e) => e.c.id === c.id).reduce((a, e) => a + e.ot, 0))]]} />
        <div className="mt-3 grid grid-cols-7 gap-1 sm:grid-cols-14">
          {Array.from({ length: 14 }, (_, i) => wk0() + i * DAY).map((d) => {
            const r = rosOf(c, d)
            return <div key={d} className={`rounded-md p-1.5 text-center text-[12px] ${SFT[r]} ${d === day0() ? 'ring-2 ring-ink' : ''}`}>{new Date(d).toLocaleDateString('en-IN', { weekday: 'short' })}<br /><b>{SHC[r]}</b></div>
          })}
        </div>
      </>
    )
  if (tab === 'Assigned tasks') {
    const T = tasksOf(c)
    if (c.r !== 'Rider' && !T.tr.length) return <p className="text-muted">{c.r === 'Supervisor' ? 'Supervises the station team; no delivery tasks.' : 'Works the sort line; tasks come from the hub sort plan.'}</p>
    return (
      <Grid cols="g3">
        <Card title={`Deliveries · ${T.del.length}`}>{T.del.length ? <ul className="text-[14px]">{T.del.map((o) => <li key={o.id}><AwbLink o={o} /> · {o.pin}</li>)}</ul> : <p className="text-muted">None out</p>}</Card>
        <Card title={`Pickups · ${T.pk.length}`}>{T.pk.length ? <ul className="text-[14px]">{T.pk.map((p) => <li key={p.id}>{p.id} · {p.mer}</li>)}</ul> : <p className="text-muted">None assigned</p>}</Card>
        <Card title={`Transfers · ${T.tr.length}`}>{T.tr.length ? <ul className="text-[14px]">{T.tr.map((t) => <li key={t.id}>{t.id} · {t.st}</li>)}</ul> : <p className="text-muted">None</p>}</Card>
      </Grid>
    )
  }
  if (tab === 'Vehicle') {
    const f = rVeh(c.n, c.stn)
    if (!f) return <p className="text-muted">No company vehicle assigned.</p>
    const v = vcOf(f)
    return (
      <>
        <KV rows={[['Vehicle', `${f.id} · ${f.t}`], ['Ownership', 'Delivez owned'], ['Status', f.st], ['Odometer', f.odo ? `${f.odo.toLocaleString('en-IN')} km` : '—']]} />
        <Table cols={['Date', 'Issued', 'Returned', 'Condition']}>
          {v && <tr><Td>Today</Td><Td>{hm(v.out.t)} · {v.out.lvl}%</Td><Td>{v.back ? `${hm(v.back.t)} · ${v.back.lvl}%` : 'With crew'}</Td><Td>{v.back?.cond ?? '—'}</Td></tr>}
          {[1, 2, 3, 4, 5].map((i) => <tr key={i}><Td>{dLabel(day0() - i * DAY)}</Td><Td>06:5{i} · {80 + i * 3}%</Td><Td>14:3{i} · {20 + i * 5}%</Td><Td>OK</Td></tr>)}
        </Table>
      </>
    )
  }
  if (tab === 'Assets')
    return (
      <Table cols={['Asset', 'Asset ID', 'Issued', 'Condition']}>
        {ASSETS.filter(([k]) => needA(c, k)).map(([k, l]) => { const a = astOf(c, k); return <tr key={k}><Td>{l}</Td><Td className="font-mono">{a.aid ?? '—'}</Td><Td>{a.t ? fD(a.t) : a.st}</Td><Td>{a.cond ?? '—'}</Td></tr> })}
      </Table>
    )
  if (tab === 'Skills')
    return (
      <Table cols={['Skill or course', 'Status']}>
        {c.r === 'Rider' && <tr><Td>Driving licence</Td><Td><Badge tone={licOk(c.n) ? 'g' : 'r'}>{licOk(c.n) ? `Valid till ${fD(licExp(c.n))}` : 'Expired'}</Badge></Td></tr>}
        {c.r === 'Rider' && Object.entries(SKN).map(([k, l]) => <tr key={k}><Td>{l}</Td><Td><Badge tone={RSK(c.n)[k] ? 'g' : 'n'}>{RSK(c.n)[k] ? 'Qualified' : 'Not qualified'}</Badge></Td></tr>)}
        {COURSES.map(([k, l]) => { const t = trOf(c, k); return <tr key={k}><Td>{l}</Td><Td><Badge tone={t.st === 'Certified' ? 'g' : t.st === 'Expired' ? 'r' : t.st === 'Enrolled' ? 'y' : 'n'}>{trLabel(t)}</Badge></Td></tr> })}
      </Table>
    )
  if (tab === 'Performance') {
    if (c.r !== 'Rider') return <KV rows={[['Shifts on time', pct(90 + Math.round((c.id.length % 9)))], ['Sort accuracy', c.r === 'Sorter' ? '99.2%' : '—'], ['Safety incidents', incidents().filter((x) => x.c === c.id).length]]} />
    const s = riderStats(c, orders)
    const q = quality(c)
    return (
      <>
        <Kpis items={[{ v: pct(s.fa), l: 'Delivery success' }, { v: s.perHr, l: 'Drops per working hour' }, { v: q.q, l: 'Quality score' }, { v: incidents().filter((x) => x.c === c.id).length, l: 'Safety incidents' }]} />
        <KV rows={[['Delivered', s.del], ['On-time vs SLA', pct(s.sla)], ['Customer rating', `★ ${s.rt} (${s.cnt})`], ['POD compliance', `${q.pc}%`], ['Score', s.score]]} />
      </>
    )
  }
  if (tab === 'Incidents') {
    const I = incidents().filter((x) => x.c === c.id)
    return I.length ? <Table cols={['Ref', 'Type', 'Severity', 'When', 'Status']}>{I.map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{x.ty}</Td><Td>{x.sev}</Td><Td>{fT(x.t)}</Td><Td>{x.st}</Td></tr>)}</Table> : <p className="text-muted">No accidents, complaints, emergencies or investigations</p>
  }
  if (tab === 'Payroll interface') {
    const s = c.r === 'Rider' ? riderStats(c, orders) : null
    const pres = 20 + (c.id.length % 5)
    return <KV rows={[['Pay period', PCYC[c.r][1]], ['Approved attendance', `${pres} days`], ['Approved duty hours', `${pres * 8} h`], ['Overtime hours', hrs(otEntries([c.stn]).filter((e) => e.c.id === c.id).reduce((a, e) => a + e.ot, 0))], ['Eligible incentive', s ? inr(Math.max(0, s.del - pres * 12) * 8) : 'Not applicable'], ['HRMS sync', 'Synced today 06:00']]} />
  }
  return (
    <Table cols={['Document', 'Status', 'Valid till']}>
      {EDOCS.map(([k, l]) => { const d = docOf(c, k); return <tr key={k}><Td>{l}</Td><Td><Badge tone={d.st === 'Verified' ? 'g' : d.st === 'Not required' ? 'n' : d.st === 'Pending' ? 'y' : 'r'}>{d.st}</Badge></Td><Td>{d.exp ? fD(d.exp) : '—'}</Td></tr> })}
    </Table>
  )
}

export default function CrewProfile() {
  const { C, orders } = useCrew()
  if (!C.length) return <><PageHead title="Crew profile" /><Empty>No crew in this scope</Empty></>
  const c = C.find((x) => x.id === CR_UI.p) ?? C[0]
  return (
    <>
      <PageHead
        title={c.n}
        sub={`${empId(c)} · ${ROLE_LABEL[c.r]} · ${stnName(c.stn)}. Delivez Crew are employees on payroll, not gig partners.`}
        actions={<label className="flex flex-col gap-1 text-[13.5px] text-muted">Employee
          <select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={c.id} onChange={(e) => { CR_UI.p = e.target.value; bump() }}>{C.map((x) => <option key={x.id} value={x.id}>{x.n} · {x.r} · {STATIONS[x.stn].name}</option>)}</select>
        </label>}
      />
      <Segment value={CR_UI.tab} onChange={(k) => { CR_UI.tab = k; bump() }} items={CRT.map((t) => [t, t])} />
      <Card title={CR_UI.tab}><ProfileTab c={c} tab={CR_UI.tab} orders={orders} /></Card>
    </>
  )
}
