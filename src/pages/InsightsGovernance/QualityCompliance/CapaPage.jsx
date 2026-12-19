import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Chip, Kpis, PageHead } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { CAPA, CA_ST, capaNext } from './services/quality.js'

/* ---------- Corrective actions ---------- */
export default function CapaPage({ readOnly }) {
  useNetwork()
  const C = CAPA.slice().reverse()
  const t = Date.now()
  const late = (c) => c.due < t && c.st !== 'Closed'
  return (
    <>
      <PageHead title="Corrective actions" sub="Root cause and corrective action for every quality failure, with an effectiveness check before closing." />
      <Kpis items={[{ v: C.filter((c) => c.st !== 'Closed').length, l: 'Open' }, { v: C.filter((c) => c.st !== 'Closed' && c.due < t).length, l: 'Overdue', tone: 'r' }, { v: C.filter((c) => c.st === 'Closed').length, l: 'Closed' }]} />
      {C.map((c) => (
        <Card key={c.id} title={`${c.id} · ${c.issue}`}>
          <dl className="grid grid-cols-[minmax(90px,max-content)_1fr] gap-x-4 gap-y-1.5 text-[14.5px] [&>dt]:text-muted">
            <dt>Source</dt><dd className="font-mono">{c.src}</dd>
            <dt>Root cause</dt><dd>{c.why} <Chip>{c.cat}</Chip></dd>
            <dt>Action</dt><dd>{c.act}</dd>
            <dt>Owner</dt><dd>{c.own}</dd>
            <dt>Due</dt><dd className={late(c) ? 'text-accent' : ''}>{fD(c.due)}</dd>
            <dt>Status</dt><dd><Badge tone={c.st === 'Closed' ? 'g' : 'y'}>{c.st}</Badge></dd>
          </dl>
          {c.st !== 'Closed' && !readOnly && <Button small className="mt-2.5" onClick={() => capaNext(c)}>{CA_ST[CA_ST.indexOf(c.st) + 1]}</Button>}
        </Card>
      ))}
    </>
  )
}
