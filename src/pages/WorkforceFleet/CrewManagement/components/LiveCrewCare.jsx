// Crew management on live data (api mode), Group C2: asset allocation, training and certification, compliance, safety
// management, vehicle custody and payroll integration. Same screens and wording as the reference. Rules live on the
// server (Backend src/dms/services/crewCare.js): kit replacement by age, a year's certificate, the 5-year licence,
// incident and SOS steps, one vehicle per person at a time, pay periods locked before they go to HRMS.
// Vehicle custody asks for the odometer, charge or fuel and condition both ways (the reference fills them itself).
import { useCallback, useState } from 'react'
import { CFG } from '@/data/admin.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { crewApi } from '@/services/dmsApi.js'
import { useLive, useStep, Waiting } from '@/pages/OrderToDelivery/TransportManagement/components/LiveTransport.jsx'
import { lcAgo } from '@/pages/OrderToDelivery/CourierBags/components/parts.jsx'
import { Badge, Button, Card, Chip, Field, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fD, fT, inr } from '@/utils/format.js'
import { hrs } from '../services/crew.js'
import { sel, spaced } from './parts.jsx'

const NA = '—'
const DAY = 864e5
const RNG = { today: 1, yday: 2, '7d': 7, '30d': 30, all: 90 }
const NEED = { cold: 'Cold Chain', med: 'Medical & Pharmaceutical', fragile: 'Fragile & White Glove', hv: 'High-Value Secure', conf: 'Confidential Documents', drone: 'Hybrid Drone Delivery' }
const ms = (s) => new Date(`${s}T00:00:00`).getTime()
const hm = (t) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false })
const istDay = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
// a vehicle still out from an earlier day shows the day too
const when = (t) => (istDay(t) === istDay(Date.now()) ? hm(t) : fT(new Date(t).getTime()))
const wait = (L, title, sub) => (!L.d ? <Waiting title={title} sub={sub} err={L.err} load={L.load} /> : null)
const Cap = ({ children }) => <p className="mt-2 text-[13.5px] text-muted">{children}</p>
// a certificate valid for less than 30 more days is "Expiring" (the reference's trLabel)
const trLabel = (t, today) => (t.st === 'Certified' && t.exp && ms(t.exp) - ms(today) < 30 * DAY ? 'Expiring' : t.st)

function useCare() {
  const fn = useCallback(() => crewApi.care(), [])
  return useLive(fn)
}

/* ---------- Asset allocation ---------- */
export function LiveAssetAllocation({ readOnly }) {
  const L = useCare()
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Asset allocation', 'Uniforms, helmets, handheld devices, delivery bags and other kit issued to each employee, with condition and replacement dates.')
  if (w) return w
  const { crew: C, assets: AS } = L.d
  const act = (c, k, action) => go(() => crewApi.asset(c.id, k, action), (r) => r?.msg || '')
  return (
    <>
      <PageHead title="Asset allocation" sub="Uniforms, helmets, handheld devices, delivery bags and other kit issued to each employee, with condition and replacement dates." />
      <Kpis items={AS.map(([k, l]) => ({ v: `${C.filter((c) => c.assets[k]?.st === 'Issued').length} / ${C.filter((c) => c.assets[k]).length}`, l }))} />
      <Card title="Kit by employee">
        <Table empty cols={['Employee', ...AS.map((a) => a[1])]}>
          {C.map((c) => (
            <tr key={c.id}>
              <Td><b>{c.name}</b><br /><small className="font-mono text-muted">{c.id} · {c.role}</small></Td>
              {AS.map(([k]) => {
                const a = c.assets[k]
                if (!a) return <Td key={k}><small>{NA}</small></Td>
                return (
                  <Td key={k} className="text-[12.5px]">
                    {a.st === 'Issued' ? <>
                      <span className="font-mono">{a.aid}</span><br />
                      <span className={a.due ? 'text-accent' : ''}>{a.due ? 'Replace due' : a.cond}</span>
                      {!readOnly && <><br /><LinkBtn className="text-[12px]" disabled={busy} onClick={() => act(c, k, 'return')}>Return</LinkBtn> · <LinkBtn className="text-[12px]" disabled={busy} onClick={() => act(c, k, 'lost')}>Lost</LinkBtn></>}
                    </> : <>
                      <Badge tone={a.st === 'Lost' ? 'r' : 'n'}>{a.st}</Badge>
                      {!readOnly && <><br /><LinkBtn className="text-[12px]" disabled={busy} onClick={() => act(c, k, 'issue')}>Issue</LinkBtn></>}
                    </>}
                  </Td>
                )
              })}
            </tr>
          ))}
        </Table>
        <Cap>Replacement due by age: uniforms and bags 12 months, power banks 18, helmets 24, devices 36. Lost items are reported to HRMS for recovery per policy.</Cap>
      </Card>
    </>
  )
}

