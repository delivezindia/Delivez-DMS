import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Field, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { MCQ, MCT, mcNew, mcNo, mcOk, mcOn, mcSelf, mcSet } from './services/security.js'
import { ago, say, useBy } from './components/shared.jsx'

/* ---------- Maker-checker ---------- */
export default function MakerChecker({ readOnly }) {
  useNetwork()
  const by = useBy()
  const toast = useToast()
  const [ty, setTy] = useState(MCT[0])
  const [d, setD] = useState('Override RTO for DZ shipment after customer called')
  const Q = MCQ.slice().reverse()
  const n = (s) => Q.filter((q) => q.st === s).length
  return (
    <>
      <PageHead title="Maker-checker approval" sub="Critical actions need two different people: one requests, another approves. Switch role in the header to act as the checker." />
      <Kpis items={[{ v: n('Pending'), l: 'Waiting for a checker', tone: 'r' }, { v: n('Approved'), l: 'Approved' }, { v: n('Rejected'), l: 'Rejected' }]} />
      <Card title="Requests">
        <Table empty cols={['Ref', 'Action', 'Detail', 'Maker', 'Raised', 'Status', '']}>
          {Q.map((q) => (
            <tr key={q.id}>
              <Td className="font-mono">{q.id}</Td>
              <Td>{q.ty}</Td>
              <Td><small>{q.d}</small></Td>
              <Td>{q.by}</Td>
              <Td className="whitespace-nowrap">{ago(q.t)}</Td>
              <Td><Badge tone={q.st === 'Approved' ? 'g' : q.st === 'Rejected' ? 'n' : 'y'}>{q.st}</Badge>{q.ck && <><br /><small>Checker: {q.ck}</small></>}</Td>
              <Td>{q.st === 'Pending' && !readOnly && (mcSelf(q, by) ? (
                <small className="text-muted">You raised this · another role must approve</small>
              ) : (
                <div className="flex gap-1.5"><Button small variant="primary" onClick={() => say(toast, mcOk(q, by))}>Approve</Button><Button small onClick={() => say(toast, mcNo(q, by))}>Reject</Button></div>
              ))}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {!readOnly && (
        <Card title="Raise a request">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Field label="Action"><select className={inputCls} value={ty} onChange={(e) => setTy(e.target.value)}>{MCT.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="Detail"><input className={inputCls} value={d} onChange={(e) => setD(e.target.value)} /></Field>
          </div>
          <Button className="mt-2" variant="primary" onClick={() => say(toast, mcNew(ty, d, by))}>Submit for approval</Button>
        </Card>
      )}
      <Card title="Actions that need a checker">
        <Table cols={['Action', 'Dual approval']}>
          {MCT.map((t) => (
            <tr key={t}>
              <Td>{t}</Td>
              <Td>{readOnly ? (mcOn(t) ? 'Required' : 'Single approval') : <label className="flex items-center gap-2"><input type="checkbox" checked={mcOn(t)} onChange={(e) => say(toast, mcSet(t, e.target.checked, by))} /> {mcOn(t) ? 'Required' : 'Single approval'}</label>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
