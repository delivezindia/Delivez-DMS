import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import { ATT_ST, ID_METHODS, attOf, day0, empId, idCheck, idvOf, overrideAtt, shiftOf } from './services/crew.js'
import { say, sel, useCrew } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveAttendanceIdentity } from './components/LiveCrewTime.jsx'

/* ---------- Attendance & identity ---------- */
function SampleAttendanceIdentity({ readOnly }) {
  const { C, user } = useCrew()
  const toast = useToast()
  const [m, setM] = useState({})
  const n = (s) => C.filter((c) => attOf(c) === s).length
  const failed = C.filter((c) => idvOf(c) && !idvOf(c).ok).length
  return (
    <>
      <PageHead title={`${n('Present') + n('Late')} checked in · ${n('Absent')} absent`} sub="Crew check in at their hub with identity verification (face match, fingerprint or hub QR with selfie) inside the hub geofence. Only verified check-ins count as attendance for HRMS." />
      <Kpis items={[{ v: n('Present') + n('Late'), l: 'Checked in', tone: 'g' }, { v: n('Late'), l: 'Late' }, { v: n('Absent'), l: 'Absent', tone: 'r' }, { v: n('On leave'), l: 'On leave' }, { v: failed, l: 'Verification failed', tone: 'r' }]} />
      <Card title={fD(day0())}>
        <Table empty cols={['Employee', 'Station · shift', 'Identity', 'Match', 'Location', 'Check-in', 'Status', '']}>
          {C.map((c) => {
            const v = idvOf(c)
            const a = attOf(c)
            return (
              <tr key={c.id} className={v && !v.ok ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td><b>{c.n}</b><br /><small className="font-mono text-muted">{empId(c)} · {c.r}</small></Td>
                <Td>{STATIONS[c.stn].name}<br /><small className="text-muted">{shiftOf(c).split(' ')[0]}</small></Td>
                <Td>{v?.m ?? '—'}</Td>
                <Td>{v ? <span className={v.ok ? 'text-ok' : 'text-accent'}>{Math.round(v.sc * 100)}%</span> : '—'}</Td>
                <Td>{v ? <small>{v.km} km from hub · {v.km <= 0.2 ? 'inside geofence' : <span className="text-accent">outside</span>}</small> : '—'}</Td>
                <Td>{v?.ok ? fT(v.t).split(', ')[1] : '—'}</Td>
                <Td><Badge tone={a === 'Present' ? 'g' : a === 'Late' ? 'y' : 'r'}>{a}</Badge></Td>
                <Td>{!readOnly && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(!v || !v.ok) && a !== 'On leave' && <>
                      <select className={sel} value={m[c.id] ?? ID_METHODS[0]} onChange={(e) => setM({ ...m, [c.id]: e.target.value })} aria-label="Method">{ID_METHODS.map((x) => <option key={x}>{x}</option>)}</select>
                      <Button small variant="primary" onClick={() => say(toast, idCheck(c, m[c.id] ?? ID_METHODS[0]))}>Verify &amp; check in</Button>
                    </>}
                    <select className={sel} value={a} onChange={(e) => overrideAtt(c, e.target.value, user.name)} aria-label="Override">
                      {ATT_ST.map((x) => <option key={x}>{x}</option>)}
                    </select>
                  </div>
                )}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Manual overrides are logged and sent to HRMS as unverified.</p>
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveCrewTime.jsx); otherwise the reference sample
export default function AttendanceIdentity(props) {
  return USE_API ? <LiveAttendanceIdentity {...props} /> : <SampleAttendanceIdentity {...props} />
}
