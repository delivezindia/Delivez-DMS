import { useState } from 'react'
import { Badge, Button, Card, Chip, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { COURSES, MANDATORY, day0, trLabel, trOf, trSet } from './services/crew.js'
import { CrewLink, sel, useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'

const trTone = (l) => (l === 'Certified' ? 'g' : l === 'Expiring' ? 'y' : l === 'Expired' ? 'r' : l === 'Enrolled' ? 'b' : 'n')

const SVC_OF = { cold: 'Cold Chain', med: 'Medical & Pharma', fragile: 'Fragile & White Glove', hv: 'High-Value Secure', conf: 'Confidential Documents', drone: 'Hybrid Drone', dg: 'Dangerous goods' }

/* ---------- Training ---------- */
export default function Training({ readOnly }) {
  const { C } = useCrew()
  const toast = useToast()
  const [pick, setPick] = useState({})
  const all = C.flatMap((c) => COURSES.map(([k]) => trLabel(trOf(c, k))))
  return (
    <>
      <PageHead title="Training and certification" sub="Service-specific skills and mandatory courses. Certificates expire after a year, and only certified crew can be assigned to specialised services." />
      <Kpis items={[{ v: all.filter((x) => x === 'Certified').length, l: 'Certificates held' }, { v: all.filter((x) => x === 'Expiring').length, l: 'Expiring in 30 days' }, { v: all.filter((x) => x === 'Expired').length, l: 'Expired', tone: 'r' }, { v: all.filter((x) => x === 'Enrolled').length, l: 'Enrolled' }]} />
      <Card title="Courses">
        <Table cols={['Course', 'Required for', 'Certified#', 'Enrolled#', 'Next session']}>
          {COURSES.map(([k, l], i) => {
            const T = C.map((c) => trLabel(trOf(c, k)))
            return <tr key={k}><Td><b>{l}</b></Td><Td>{MANDATORY.includes(k) ? 'All riders (mandatory)' : SVC_OF[k] ? `${SVC_OF[k]} jobs` : 'Optional'}</Td><Td num>{T.filter((x) => ['Certified', 'Expiring'].includes(x)).length}</Td><Td num>{T.filter((x) => x === 'Enrolled').length}</Td><Td>{fD(day0() + (3 + i * 2) * DAY)} · {['Bengaluru academy', 'Online', 'Mumbai academy'][i % 3]}</Td></tr>
          })}
        </Table>
      </Card>
      <Card title="Crew">
        <Table cols={['Employee', 'Certified', 'Gaps', '']}>
          {C.map((c) => {
            const T = COURSES.map(([k, l]) => [k, l, trLabel(trOf(c, k))])
            const gaps = T.filter((x) => !['Certified', 'Expiring'].includes(x[2]))
            const k = pick[c.id] ?? gaps[0]?.[0] ?? COURSES[0][0]
            return (
              <tr key={c.id}>
                <Td><CrewLink c={c} /><br /><small className="text-muted">{c.r}</small></Td>
                <Td>{T.filter((x) => ['Certified', 'Expiring'].includes(x[2])).map((x) => <Chip key={x[0]}><span className={x[2] === 'Expiring' ? 'text-accent' : ''}>{x[1]}</span></Chip>)}</Td>
                <Td className="text-[13px]">{gaps.slice(0, 4).map((x) => <div key={x[0]}>{x[1]} · <Badge tone={trTone(x[2])}>{x[2]}</Badge></div>)}</Td>
                <Td>{!readOnly && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select className={sel} value={k} onChange={(e) => setPick({ ...pick, [c.id]: e.target.value })} aria-label={`Course for ${c.n}`}>{COURSES.map(([x, l]) => <option key={x} value={x}>{l}</option>)}</select>
                    <Button small onClick={() => toast(trSet(c, k, false))}>Enrol</Button>
                    <Button small variant="primary" onClick={() => toast(trSet(c, k, true))}>Mark passed</Button>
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
