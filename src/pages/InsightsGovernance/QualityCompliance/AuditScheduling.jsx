import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { AUDS, AUD_SCOPES, audDo, audNew } from './services/quality.js'

const lbl = 'flex min-w-[min(100%,220px)] flex-1 flex-col gap-1 text-[13px] text-muted'

/* ---------- Audit scheduling ---------- */
export default function AuditScheduling({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const sites = stations.map((k) => STATIONS[k].name)
  const [f, setF] = useState({ site: '', sc: AUD_SCOPES[0] })
  const site = sites.includes(f.site) ? f.site : sites[0] ?? ''
  const A = AUDS.slice().sort((a, b) => a.d - b.d)
  const done = A.filter((a) => a.st === 'Done')
  return (
    <>
      <PageHead title="Audit management" sub="Internal operational audits: plan, conduct, score and findings." />
      <Kpis items={[{ v: A.filter((a) => a.st === 'Planned').length, l: 'Planned' }, { v: done.length, l: 'Completed' }, { v: `${Math.round(done.reduce((s, a) => s + a.score, 0) / Math.max(1, done.length))}%`, l: 'Average score' }]} />
      <Card title="Audits">
        <Table cols={['Audit', 'Site', 'Scope', 'Date', 'Score', 'Findings#', 'Status', '']} empty>
          {A.map((a) => <tr key={a.id}><Td className="font-mono">{a.id}</Td><Td>{a.site}</Td><Td>{a.sc}</Td><Td>{fD(a.d)}</Td><Td>{a.st === 'Done' ? `${a.score}%` : '—'}</Td><Td num>{a.f}</Td><Td><Badge tone={a.st === 'Done' ? 'g' : 'y'}>{a.st}</Badge></Td><Td>{a.st === 'Planned' && !readOnly && <Button small variant="primary" onClick={() => toast(audDo(a))}>Conduct</Button>}</Td></tr>)}
        </Table>
      </Card>
      {!readOnly && (
        <Card title="Plan an audit">
          <div className="flex flex-wrap gap-2.5">
            <label className={lbl}>Site<select className={inputCls} value={site} onChange={(e) => setF({ ...f, site: e.target.value })}>{sites.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className={lbl}>Scope<select className={inputCls} value={f.sc} onChange={(e) => setF({ ...f, sc: e.target.value })}>{AUD_SCOPES.map((x) => <option key={x}>{x}</option>)}</select></label>
          </div>
          <Button variant="primary" className="mt-2" onClick={() => toast(audNew(site, f.sc))}>Add to plan</Button>
        </Card>
      )}
    </>
  )
}