/* ---------- Training and certification ---------- */
export function LiveTraining({ readOnly }) {
  const L = useCare()
  const { busy, go } = useStep(L.load)
  const [pick, setPick] = useState({})
  const w = wait(L, 'Training and certification', 'Service-specific skills and mandatory courses. Certificates expire after a year, and only certified crew can be assigned to specialised services.')
  if (w) return w
  const { crew: C, courses: CO, mandatory: MAN, today } = L.d
  const cnt = (f) => C.reduce((a, c) => a + CO.filter(([k]) => f(c.training[k])).length, 0)
  return (
    <>
      <PageHead title="Training and certification" sub="Service-specific skills and mandatory courses. Certificates expire after a year, and only certified crew can be assigned to specialised services." />
      <Kpis items={[{ v: cnt((t) => t.st === 'Certified'), l: 'Certificates held', tone: 'g' }, { v: cnt((t) => trLabel(t, today) === 'Expiring'), l: 'Expiring in 30 days' }, { v: cnt((t) => t.st === 'Expired'), l: 'Expired', tone: 'r' }, { v: cnt((t) => t.st === 'Enrolled'), l: 'Enrolled' }]} />
      <Card title="Courses">
        <Table empty cols={['Course', 'Required for', 'Certified#', 'Enrolled#', 'Next session']}>
          {CO.map(([k, l]) => (
            <tr key={k}>
              <Td><b>{l}</b></Td><Td><small>{NEED[k] ? `${NEED[k]} jobs` : MAN.includes(k) ? 'All riders (mandatory)' : 'Optional'}</small></Td>
              <Td num>{C.filter((c) => c.training[k].st === 'Certified').length}</Td><Td num>{C.filter((c) => c.training[k].st === 'Enrolled').length}</Td>
              <Td>{NA}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Crew">
        <Table empty cols={['Employee', 'Certified', 'Gaps', '']}>
          {C.map((c) => {
            const Lc = CO.map(([k, n]) => [k, n, c.training[k]])
            const gap = Lc.filter(([, , t]) => t.st !== 'Certified' || trLabel(t, today) === 'Expiring').filter(([k]) => c.role === 'Rider' || !['ride', 'cod'].includes(k))
            const k = gap.some(([x]) => x === pick[c.id]) ? pick[c.id] : gap[0]?.[0]
            const cert = Lc.filter(([, , t]) => t.st === 'Certified')
            return (
              <tr key={c.id}>
                <Td><b>{c.name}</b><br /><small className="text-muted">{c.role} · {c.hub.name}</small></Td>
                <Td>{cert.length ? spaced(cert.map(([x, n, t]) => <Chip key={x} tone={trLabel(t, today) === 'Expiring' ? 'er' : 'ok'}>{n}</Chip>)) : NA}</Td>
                <Td>{spaced(gap.slice(0, 4).map(([x, n, t]) => <Chip key={x}>{n} · {trLabel(t, today).toLowerCase()}</Chip>))}</Td>
                <Td>{gap.length > 0 && !readOnly && (
                  <div className="flex flex-nowrap items-center gap-1.5">
                    <select className={sel} value={k} onChange={(e) => setPick({ ...pick, [c.id]: e.target.value })} aria-label="Course">{gap.map(([x, n]) => <option key={x} value={x}>{n}</option>)}</select>
                    <Button small disabled={busy || c.training[k]?.st === 'Enrolled'} onClick={() => go(() => crewApi.train(c.id, k, false), (r) => r?.msg || '')}>Enrol</Button>
                    <Button small disabled={busy} onClick={() => go(() => crewApi.train(c.id, k, true), (r) => r?.msg || '')}>Mark passed</Button>
                  </div>
                )}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}

/* ---------- Compliance ---------- */
export function LiveCompliance({ readOnly }) {
  const L = useCare()
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Compliance', 'Driving licences, mandatory training and delivery certifications. Riders with an expired licence are not offered for dispatch; certifications decide who can do open-box, doorstep QC and B2B dock deliveries.')
  if (w) return w
  const { crew: C, trainings: TRN } = L.d
  const rows = C.map((c) => {
    const lic = c.licence
    const dl = lic?.days ?? null
    const tr = TRN.map((t) => [t, c.trainings[t]])
    const miss = tr.filter((x) => !x[1])
    return { c, lic, dl, tr, miss, bad: (dl != null && dl < 0) || miss.length > 0 }
  })
  return (
    <>
      <PageHead title="Compliance" sub="Driving licences, mandatory training and delivery certifications. Riders with an expired licence are not offered for dispatch; certifications decide who can do open-box, doorstep QC and B2B dock deliveries." />
      <Kpis items={[{ v: rows.filter((r) => !r.bad).length, l: 'Fully compliant', tone: 'g' }, { v: rows.filter((r) => r.dl != null && r.dl < 0).length, l: 'Licence expired', tone: 'r' }, { v: rows.filter((r) => r.dl != null && r.dl >= 0 && r.dl < 30).length, l: 'Licence due in 30 days' }, { v: rows.filter((r) => r.miss.length).length, l: 'Training overdue' }]} />
      <Card title="Crew">
        <Table empty cols={['Employee', 'Licence', 'Mandatory training', 'Certifications', '']}>
          {rows.map((r) => (
            <tr key={r.c.id} className={r.bad ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td><b>{r.c.name}</b><br /><small className="font-mono text-muted">{r.c.id} · {r.c.role} · {r.c.hub.name}</small></Td>
              <Td>{r.lic ? (r.lic.till ? <span className={r.dl < 0 ? 'text-accent' : r.dl < 30 ? 'text-[#b35c00]' : ''}>{fD(ms(r.lic.till))}{r.dl < 0 ? ' · expired' : r.dl < 30 ? ` · ${r.dl} d` : ''}</span> : NA) : <small>Not required</small>}</Td>
              <Td>{spaced(r.tr.map(([t, ok]) => <Chip key={t} tone={ok ? 'ok' : 'er'}>{t}</Chip>))}</Td>
              <Td>{r.c.role === 'Rider' ? '' : <small>{NA}</small>}</Td>
              <Td className="whitespace-nowrap">{!readOnly && <>
                {r.lic && (r.dl == null || r.dl < 30) && <Button small disabled={busy} onClick={() => go(() => crewApi.renewLicence(r.c.id), (x) => x?.msg || '')}>Licence renewed</Button>}
                {r.miss.length > 0 && <Button small disabled={busy} onClick={() => go(() => crewApi.complianceTraining(r.c.id), (x) => x?.msg || '')}>Training done</Button>}
              </>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}

/* ---------- Safety management ---------- */
export function LiveSafetyManagement({ readOnly }) {
  const L = useCare()
  const { busy, go } = useStep(L.load)
  const [f, setF] = useState({ c: '', ty: '', sev: 'Low' })
  const w = wait(L, 'Safety management', 'Emergency SOS from the crew app, incident reporting and safety compliance.')
  if (w) return w
  const { crew: C, incidents: I, sos: SO, incTypes, severities } = L.d
  const R = C.filter((c) => c.role === 'Rider')
  const serious = I.filter((i) => i.sev !== 'Low').sort((a, b) => (a.at < b.at ? 1 : -1))[0]
  const open = SO.filter((s) => s.st !== 'Resolved').length
  const cid = C.some((c) => c.id === f.c) ? f.c : C[0]?.id ?? ''
  const ty = incTypes.includes(f.ty) ? f.ty : incTypes[0]
  return (
    <>
      <PageHead title="Safety management" sub="Emergency SOS from the crew app, incident reporting and safety compliance." />
      <Kpis items={[
        { v: open, l: 'Active SOS', tone: open ? 'r' : '' },
        { v: I.filter((x) => x.st !== 'Closed').length, l: 'Incidents open' },
        { v: serious ? `${Math.floor((Date.now() - new Date(serious.at).getTime()) / DAY)} days` : NA, l: 'Since last serious incident' },
        { v: `${Math.round((R.filter((c) => c.training.ride.st === 'Certified').length / Math.max(1, R.length)) * 100)}%`, l: 'Safety trained' },
        { v: `${Math.round((R.filter((c) => c.assets.hel?.st === 'Issued').length / Math.max(1, R.length)) * 100)}%`, l: 'Helmet issued' },
      ]} />
      <Card title="SOS alerts">
        <Table empty cols={['Alert', 'Employee', 'Location', 'Raised', 'Reason', 'Status', '']}>
          {SO.slice().reverse().map((s) => (
            <tr key={s.id} className={s.st === 'Active' ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td className="font-mono">{s.id}</Td><Td><b>{s.name || NA}</b><br /><small className="text-muted">{CFG.support}</small></Td><Td>{s.loc}</Td><Td>{lcAgo(new Date(s.at).getTime())} ago</Td><Td>{s.why}</Td>
              <Td><Badge tone={s.st === 'Resolved' ? 'g' : s.st === 'Help on the way' ? 'y' : 'r'}>{s.st}</Badge></Td>
              <Td>{!readOnly && (s.st === 'Active' ? <Button small variant="red" disabled={busy} onClick={() => go(() => crewApi.sosHelp(s.id), (r) => r?.msg || '')}>Dispatch help</Button> : s.st !== 'Resolved' ? <Button small disabled={busy} onClick={() => go(() => crewApi.sosResolve(s.id))}>Resolve</Button> : null)}</Td>
            </tr>
          ))}
        </Table>
        <Cap>SOS from the crew app shares live location with the station supervisor and the 24×7 safety desk.</Cap>
      </Card>
      <Card title="Incidents">
        <Table empty cols={['Ref', 'Employee', 'Type', 'Severity', 'Where', 'When', 'Action taken', 'Status', '']}>
          {I.slice().reverse().map((x) => (
            <tr key={x.id}>
              <Td className="font-mono">{x.id}</Td><Td>{x.name || NA}</Td><Td>{x.type}</Td><Td><Badge tone={x.sev === 'High' ? 'r' : x.sev === 'Medium' ? 'y' : 'n'}>{x.sev}</Badge></Td>
              <Td>{x.loc}</Td><Td>{fD(new Date(x.at).getTime())}</Td><Td><small>{x.act}</small></Td><Td>{x.st}</Td>
              <Td>{x.st !== 'Closed' && !readOnly && <Button small disabled={busy} onClick={() => go(() => crewApi.closeIncident(x.id))}>Close</Button>}</Td>
            </tr>
          ))}
        </Table>
        {!readOnly && (
          <>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-[13px] text-muted">Employee<select className={inputCls} value={cid} onChange={(e) => setF({ ...f, c: e.target.value })}>{C.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="flex flex-col gap-1 text-[13px] text-muted">Type<select className={inputCls} value={ty} onChange={(e) => setF({ ...f, ty: e.target.value })}>{incTypes.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label className="flex flex-col gap-1 text-[13px] text-muted">Severity<select className={inputCls} value={f.sev} onChange={(e) => setF({ ...f, sev: e.target.value })}>{severities.map((x) => <option key={x}>{x}</option>)}</select></label>
            </div>
            <Button variant="primary" className="mt-2" disabled={!cid || busy} onClick={() => go(() => crewApi.incident({ empCode: cid, type: ty, severity: f.sev }), (r) => r?.msg || '')}>Report incident</Button>
          </>
        )}
      </Card>
    </>
  )
}

/* ---------- Vehicle custody ---------- */
function CustodyDialog({ mode, f: v, crew, onClose, go }) {
  const back = mode === 'return'
  const people = crew.filter((c) => c.hubId === v.hub.id)
  const [x, setX] = useState({ emp: people.some((c) => c.id === v.rider?.id) ? v.rider.id : people[0]?.id ?? '', odo: String(back ? v.v.out.odo : v.odo), level: '', cond: 'OK' })
  const set = (k) => (e) => setX({ ...x, [k]: e.target.value })
  const save = async () => {
    const body = { odo: Number(x.odo), level: x.level === '' ? null : Number(x.level), cond: x.cond }
    const r = await go(() => (back ? crewApi.returnVehicle(v.regNo, body) : crewApi.issueVehicle(v.regNo, { ...body, empCode: x.emp })), (y) => y?.msg || '')
    if (r) onClose()
  }
  const label = back ? 'Return' : 'Issue'
  return (
    <Modal title={`${label} · ${v.regNo}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!back && !x.emp} onClick={save}>{label}</Button></>}>
      {!back && <Field label="Issued to"><select className={inputCls} value={x.emp} onChange={set('emp')}>{people.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
      <Field label="Odometer (km)"><input className={inputCls} value={x.odo} onChange={set('odo')} inputMode="numeric" autoComplete="off" /></Field>
      <Field label="Charge or fuel %"><input className={inputCls} value={x.level} onChange={set('level')} inputMode="numeric" autoComplete="off" /></Field>
      <Field label="Condition"><input className={inputCls} value={x.cond} onChange={set('cond')} autoComplete="off" /></Field>
    </Modal>
  )
}

export function LiveVehicleCustody({ readOnly }) {
  const fn = useCallback(() => crewApi.custody(), [])
  const L = useLive(fn)
  const { busy, go } = useStep(L.load)
  const [dlg, setDlg] = useState(null)
  const w = wait(L, 'Vehicle custody', 'Company vehicles issued to crew at the start of a shift and returned at the end, with odometer, charge or fuel and condition both ways.')
  if (w) return w
  const F = L.d.vehicles
  const dmg = (v) => v?.back && v.back.cond !== 'OK'
  return (
    <>
      <PageHead title="Vehicle custody" sub="Company vehicles issued to crew at the start of a shift and returned at the end, with odometer, charge or fuel and condition both ways." />
      <Kpis items={[
        { v: F.filter((x) => x.v && !x.v.back).length, l: 'With crew now' }, { v: F.filter((x) => x.v?.back).length, l: 'Returned today' },
        { v: F.filter((x) => !x.v).length, l: 'In yard' }, { v: F.filter((x) => dmg(x.v)).length, l: 'Returned with damage', tone: 'r' },
      ]} />
      <Card title="Today">
        <Table cols={['Vehicle', 'Type', 'Issued to', 'Issued', 'Returned', 'Km#', '']}>
            {F.map((f) => {
              const v = f.v
              return (
                <tr key={f.regNo} className={dmg(v) ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td className="font-mono"><b>{f.regNo}</b></Td><Td>{f.type}</Td><Td>{v?.who || NA}</Td>
                  <Td className="text-[13px]">{v ? `${when(v.out.t)} · ${v.out.odo.toLocaleString('en-IN')} km · ${v.out.lvl}%` : NA}</Td>
                  <Td className="text-[13px]">{v ? (v.back ? <>{when(v.back.t)} · {v.back.lvl}% · {v.back.cond}</> : <Badge tone="y">With crew</Badge>) : NA}</Td>
                  <Td num>{v?.back ? v.back.odo - v.out.odo : NA}</Td>
                  <Td>{!v ? (f.st !== 'Active' ? <Badge tone="r">{f.st === 'Maintenance' ? 'In workshop' : f.st}</Badge> : !readOnly && <Button small variant="primary" disabled={busy} onClick={() => setDlg({ mode: 'issue', f })}>Issue</Button>) : !readOnly && !v.back && <Button small disabled={busy} onClick={() => setDlg({ mode: 'return', f })}>Return</Button>}</Td>
                </tr>
              )
            })}
        </Table>
      </Card>
      {dlg && <CustodyDialog mode={dlg.mode} f={dlg.f} crew={L.d.crew} go={go} onClose={() => setDlg(null)} />}
    </>
  )
}

/* ---------- Payroll integration ---------- */
export function LivePayrollRecon({ readOnly }) {
  const { scope } = useNetwork()
  const days = RNG[scope.rng] ?? 7
  const fn = useCallback(() => crewApi.payroll(days), [days])
  const L = useLive(fn)
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Payroll integration', 'DMS sends attendance, overtime hours, allowance eligibility and incentive bands to HR. Salaries and payouts are calculated in the HR and finance systems, never per delivery.')
  if (w) return w
  const d = L.d
  const month = d.month.split(' ')[0]
  const step = (role, from, action) => go(() => crewApi.payCycle({ role, from, action }), (r) => r?.msg || '')
  return (
    <>
      <PageHead title="Payroll integration" sub="DMS sends attendance, overtime hours, allowance eligibility and incentive bands to HR. Salaries and payouts are calculated in the HR and finance systems, never per delivery." actions={!readOnly && <Button variant="yellow" disabled={busy} onClick={() => go(() => crewApi.payInputs(), (r) => r?.msg || '')}>Send {month} inputs to HR</Button>} />
      <Card title="Payroll reconciliation">
        <Table empty cols={['Employee', 'Period', 'Approved duty hours#', 'Overtime#', 'Incentive eligible', 'HRMS sync']}>
          {d.recon.map((x) => <tr key={x.id}><Td><b>{x.name}</b><br /><small className="font-mono text-muted">{x.id}</small></Td><Td><small>{fD(ms(x.from))} – {fD(ms(x.to))}</small></Td><Td num>{hrs(x.hours)}</Td><Td num>{hrs(x.ot)}</Td><Td>{x.incentive ? 'Yes' : NA}</Td><Td><Badge tone={/HRMS/.test(x.sync) ? 'g' : 'y'}>{x.sync}</Badge></Td></tr>)}
        </Table>
        <Cap>Pay periods (weekly, fortnightly or monthly) are configured in the HRMS. The DMS supplies approved operational data and is not the payroll ledger.</Cap>
      </Card>
      <Card title="Payroll cycles">
        {d.cycles.map((cy) => {
          const r = cy.role
          return (
            <div key={r} className="mb-4">
              <h3 className="mb-1.5 mt-2.5 font-semibold">{r}s · {d.pcyc[r][0]} <small className="font-normal text-muted">{d.pcyc[r][1]}</small></h3>
              <Table empty cols={['Period', 'Employees#', 'Attendance verified', 'Status', '']}>
                {cy.periods.map((p) => (
                  <tr key={p.from}>
                    <Td>{fD(ms(p.from))} – {fD(ms(p.to))}{p.cur && <> <Chip>Current</Chip></>}</Td><Td num>{cy.employees}</Td>
                    <Td>{p.verified == null ? NA : p.cur ? `${p.verified}% today` : `${p.verified}%`}</Td>
                    <Td><Badge tone={p.status.startsWith('Ack') ? 'g' : p.status === 'Open' ? 'n' : 'y'}>{p.status}</Badge></Td>
                    <Td>{p.status === 'Ready to verify' ? !readOnly && d.canLock && <Button small disabled={busy} onClick={() => step(r, p.from, 'verify')}>Verify and lock</Button> : p.status === 'Open' && p.cur ? <small className="text-muted">Closes {fD(ms(p.to))}</small> : p.status === 'Verified' ? !readOnly && d.canLock && <Button small variant="primary" disabled={busy} onClick={() => step(r, p.from, 'send')}>Send to HRMS</Button> : null}</Td>
                  </tr>
                ))}
              </Table>
            </div>
          )
        })}
        <Cap>DMS locks verified attendance and hours for each cycle. HRMS runs payroll and statutory contributions (PF, ESI, PT).</Cap>
      </Card>
      <Card title="Inputs for HR payroll · month to date">
        <Table empty cols={['Employee', 'Role', 'Days present#', 'Overtime hours#', 'Allowances', 'Incentive band']}>
          {d.inputs.map((x) => (
            <tr key={x.id}>
              <Td><b>{x.name}</b><br /><small className="font-mono text-muted">{x.id}</small></Td><Td>{x.role}<br /><small className="text-muted">{x.hub.name}</small></Td><Td num>{x.present} / {x.days}</Td><Td num>{x.ot}</Td>
              <Td>{spaced(x.allowances.map((a) => <Chip key={a}>{a}</Chip>))}</Td>
              <Td>{x.band === '—' ? NA : <Badge tone={x.band === 'A' ? 'g' : x.band === 'B' ? 'y' : 'r'}>Band {x.band}</Badge>}</Td>
            </tr>
          ))}
        </Table>
        <Cap>Incentive bands come from first-attempt success and cash accuracy over the month. HR turns them into amounts.</Cap>
      </Card>
      <Card title="Crew operating cost">
        <Table empty cols={['Station', 'Crew#', 'Deliveries#', 'Crew cost#', 'Cost per delivery#']}>
          {d.cost.map((h) => <tr key={h.id}><Td>{h.name}</Td><Td num>{h.crew}</Td><Td num>{h.deliveries}</Td><Td num>{inr(h.cost)}</Td><Td num>{h.deliveries ? inr(h.cost / h.deliveries) : NA}</Td></tr>)}
        </Table>
        <Cap>Standard daily cost rates from finance (rider ₹1,100, sorter ₹900, supervisor ₹1,600) for the selected period. This is for productivity tracking, not payroll.</Cap>
      </Card>
      <Card title="Sent to HR">
        <Table empty cols={['Batch', 'Period', 'Employees#', 'Sent', 'Status']}>{d.batches.map((p) => <tr key={p.id}><Td className="font-mono">{p.id}</Td><Td>{p.period}</Td><Td num>{p.employees}</Td><Td>{fT(new Date(p.at).getTime())}</Td><Td><Badge tone="g">Accepted by HR</Badge></Td></tr>)}</Table>
      </Card>
    </>
  )
}
