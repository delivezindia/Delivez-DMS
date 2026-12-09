import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { SOPS, ackPct, sopCollect, sopPub } from './services/quality.js'
import { Bar } from './components/shared.jsx'

/* ---------- SOP library ---------- */
export default function SopLibrary({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const d0 = new Date().setHours(0, 0, 0, 0)
  return (
    <>
      <PageHead title="SOP library" sub="Standard operating procedures for each business, with version, owner, review date and how many crew have acknowledged the current version." />
      <Kpis items={[{ v: SOPS.length, l: 'SOPs' }, { v: SOPS.filter((s) => s.rev < d0).length, l: 'Review overdue', tone: 'r' }, { v: `${Math.round(SOPS.reduce((a, s) => a + ackPct(s), 0) / SOPS.length)}%`, l: 'Average acknowledgement' }]} />
      <Card title="Library">
        <Table cols={['SOP', 'Title', 'Business', 'Version', 'Owner', 'Next review', 'Acknowledged', '']}>
          {SOPS.map((s) => <tr key={s.id} className={s.rev < d0 ? '[&>td]:bg-[#fdeff0]' : ''}><Td className="font-mono">{s.id}</Td><Td><b>{s.n}</b></Td><Td>{s.b}</Td><Td>v{s.v}</Td><Td>{s.own}</Td><Td className={s.rev < d0 + 14 * 864e5 ? 'font-semibold text-warn' : ''}>{fD(s.rev)}{s.rev < d0 ? ' · overdue' : ''}</Td><Td><Bar v={ackPct(s)} /></Td><Td className="whitespace-nowrap">{!readOnly && <><Button small onClick={() => toast(sopPub(s))}>Publish new version</Button> {ackPct(s) < 100 && <Button small onClick={() => toast(sopCollect(s))}>Collect acknowledgements</Button>}</>}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Publishing a new version resets acknowledgements. Crew accept the current version in the app at the start of their next shift; "Collect acknowledgements" records everyone on duty today.</p>
      </Card>
    </>
  )
}
