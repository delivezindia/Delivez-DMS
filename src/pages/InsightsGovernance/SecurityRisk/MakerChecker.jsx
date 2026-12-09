import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Field, Grid, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { MCQ, MCT, mcNo, mcOk, mcOn, mcRaise, mcToggle } from './services/security.js'
import { ago, say, useMe } from './components/shared.jsx'

/* ---------- Maker-checker ---------- */
export default function MakerChecker({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const [ty, setTy] = useState(MCT[0])
  const [d, setD] = useState('')
  const [rej, setRej] = useState(null)
  const [why, setWhy] = useState('')
  const Q = MCQ.slice().reverse()
  const n = (s) => MCQ.filter((q) => q.st === s).length
  return (
    <>
      <PageHead title="Maker-checker approval" sub="Critical actions need two different people: one requests, another approves. Requests from Fake delivery detection and COD fraud arrive here." />
      <Kpis items={[{ v: n('Pending'), l: 'Waiting for a checker', tone: 'r' }, { v: n('Approved'), l: 'Approved', tone: 'g' }, { v: n('Rejected') + n('Withdrawn'), l: 'Rejected or withdrawn' }]} />
      <Card title="Requests">
        {Q.length ? (
          <Table cols={['Ref', 'Action', 'Detail', 'Maker', 'Raised', 'Status', '']}>
            {Q.map((q) => {
              const self = q.by === by
              return (
                <tr key={q.id}>
                  <Td className="font-mono">{q.id}</Td>
                  <Td>{q.ty}</Td>
                  <Td className="text-[13.5px]">{q.d}{q.why && <><br /><small className="text-muted">Reason: {q.why}</small></>}</Td>
                  <Td>{q.by}</Td>
                  <Td className="whitespace-nowrap">{ago(q.t)}</Td>
                  <Td><Badge tone={q.st === 'Approved' ? 'g' : q.st === 'Pending' ? 'y' : 'n'}>{q.st}</Badge>{q.ck && <><br /><small className="text-muted">Checker: {q.ck}</small></>}</Td>
                  <Td>{q.st === 'Pending' && !readOnly && (self ? (
                    <div className="flex flex-col items-start gap-1"><small className="text-muted">You raised this · another person must approve</small><Button small onClick={() => say(toast, mcNo(q, by, ''))}>Withdraw</Button></div>
                  ) : (
                    <div className="flex gap-1.5"><Button small variant="primary" onClick={() => say(toast, mcOk(q, by))}>Approve</Button><Button small variant="red" onClick={() => { setRej(q); setWhy('') }}>Reject</Button></div>
                  ))}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No requests</Empty>}
      </Card>
      <Grid cols="g2">
        <Card title="Raise a request">
          <div className="grid gap-2.5">
            <Field label="Action"><select className={inputCls} disabled={readOnly} value={ty} onChange={(e) => setTy(e.target.value)}>{MCT.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="Detail"><input className={inputCls} disabled={readOnly} placeholder="e.g. Override RTO for DZ shipment after the customer called" value={d} onChange={(e) => setD(e.target.value)} /></Field>
            {!readOnly && <div><Button variant="primary" onClick={() => { const r = mcRaise({ ty, d, by }); say(toast, r); if (!r.err) setD('') }}>Submit for approval</Button></div>}
          </div>
        </Card>
        <Card title="Actions that need a checker">
          <Table cols={['Action', 'Dual approval']}>
            {MCT.map((t) => <tr key={t}><Td>{t}</Td><Td><label className="flex items-center gap-2"><input type="checkbox" disabled={readOnly} checked={mcOn(t)} onChange={(e) => say(toast, mcToggle(t, e.target.checked, by, role))} />{mcOn(t) ? 'Required' : 'Single approval'}</label></Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Only a super administrator can change these. With single approval the action is applied as soon as it is raised.</p>
        </Card>
      </Grid>
      {rej && (
        <Modal title={`Reject ${rej.id}`} onClose={() => setRej(null)} footer={<><Button onClick={() => setRej(null)}>Cancel</Button><Button variant="red" onClick={() => { const r = mcNo(rej, by, why); say(toast, r); if (!r.err) setRej(null) }}>Reject</Button></>}>
          <p className="mb-2 text-[14px]">{rej.ty}: {rej.d}</p>
          <Field label="Reason"><input className={inputCls} autoFocus value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
        </Modal>
      )}
    </>
  )
}
