import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { ATT_ST, ID_METHODS, attOf, attTone, day0, hm, idCheck, idvOf, overrideAtt, shiftOf } from './services/crew.js'
import { CrewLink, say, sel, useCrew } from './components/parts.jsx'

/* ---------- Attendance & identity ---------- */
export default function AttendanceIdentity({ readOnly }) {
  const { C, user } = useCrew()
  const toast = useToast()
  const [m, setM] = useState({})
  const n = (s) => C.filter((c) => attOf(c) === s).length
  const failed = C.filter((c) => idvOf(c) && !idvOf(c).ok).length
  return (
    <>
      <PageHead title={`${n('Present') + n('Late')} checked in · ${n('Absent')} absent`} sub="Crew check in at their hub with identity verification (face match, fingerprint or hub QR with selfie) inside the hub geofence. Only verified check-ins count as attendance for HRMS." />
      <Kpis items={[{ v: n('Present'), l: 'Checked in' }, { v: n('Late'), l: 'Late' }, { v: n('Absent'), l: 'Absent', tone: 'r' }, { v: n('On leave'), l: 'On leave' }, { v: failed, l: 'Verification failed', tone: 'r' }]} />
      <Card title={fD(day0())}>
        <Table cols={['Employee', 'Station · shift', 'Identity method', 'Match %', 'Location', 'Check-in', 'Status', '']}>
          {C.map((c) => {
            const v = idvOf(c)
            const a = attOf(c)
            return (
              <tr key={c.id}>
                <Td><CrewLink c={c} /><br /><small className="text-muted">{c.r}</small></Td>
                <Td>{STATIONS[c.stn].name}<br /><small className="text-muted">{shiftOf(c)}</small></Td>
                <Td>{v?.m ?? '—'}</Td>
                <Td className={v ? (v.ok ? 'text-ok' : 'font-semibold text-accent') : ''}>{v ? `${Math.round(v.sc * 100)}%` : '—'}</Td>
                <Td className="text-[13px]">{v ? `${v.km} km from hub · ${v.km <= 0.2 ? 'inside geofence' : 'outside'}` : '—'}</Td>
                <Td>{v?.ok ? hm(v.t) : '—'}</Td>
                <Td><Badge tone={attTone(a)}>{a}</Badge></Td>
                <Td>{!readOnly && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(!v || !v.ok) && a !== 'On leave' && <>
                      <select className={sel} value={m[c.id] ?? ID_METHODS[0]} onChange={(e) => setM({ ...m, [c.id]: e.target.value })} aria-label={`Method for ${c.n}`}>{ID_METHODS.map((x) => <option key={x}>{x}</option>)}</select>
                      <Button small variant="primary" onClick={() => say(toast, idCheck(c, m[c.id] ?? ID_METHODS[0]))}>Verify &amp; check in</Button>
                    </>}
                    <select className={sel} value="" onChange={(e) => { if (!e.target.value) return; overrideAtt(c, e.target.value, user.name); toast(`${c.n} marked ${e.target.value} · logged as unverified`) }} aria-label={`Override for ${c.n}`}>
                      <option value="">Override…</option>{ATT_ST.map((x) => <option key={x}>{x}</option>)}
                    </select>
                  </div>
                )}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Manual overrides are logged and sent to HRMS as unverified. Absent and On leave stop the rider from being offered work in dispatch.</p>
      </Card>
    </>
  )
}
