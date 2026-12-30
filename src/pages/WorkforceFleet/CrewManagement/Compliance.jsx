import { STATIONS } from '@/config/scope.js'
import { Button, Card, Chip, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { CERT, RSK, TRN, daysTo, empId, licExp, licRenew, trnDone, trnOk } from './services/crew.js'
import { spaced, useCrew } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveCompliance } from './components/LiveCrewCare.jsx'

/* ---------- Compliance ---------- */
function SampleCompliance({ readOnly }) {
  const { C } = useCrew()
  const toast = useToast()
  const rows = C.map((c) => {
    const lic = c.r === 'Rider' ? licExp(c.n) : null
    const dl = lic != null ? daysTo(lic) : null
    const tr = TRN.map((t) => [t, trnOk(c, t)])
    const miss = tr.filter((x) => !x[1])
    return { c, lic, dl, sk: c.r === 'Rider' ? RSK(c.n) : {}, tr, miss, bad: (dl != null && dl < 0) || miss.length > 0 }
  })
  return (
    <>
      <PageHead title="Compliance" sub="Driving licences, mandatory training and delivery certifications. Riders with an expired licence are not offered for dispatch; certifications decide who can do open-box, doorstep QC and B2B dock deliveries." />
      <Kpis items={[{ v: rows.filter((r) => !r.bad).length, l: 'Fully compliant', tone: 'g' }, { v: rows.filter((r) => r.dl != null && r.dl < 0).length, l: 'Licence expired', tone: 'r' }, { v: rows.filter((r) => r.dl != null && r.dl >= 0 && r.dl < 30).length, l: 'Licence due in 30 days' }, { v: rows.filter((r) => r.miss.length).length, l: 'Training overdue' }]} />
      <Card title="Crew">
        <Table empty cols={['Employee', 'Licence', 'Mandatory training', 'Certifications', '']}>
          {rows.map((r) => {
            const cs = r.c.r === 'Rider' ? Object.entries(CERT).filter(([k]) => r.sk[k]) : []
            return (
              <tr key={r.c.id} className={r.bad ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td><b>{r.c.n}</b><br /><small className="font-mono text-muted">{empId(r.c)} · {r.c.r} · {STATIONS[r.c.stn].name}</small></Td>
                <Td>{r.lic != null ? <span className={r.dl < 0 ? 'text-accent' : r.dl < 30 ? 'text-[#b35c00]' : ''}>{fD(r.lic)}{r.dl < 0 ? ' · expired' : r.dl < 30 ? ` · ${r.dl} d` : ''}</span> : <small>Not required</small>}</Td>
                <Td>{spaced(r.tr.map(([t, ok]) => <Chip key={t} tone={ok ? 'ok' : 'er'}>{t}</Chip>))}</Td>
                <Td>{r.c.r === 'Rider' ? (cs.length ? spaced(cs.map(([k, l]) => <Chip key={k} tone="ok">{l}</Chip>)) : '') /* artifact leaves the cell blank */ : <small>—</small>}</Td>
                <Td className="whitespace-nowrap">{!readOnly && <>
                  {r.dl != null && r.dl < 30 && <Button small onClick={() => { licRenew(r.c); toast('Licence updated · valid 5 years') }}>Licence renewed</Button>}
                  {r.miss.length > 0 && <Button small onClick={() => { trnDone(r.c); toast('Training recorded') }}>Training done</Button>}
                </>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}

export default function Compliance(props) {
  return USE_API ? <LiveCompliance {...props} /> : <SampleCompliance {...props} />
}
