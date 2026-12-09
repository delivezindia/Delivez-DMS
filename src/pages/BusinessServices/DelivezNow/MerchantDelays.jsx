import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { NOWO, RECOVERY, nowM, nowRdy, nw } from './services/now.js'
import { mins, say, useNow } from './components/shared.jsx'

/* ---------- Merchant delays ---------- */
export default function MerchantDelays({ readOnly }) {
  useNow()
  const toast = useToast()
  const L = NOWO.filter((o) => o.st === 'Delayed' || (['Preparing', 'Accepted'].includes(o.st) && nowRdy(o) < Date.now()))
  return (
    <>
      <PageHead title="Merchant delays" sub="Rider waiting time and preparation delays, with recovery options." />
      <Card title="Delayed orders">
        {L.length ? (
          <Table cols={['Order', 'Merchant', 'Late by', 'Rider waiting', 'Recovery', '']}>
            {L.map((o) => (
              <tr key={o.id}>
                <Td className="font-mono">{o.id}</Td><Td>{nowM(o)[0]}</Td>
                <Td className="font-semibold text-accent">{Math.max(1, -mins(nowRdy(o)))} min</Td>
                <Td>{o.mwait ? `${o.mwait} min` : '—'}</Td><Td>{o.rec || '—'}</Td>
                <Td>{!readOnly && <div className="flex flex-col items-start gap-1">{RECOVERY.map((k) => <Button key={k} small variant={/Cancel/.test(k) ? 'red' : 'default'} onClick={() => say(toast, nw.recover(o, k))}>{k}</Button>)}</div>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No merchant delays</Empty>}
      </Card>
    </>
  )
}
