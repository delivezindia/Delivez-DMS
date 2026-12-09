import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, Card, Field, Modal, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { approve, mOf, reject } from '../services/masterData.js'

export const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

export const useMe = () => {
  const u = useAuth()?.user
  return { by: u?.name ?? 'Unknown', role: u?.role }
}

export function Queue({ L, readOnly, title }) {
  const { by } = useMe()
  const toast = useToast()
  const [rej, setRej] = useState(null)
  const [why, setWhy] = useState('')
  if (!L.length) return null
  return (
    <Card title={title}>
      <Table cols={['Ref', 'Master', 'Change', 'Before', 'Requested by', 'Status', '']}>
        {L.map((q) => (
          <tr key={q.id}>
            <Td className="font-mono">{q.id}</Td>
            <Td>{mOf(q.k)[1]}</Td>
            <Td className="text-[13.5px]"><b>{q.op === 'add' ? 'Add' : 'Edit'} {q.row[0]}</b>: {q.row.join(' · ')}</Td>
            <Td className="text-[13px] text-muted">{q.base ? q.base.join(' · ') : '—'}</Td>
            <Td>{q.by}<br /><small className="text-muted">{fT(q.t)}</small></Td>
            <Td><Badge tone={q.st === 'Approved' ? 'g' : q.st === 'Pending' ? 'y' : 'n'}>{q.st}</Badge>{q.ck && <><br /><small className="text-muted">{q.ck}{q.why ? ` · ${q.why}` : ''}</small></>}</Td>
            <Td>{q.st === 'Pending' && !readOnly && (q.by === by ? (
              <div className="flex flex-col items-start gap-1"><small className="text-muted">You raised this</small><Button small onClick={() => say(toast, reject(q, by, ''))}>Withdraw</Button></div>
            ) : (
              <div className="flex gap-1.5"><Button small variant="primary" onClick={() => say(toast, approve(q, by))}>Approve</Button><Button small variant="red" onClick={() => { setRej(q); setWhy('') }}>Reject</Button></div>
            ))}</Td>
          </tr>
        ))}
      </Table>
      {rej && (
        <Modal title={`Reject ${rej.id}`} onClose={() => setRej(null)} footer={<><Button onClick={() => setRej(null)}>Cancel</Button><Button variant="red" onClick={() => { const r = reject(rej, by, why); say(toast, r); if (!r.err) setRej(null) }}>Reject</Button></>}>
          <Field label="Reason"><input className={inputCls} autoFocus value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
        </Modal>
      )}
    </Card>
  )
}
