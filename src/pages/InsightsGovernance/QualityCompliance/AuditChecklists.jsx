import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { AUDS, QA_UI, RESULTS, achkOf, answers, audDone, setAnswer } from './services/quality.js'

/* ---------- Audit checklists ---------- */
export default function AuditChecklists({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const A = AUDS.filter((a) => a.st !== 'Done')
  const a = A.find((x) => x.id === QA_UI.aud) ?? A[0]
  if (!a) return <><PageHead title="Audit checklists" sub="Run a planned audit from its checklist." /><Empty>No planned audits. Schedule one in Audit management.</Empty></>
  const L = achkOf(a)
  const r = answers(a)
  return (
    <>
      <PageHead title="Audit checklists" sub="Run a planned audit item by item; the score and findings go back to Audit management." actions={<select className={`${inputCls} w-auto max-w-full`} value={a.id} onChange={(e) => { QA_UI.aud = e.target.value; bump() }} aria-label="Audit">{A.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.site} · {x.sc}</option>)}</select>} />
      <Card title={`${a.id} · ${a.site} · ${a.sc} · ${fD(a.d)}`}>
        <Table cols={['Check', 'Result']} empty>
          {L.map((x, i) => <tr key={x}><Td>{x}</Td><Td><select className={inputCls} disabled={readOnly} value={r[i] ?? ''} onChange={(e) => setAnswer(a, i, e.target.value)} aria-label="Result"><option value="">Not checked</option>{RESULTS.map((v) => <option key={v}>{v}</option>)}</select></Td></tr>)}
        </Table>
        {!readOnly && <Button className="mt-2" variant="yellow" disabled={!L.every((_, i) => r[i])} onClick={() => toast(audDone(a))}>Complete audit</Button>}
      </Card>
    </>
  )
}
