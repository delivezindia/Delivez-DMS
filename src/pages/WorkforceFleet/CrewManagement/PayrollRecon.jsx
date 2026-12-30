import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { rangeOK } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Chip, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fT, inr } from '@/utils/format.js'
import { COSTD, PAY, PCYC, attOf, dayTs, day0, empId, h01, hrs, idvOf, now, payCycle, payGo, pcKey, pcSt, periods, rStats, shiftOf, stnName, tsOT, tsOf, rOrders } from './services/crew.js'
import { say, spaced, useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LivePayrollRecon } from './components/LiveCrewCare.jsx'

const Cap = ({ children }) => <p className="mt-2 text-[13.5px] text-muted">{children}</p>

/* ---------- Payroll integration ---------- */
function SamplePayrollRecon({ readOnly }) {
  const { C, stations, scope, user } = useCrew()
  const rO = rOrders(scope.rng)
  const toast = useToast()
  const days = new Date(now()).getDate()
  const rows = C.map((c) => {
    const pr = Math.max(0, days - Math.floor(h01(`${c.id}ab`) * 3) - (attOf(c) === 'Absent' ? 1 : 0))
    const ot = +(h01(`${c.id}ot`) * 14 + tsOT(tsOf(c))).toFixed(1)
    const s = c.r === 'Rider' ? rStats(c.n, c.stn, rO) : null
    const band = !s || !s.del ? '—' : s.fa >= 90 && !s.short ? 'A' : s.fa >= 75 ? 'B' : 'C'
    return { c, pr, ot, band, night: shiftOf(c).startsWith('Night'), veh: c.r === 'Rider' }
  })
  const mult = scope.rng === 'today' ? 1 : 7
  return (
    <>
      <PageHead title="Payroll integration" sub="DMS sends attendance, overtime hours, allowance eligibility and incentive bands to HR. Salaries and payouts are calculated in the HR and finance systems, never per delivery." actions={!readOnly && <Button variant="yellow" onClick={() => say(toast, payGo(C.length))}>Send {new Date(now()).toLocaleString('en-IN', { month: 'long' })} inputs to HR</Button>} />
      <Card title="Payroll reconciliation">
        <Table empty cols={['Employee', 'Period', 'Approved duty hours#', 'Overtime#', 'Incentive eligible', 'HRMS sync']}>
          {C.slice(0, 30).map((c) => {
            const P = periods(c.r)
            const p = P[P.length - 2] || P[0]
            const D = []
            for (let d = p[0]; d <= Math.min(p[1], day0()); d += DAY) D.push(d)
            const T = D.map((d) => dayTs(c, d))
            const h = T.reduce((a, t) => a + (t ? ((t.out || now()) - t.in) / 36e5 - t.br / 60 : 0), 0)
            const ot = T.reduce((a, t) => a + (t ? t.ot : 0), 0)
            const st = pcSt(c.r, p, true)
            return <tr key={c.id}><Td><b>{c.n}</b><br /><small className="font-mono text-muted">{empId(c)}</small></Td><Td><small>{fD(p[0])} – {fD(p[1])}</small></Td><Td num>{hrs(h)}</Td><Td num>{hrs(ot)}</Td><Td>{c.r === 'Rider' ? 'Yes' : '—'}</Td><Td><Badge tone={/HRMS/.test(st) ? 'g' : 'y'}>{st}</Badge></Td></tr>
          })}
        </Table>
        <Cap>Pay periods (weekly, fortnightly or monthly) are configured in the HRMS. The DMS supplies approved operational data and is not the payroll ledger.</Cap>
      </Card>
      <Card title="Payroll cycles">
        {['Rider', 'Sorter', 'Supervisor'].map((r) => {
          const P = periods(r)
          const n = C.filter((c) => c.r === r).length
          return (
            <div key={r} className="mb-4">
              <h3 className="mb-1.5 mt-2.5 font-semibold">{r}s · {PCYC[r][0]} <small className="font-normal text-muted">{PCYC[r][1]}</small></h3>
              <Table empty cols={['Period', 'Employees#', 'Attendance verified', 'Status', '']}>
                {P.map((p, i) => {
                  const st = pcSt(r, p, i === P.length - 2 || (i === P.length - 1 && p[1] < day0()))
                  const cur = p[1] >= day0()
                  const k = pcKey(r, p)
                  return (
                    <tr key={k}>
                      <Td>{fD(p[0])} – {fD(p[1])}{cur && <> <Chip>Current</Chip></>}</Td><Td num>{n}</Td>
                      <Td>{cur ? `${Math.round((C.filter((c) => c.r === r && idvOf(c)?.ok).length / Math.max(1, n)) * 100)}% today` : '100%'}</Td>
                      <Td><Badge tone={st.startsWith('Ack') ? 'g' : st === 'Open' ? 'n' : 'y'}>{st}</Badge></Td>
                      <Td>{st === 'Ready to verify' ? !readOnly && <Button small onClick={() => say(toast, payCycle(k, 'Verified', user.name))}>Verify and lock</Button> : st === 'Open' && cur ? <small className="text-muted">Closes {fD(p[1])}</small> : st === 'Verified' ? !readOnly && <Button small variant="primary" onClick={() => say(toast, payCycle(k, 'Acknowledged by HRMS', user.name))}>Send to HRMS</Button> : null}</Td>
                    </tr>
                  )
                })}
              </Table>
            </div>
          )
        })}
        <Cap>DMS locks verified attendance and hours for each cycle. HRMS runs payroll and statutory contributions (PF, ESI, PT).</Cap>
      </Card>
      <Card title="Inputs for HR payroll · month to date">
        <Table empty cols={['Employee', 'Role', 'Days present#', 'Overtime hours#', 'Allowances', 'Incentive band']}>
          {rows.map((x) => (
            <tr key={x.c.id}>
              <Td><b>{x.c.n}</b><br /><small className="font-mono text-muted">{empId(x.c)}</small></Td><Td>{x.c.r}<br /><small className="text-muted">{STATIONS[x.c.stn].name}</small></Td><Td num>{x.pr} / {days}</Td><Td num>{x.ot}</Td>
              <Td>{spaced([x.veh && 'Vehicle and phone', x.night && 'Night shift', 'Meal'].filter(Boolean).map((a) => <Chip key={a}>{a}</Chip>))}</Td>
              <Td>{x.band === '—' ? '—' : <Badge tone={x.band === 'A' ? 'g' : x.band === 'B' ? 'y' : 'r'}>Band {x.band}</Badge>}</Td>
            </tr>
          ))}
        </Table>
        <Cap>Incentive bands come from first-attempt success and cash accuracy over the month. HR turns them into amounts.</Cap>
      </Card>
      <Card title="Crew operating cost">
        <Table empty cols={['Station', 'Crew#', 'Deliveries#', 'Crew cost#', 'Cost per delivery#']}>
          {stations.map((k) => {
            const K = C.filter((c) => c.stn === k)
            const cost = K.reduce((a, c) => a + COSTD[c.r], 0) * mult
            const del = NETWORK.orders.filter((o) => o.stn === k && o.st === 'DEL' && rangeOK(scope.rng, o.pod ? o.pod.t : o.created)).length
            return <tr key={k}><Td>{stnName(k)}</Td><Td num>{K.length}</Td><Td num>{del}</Td><Td num>{inr(cost)}</Td><Td num>{del ? inr(cost / del) : '—'}</Td></tr>
          })}
        </Table>
        <Cap>Standard daily cost rates from finance (rider ₹1,100, sorter ₹900, supervisor ₹1,600) for the selected period. This is for productivity tracking, not payroll.</Cap>
      </Card>
      <Card title="Sent to HR">
        <Table empty cols={['Batch', 'Period', 'Employees#', 'Sent', 'Status']}>{PAY.slice().reverse().map((p) => <tr key={p.id}><Td className="font-mono">{p.id}</Td><Td>{p.per}</Td><Td num>{p.n}</Td><Td>{fT(p.t)}</Td><Td><Badge tone="g">Accepted by HR</Badge></Td></tr>)}</Table>
      </Card>
    </>
  )
}

export default function PayrollRecon(props) {
  return USE_API ? <LivePayrollRecon {...props} /> : <SamplePayrollRecon {...props} />
}
