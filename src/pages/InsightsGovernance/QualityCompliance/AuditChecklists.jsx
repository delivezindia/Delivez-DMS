import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { ACHK, AUDS, QA_UI, RESULTS, answers, audDone, setAnswer } from './services/quality.js'
import { say } from './components/shared.jsx'

/* ---------- Audit checklists ---------- */
export default function AuditChecklists({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const A = AUDS.filter((a) => a.st !== 'Done')
  const a = A.find((x) => x.id === QA_UI.aud) ?? A[0]
  if (!a) return <><PageHead title="Audit checklists" sub="Run a planned audit item by item." /><Empty>No planned audits. Plan one in Audit scheduling.</Empty></>
  const L = ACHK[a.sc]
  const r = answers(a)
  return (
    <>
      <PageHead title="Audit checklists" sub="Run a planned audit item by item. The score goes back to Audit scheduling and every finding raises a nonconformance report." actions={<select className={inputCls} value={a.id} onChange={(e) => { QA_UI.aud = e.target.value; bump() }} aria-label="Audit">{A.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.site} · {x.sc}</option>)}</select>} />
      <Card title={`${a.id} · ${a.site} · ${a.sc} · ${fD(a.d)}`}>
        <Table cols={['Check', 'Result']}>
          {L.map((x, i) => <tr key={x}><Td>{x}</Td><Td><select className={inputCls} disabled={readOnly} value={r[i] ?? ''} onChange={(e) => setAnswer(a, i, e.target.value)} aria-label={x}><option value="">Not checked</option>{RESULTS.map((v) => <option key={v}>{v}</option>)}</select></Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Score: 100 less 20 per major and 7 per minor finding.</p>
        {!readOnly && <Button className="mt-2" variant="primary" disabled={!L.every((_, i) => r[i])} onClick={() => say(toast, audDone(a))}>Complete audit</Button>}
      </Card>
    </>
  )
}
