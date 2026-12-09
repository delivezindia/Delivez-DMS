import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Kpis, Field, PageHead, inputCls, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import { CAPA, CA_CAT, CA_ST, capaEdit, capaNext } from './services/quality.js'
import { say } from './components/shared.jsx'

/* ---------- CAPA ---------- */
export default function CapaPage({ readOnly }) {
  useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const L = CAPA.slice().reverse()
  const d0 = new Date().setHours(0, 0, 0, 0)
  return (
    <>
      <PageHead title="Corrective and preventive actions" sub="Root cause and corrective action for every quality failure. An effectiveness check by a second person is needed before closing." />
      <Kpis items={[{ v: L.filter((c) => c.st !== 'Closed').length, l: 'Open' }, { v: L.filter((c) => c.st !== 'Closed' && c.due < d0).length, l: 'Overdue', tone: 'r' }, { v: L.filter((c) => c.st === 'Verify effectiveness').length, l: 'Awaiting effectiveness check' }, { v: L.filter((c) => c.st === 'Closed').length, l: 'Closed' }]} />
      {L.map((c) => {
        const nx = CA_ST[CA_ST.indexOf(c.st) + 1]
        const ed = !readOnly && c.st !== 'Closed'
        return (
          <Card key={c.id} title={`${c.id} · ${c.issue}`}>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Source"><span className="text-ink">{c.src}</span></Field>
              <Field label="Owner"><input className={inputCls} disabled={!ed} value={c.own} onChange={(e) => capaEdit(c, 'own', e.target.value)} /></Field>
              <Field label="Root cause"><input className={inputCls} disabled={!ed} placeholder="Why did it happen? (5 whys)" value={c.why} onChange={(e) => capaEdit(c, 'why', e.target.value)} /></Field>
              <Field label="Category"><select className={inputCls} disabled={!ed} value={c.cat} onChange={(e) => capaEdit(c, 'cat', e.target.value)}>{CA_CAT.map((x) => <option key={x}>{x}</option>)}</select></Field>
              <Field label="Corrective action"><input className={inputCls} disabled={!ed} placeholder="What will stop it happening again?" value={c.act} onChange={(e) => capaEdit(c, 'act', e.target.value)} /></Field>
              <Field label="Due"><span className={c.st !== 'Closed' && c.due < d0 ? 'font-semibold text-accent' : 'text-ink'}>{fD(c.due)}{c.st !== 'Closed' && c.due < d0 ? ' · overdue' : ''}</span></Field>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge tone={c.st === 'Closed' ? 'g' : 'y'}>{c.st}</Badge>
              {nx && !readOnly && <Button small variant={nx === 'Closed' ? 'primary' : 'default'} onClick={() => say(toast, capaNext(c, user?.name ?? 'Unknown'))}>{nx === 'Closed' ? 'Confirm effective and close' : `Move to ${nx.toLowerCase()}`}</Button>}
              {c.log.length > 0 && <small className="text-muted">{c.log.map((l) => `${l[1]} · ${l[2]} · ${fT(l[0])}`).join('  ·  ')}</small>}
            </div>
          </Card>
        )
      })}
    </>
  )
}
