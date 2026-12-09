import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import { fo } from '@/data/hub.js'
import { IDEM, dlq, dlqAll, dlqDrop, dlqRetry, sysN } from './services/integrations.js'
import { ago, say, useMe } from './components/shared.jsx'

/* ---------- Failed transactions ---------- */
export default function FailedTransactions({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const [drop, setDrop] = useState(null)
  const [why, setWhy] = useState('')
  const D = dlq().slice().reverse()
  const F = D.filter((d) => d.st === 'Failed')
  return (
    <>
      <PageHead title="Failed transactions and duplicate prevention" sub="Messages that failed after automatic retries wait here for recovery. Duplicate messages are caught by idempotency keys and never executed twice." actions={!readOnly && F.length > 0 && <Button variant="yellow" onClick={() => say(toast, dlqAll(by))}>Retry all</Button>} />
      <Kpis items={[{ v: F.length, l: 'Waiting for recovery', tone: 'r' }, { v: D.filter((d) => d.st === 'Recovered').length, l: 'Recovered', tone: 'g' }, { v: D.filter((d) => d.st === 'Discarded').length, l: 'Discarded' }, { v: IDEM.length, l: 'Duplicates blocked' }]} />
      <Card title="Failed transactions">
        <Table cols={['Event', 'System', 'Type', 'Reference', 'Error', 'Attempts#', 'Since', 'Status', '']}>
          {D.map((d) => {
            const o = d.o && fo(d.o)
            return (
              <tr key={d.id} className={d.st === 'Failed' ? 'bg-accent/5' : ''}>
                <Td className="font-mono">{d.id}</Td><Td>{sysN(d.sys)} <small className="text-muted">· {d.dir}</small></Td><Td>{d.ev}</Td>
                <Td>{o ? <AwbLink o={o} /> : <span className="font-mono text-[13px]">{d.ref}</span>}</Td>
                <Td className="text-[13.5px]">{d.err}{d.res && <><br /><small className="text-muted">{d.st} by {d.by}: {d.res}</small></>}</Td>
                <Td num>{d.n}</Td><Td className="whitespace-nowrap">{ago(d.t)}</Td>
                <Td><Badge tone={d.st === 'Recovered' ? 'g' : d.st === 'Discarded' ? 'n' : 'r'}>{d.st}</Badge></Td>
                <Td>{!readOnly && d.st === 'Failed' && <div className="flex flex-col items-start gap-1"><Button small variant="primary" onClick={() => say(toast, dlqRetry(d, by))}>Fix and retry</Button><Button small onClick={() => { setDrop(d); setWhy('') }}>Discard</Button></div>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Automatic retries back off 1, 5, 15 and 60 minutes before a message lands here. A retry fails while its system is disconnected.</p>
      </Card>
      <Card title="Duplicates blocked">
        <Table cols={['When', 'System', 'Event', 'Reference', 'What happened']}>
          {IDEM.map((x, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td>{sysN(x.sys)}</Td><Td>{x.ev}</Td><Td className="font-mono text-[13px]">{x.ref}</Td><Td>{x.why}</Td></tr>)}
        </Table>
      </Card>
      {drop && (
        <Modal title={`Discard ${drop.id}?`} onClose={() => setDrop(null)} footer={<><Button onClick={() => setDrop(null)}>Cancel</Button><Button variant="red" onClick={() => { const r = dlqDrop(drop, why, by); say(toast, r); if (!r.err) setDrop(null) }}>Discard</Button></>}>
          <p className="mb-2 text-[14px]">{drop.ev} · {drop.ref}. The message will not be sent again.</p>
          <Field label="Reason"><input className={inputCls} autoFocus value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. UTR belongs to another courier" /></Field>
        </Modal>
      )}
    </>
  )
}
