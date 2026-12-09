import { Button, Card, Chip, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { CERT, RSK, SKN, TRN, daysTo, licExp, licOk, licRenew, trnDone, trnOk } from './services/crew.js'
import { CrewLink, useCrew } from './components/parts.jsx'

/* ---------- Compliance ---------- */
export default function Compliance({ readOnly }) {
  const { C } = useCrew()
  const toast = useToast()
  const st = (c) => {
    const due = c.r === 'Rider' ? daysTo(licExp(c.n)) : Infinity
    const trn = TRN.every((t) => trnOk(c, t))
    return { due, trn, ok: (c.r !== 'Rider' || licOk(c.n)) && trn }
  }
  const S = C.map((c) => ({ c, ...st(c) }))
  return (
    <>
      <PageHead title="Compliance" sub="Driving licences, mandatory training and delivery certifications. Riders with an expired licence are not offered for dispatch; certifications decide who can do open-box, doorstep QC and B2B dock deliveries." />
      <Kpis items={[{ v: S.filter((x) => x.ok).length, l: 'Fully compliant' }, { v: S.filter((x) => x.due < 0).length, l: 'Licence expired', tone: 'r' }, { v: S.filter((x) => x.due >= 0 && x.due < 30).length, l: 'Licence due in 30 days' }, { v: S.filter((x) => !x.trn).length, l: 'Training overdue' }]} />
      <Card title="Crew">
        <Table cols={['Employee', 'Licence', 'Mandatory training', 'Certifications', '']}>
          {S.map(({ c, due, trn }) => (
            <tr key={c.id}>
              <Td><CrewLink c={c} /><br /><small className="text-muted">{c.r}</small></Td>
              <Td className="text-[13.5px]">{c.r === 'Rider' ? <>{fD(licExp(c.n))}<span className={due < 0 ? 'font-semibold text-accent' : due < 30 ? 'font-semibold text-[#b06000]' : ''}>{due < 0 ? ' · expired' : due < 30 ? ` · ${due} d` : ''}</span></> : <span className="text-muted">Not required</span>}</Td>
              <Td>{TRN.map((t) => <Chip key={t}><span className={trnOk(c, t) ? 'text-ok' : 'text-accent'}>{t}</span></Chip>)}</Td>
              <Td>{c.r === 'Rider' ? Object.entries(CERT).filter(([k]) => RSK(c.n)[k]).map(([k, l]) => <Chip key={k}>{l}</Chip>) : '—'}</Td>
              <Td className="whitespace-nowrap">{!readOnly && <>
                {c.r === 'Rider' && due < 30 && <Button small onClick={() => { licRenew(c); toast('Licence updated · valid 5 years') }}>Licence renewed</Button>}{' '}
                {!trn && <Button small onClick={() => { trnDone(c); toast('Training recorded') }}>Training done</Button>}
              </>}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Skills: {Object.values(SKN).join(', ')}.</p>
      </Card>
    </>
  )
}
