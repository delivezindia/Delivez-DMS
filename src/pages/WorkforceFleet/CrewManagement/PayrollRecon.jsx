import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Chip, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, inr } from '@/utils/format.js'
import { COSTD, PAY, PCYC, attOf, cycles, hm, hrs, payCycle, payGo, riderStats, shiftOf } from './services/crew.js'
import { CrewLink, say, useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'

/* ---------- Payroll reconciliation ---------- */
export default function PayrollRecon({ readOnly }) {
  const { C, orders, stations, scope } = useCrew()
  const toast = useToast()
  const band = (c) => {
    if (c.r !== 'Rider') return ['A', 'g']
    const s = riderStats(c, orders)
    return (s.fa ?? 80) >= 90 && !s.short ? ['A', 'g'] : (s.fa ?? 80) >= 75 ? ['B', 'y'] : ['C', 'r']
  }
  const days = new Date().getDate()
  const pres = (c) => Math.max(0, days - Math.floor(((c.id.charCodeAt(c.id.length - 1) % 4) * days) / 20) - Math.floor(days / 7))
  const mult = scope.rng === 'today' ? 1 : 7
  const tone = (s) => (/Ack/.test(s) ? 'g' : s === 'Open' ? 'n' : 'y')
  const prev = cycles('Rider')[1]
  return (
    <>
      <PageHead title="Payroll integration" sub="DMS sends attendance, overtime hours, allowance eligibility and incentive bands to HR. Salaries and payouts are calculated in the HR and finance systems, never per delivery." actions={!readOnly && <Button variant="yellow" onClick={() => say(toast, payGo(C.length))}>Send {new Date().toLocaleString('en-IN', { month: 'long' })} inputs to HR</Button>} />
      <Card title="Payroll reconciliation">
        <Table cols={['Employee', 'Period', 'Approved duty hours#', 'Overtime#', 'Incentive eligible', 'HRMS sync']}>
          {C.slice(0, 30).map((c) => {
            const p = cycles(c.r)[1]
            return <tr key={c.id}><Td><CrewLink c={c} /></Td><Td>{fD(p.a)} – {fD(p.b)}</Td><Td num>{Math.round((p.b - p.a) / DAY) * 7} h</Td><Td num>{hrs((c.id.length % 5) * 0.7)}</Td><Td>{c.r === 'Rider' ? 'Yes' : 'No'}</Td><Td><Badge tone={tone(p.st)}>{p.st}</Badge></Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Previous period ({fD(prev.a)} – {fD(prev.b)} for riders); duty hours come from approved timesheets.</p>
      </Card>
      <Card title="Payroll cycles">
        {['Rider', 'Sorter', 'Supervisor'].map((r) => (
          <div key={r} className="mb-4">
            <h3 className="mb-1 font-semibold">{r}s · {PCYC[r][0]} ({PCYC[r][1]})</h3>
            <Table cols={['Period', 'Employees#', 'Attendance verified', 'Status', '']}>
              {cycles(r).map((p) => (
                <tr key={p.k}>
                  <Td>{fD(p.a)} – {fD(p.b)} {p.cur && <Chip>Current</Chip>}</Td><Td num>{C.filter((c) => c.r === r).length}</Td>
                  <Td>{p.cur ? `${Math.round((C.filter((c) => c.r === r && ['Present', 'Late'].includes(attOf(c))).length / Math.max(1, C.filter((c) => c.r === r).length)) * 100)}% today` : '100%'}</Td>
                  <Td><Badge tone={tone(p.st)}>{p.st}</Badge></Td>
                  <Td>{!readOnly && (p.st === 'Ready to verify' ? <Button small onClick={() => { payCycle(p.k, 'Verified'); toast('Period verified and locked') }}>Verify and lock</Button> : p.st === 'Verified' ? <Button small variant="primary" onClick={() => { payCycle(p.k, 'Acknowledged by HRMS'); toast('Sent to HRMS · acknowledged') }}>Send to HRMS</Button> : p.st === 'Open' ? <small className="text-muted">Closes {fD(p.b)}</small> : null)}</Td>
                </tr>
              ))}
            </Table>
          </div>
        ))}
      </Card>
      <Card title="Inputs for HR payroll · month to date">
        <Table cols={['Employee', 'Role', 'Days present#', 'Overtime hours#', 'Allowances', 'Incentive band']}>
          {C.map((c) => {
            const [b, t] = band(c)
            return (
              <tr key={c.id}>
                <Td><CrewLink c={c} /></Td><Td>{c.r}</Td><Td num>{pres(c)} / {days}</Td><Td num>{hrs((c.id.length % 6) * 1.3)}</Td>
                <Td>{c.r === 'Rider' && <Chip>Vehicle and phone</Chip>}{/Evening|Night/.test(shiftOf(c)) && <Chip>Night shift</Chip>}<Chip>Meal</Chip></Td>
                <Td><Badge tone={t}>{b}</Badge></Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card title="Crew operating cost">
        <Table cols={['Station', 'Crew#', 'Deliveries#', 'Crew cost#', 'Cost per delivery#']}>
          {stations.map((k) => {
            const K = C.filter((c) => c.stn === k)
            const cost = K.reduce((a, c) => a + COSTD[c.r] * mult, 0)
            const del = orders.filter((o) => o.stn === k && o.st === 'DEL').length
            return <tr key={k}><Td>{STATIONS[k].name}</Td><Td num>{K.length}</Td><Td num>{del}</Td><Td num>{inr(cost)}</Td><Td num>{del ? inr(cost / del) : '—'}</Td></tr>
          })}
        </Table>
      </Card>
      <Card title="Sent to HR">
        {PAY.length ? <Table cols={['Batch', 'Period', 'Employees#', 'Sent', 'Status']}>{PAY.slice().reverse().map((p) => <tr key={p.id}><Td className="font-mono">{p.id}</Td><Td>{p.per}</Td><Td num>{p.n}</Td><Td>{hm(p.t)}</Td><Td><Badge tone="g">Accepted by HR</Badge></Td></tr>)}</Table> : <Empty>Nothing sent this month</Empty>}
      </Card>
    </>
  )
}
