import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { IDEM, dlq, dlqAll, dlqDrop, dlqRetry, lcAgo, sysN } from './services/integrations.js'
import { Cap, Mono, od, say, useMe } from './components/shared.jsx'

/* ---------- Failed transactions and duplicate prevention ---------- */
export default function FailedTransactions({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const D = dlq().slice().reverse()
  return (
    <>
      <PageHead title="Failed transactions and duplicate prevention" sub="Messages that failed after automatic retries wait here for recovery. Duplicate messages are caught by idempotency keys and never executed twice." actions={!readOnly && D.some((d) => d.st === 'Failed') && <Button variant="yellow" onClick={() => say(toast, dlqAll(by))}>Retry all</Button>} />
      <Card title="Failed transactions">
        <Table cols={['Event', 'System', 'Type', 'Reference', 'Error', 'Retries#', 'Since', 'Status', '']}>
          {D.map((d) => (
            <tr key={d.id} className={od(d.st === 'Failed')}>
              <Td><Mono>{d.id}</Mono></Td><Td>{sysN(d.sys)}</Td><Td>{d.ev}</Td><Td><Mono>{d.ref}</Mono></Td>
              <Td className="text-[13.5px]">{d.err}</Td><Td num>{d.n}</Td><Td className="whitespace-nowrap">{lcAgo(d.t)}</Td>
              <Td><Badge tone={d.st === 'Recovered' ? 'g' : d.st === 'Discarded' ? 'n' : 'r'}>{d.st}</Badge></Td>
              <Td>{!readOnly && d.st === 'Failed' && <div className="flex flex-wrap items-center gap-2"><Button small variant="primary" onClick={() => say(toast, dlqRetry(d, by))}>Fix and retry</Button><button className="font-semibold text-info hover:underline" onClick={() => say(toast, dlqDrop(d, by))}>Discard</button></div>}</Td>
            </tr>
          ))}
        </Table>
        <Cap>Automatic retries back off 1, 5, 15 and 60 minutes before a message lands here.</Cap>
      </Card>
      <Card title="Duplicates blocked">
        <Table cols={['When', 'System', 'Event', 'Reference', 'What happened']}>
          {IDEM().map((x, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td>{sysN(x.sys)}</Td><Td>{x.ev}</Td><Td><Mono>{x.ref}</Mono></Td><Td className="text-[13.5px]">{x.why}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
