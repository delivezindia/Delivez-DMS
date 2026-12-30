import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { Button, Card, Chip, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { COURSES, MANDATORY, day0, trLabel, trOf, trSet } from './services/crew.js'
import { sel, spaced, useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveTraining } from './components/LiveCrewCare.jsx'

const NEED = { cold: 'Cold Chain', med: 'Medical & Pharmaceutical', fragile: 'Fragile & White Glove', hv: 'High-Value Secure', conf: 'Confidential Documents', drone: 'Hybrid Drone Delivery' }

/* ---------- Training and certification ---------- */
function SampleTraining({ readOnly }) {
  const { C } = useCrew()
  const toast = useToast()
  const [pick, setPick] = useState({})
  const cnt = (f) => C.reduce((a, c) => a + COURSES.filter(([k]) => f(trOf(c, k))).length, 0)
  return (
    <>
      <PageHead title="Training and certification" sub="Service-specific skills and mandatory courses. Certificates expire after a year, and only certified crew can be assigned to specialised services." />
      <Kpis items={[{ v: cnt((t) => t.st === 'Certified'), l: 'Certificates held', tone: 'g' }, { v: cnt((t) => trLabel(t) === 'Expiring'), l: 'Expiring in 30 days' }, { v: cnt((t) => t.st === 'Expired'), l: 'Expired', tone: 'r' }, { v: cnt((t) => t.st === 'Enrolled'), l: 'Enrolled' }]} />
      <Card title="Courses">
        <Table empty cols={['Course', 'Required for', 'Certified#', 'Enrolled#', 'Next session']}>
          {COURSES.map(([k, l], i) => (
            <tr key={k}>
              <Td><b>{l}</b></Td><Td><small>{NEED[k] ? `${NEED[k]} jobs` : MANDATORY.includes(k) ? 'All riders (mandatory)' : 'Optional'}</small></Td>
              <Td num>{C.filter((c) => trOf(c, k).st === 'Certified').length}</Td><Td num>{C.filter((c) => trOf(c, k).st === 'Enrolled').length}</Td>
              <Td>{fD(day0() + (2 + i * 3) * DAY)} · {['Bengaluru academy', 'Online', 'Mumbai academy'][i % 3]}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Crew">
        <Table empty cols={['Employee', 'Certified', 'Gaps', '']}>
          {C.map((c) => {
            const L = COURSES.map(([k, n]) => [k, n, trOf(c, k)])
            const gap = L.filter(([, , t]) => t.st !== 'Certified' || trLabel(t) === 'Expiring').filter(([k]) => c.r === 'Rider' || !['ride', 'cod'].includes(k))
            const k = gap.some(([x]) => x === pick[c.id]) ? pick[c.id] : gap[0]?.[0]
            const cert = L.filter(([, , t]) => t.st === 'Certified')
            return (
              <tr key={c.id}>
                <Td><b>{c.n}</b><br /><small className="text-muted">{c.r} · {STATIONS[c.stn].name}</small></Td>
                <Td>{cert.length ? spaced(cert.map(([x, n, t]) => <Chip key={x} tone={trLabel(t) === 'Expiring' ? 'er' : 'ok'}>{n}</Chip>)) : '—'}</Td>
                <Td>{spaced(gap.slice(0, 4).map(([x, n, t]) => <Chip key={x}>{n} · {trLabel(t).toLowerCase()}</Chip>))}</Td>
                <Td>{gap.length > 0 && !readOnly && (
                  <div className="flex flex-nowrap items-center gap-1.5">
                    <select className={sel} value={k} onChange={(e) => setPick({ ...pick, [c.id]: e.target.value })} aria-label="Course">{gap.map(([x, n]) => <option key={x} value={x}>{n}</option>)}</select>
                    <Button small onClick={() => toast(trSet(c, k, false))}>Enrol</Button>
                    <Button small onClick={() => toast(trSet(c, k, true))}>Mark passed</Button>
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

export default function Training(props) {
  return USE_API ? <LiveTraining {...props} /> : <SampleTraining {...props} />
}
