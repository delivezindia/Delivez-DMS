import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { CATS, NOWF, NOWO, cat, nw } from './services/now.js'
import { say, useNow } from './components/shared.jsx'

/* ---------- Failed delivery ---------- */
export default function FailedDelivery({ readOnly }) {
  useNow()
  const toast = useToast()
  const L = NOWO.filter((o) => o.st === 'Failed')
  return (
    <>
      <PageHead title="Failed delivery" sub="Customer contact attempts and the product-specific rule for what happens next." />
      <Card title="Rules by category">
        <Table cols={['Category', 'When delivery fails']}>{CATS.map((c) => <tr key={c}><Td><b>{c}</b></Td><Td>{NOWF[c]}</Td></tr>)}</Table>
      </Card>
      <Card title="Failed orders">
        {L.length ? (
          <Table cols={['Order', 'Category', 'Reason', 'Calls#', 'Next step', '']}>
            {L.map((o) => (
              <tr key={o.id}>
                <Td className="font-mono">{o.id}<br /><small className="font-sans text-muted">{o.cust}</small></Td><Td>{cat(o)}</Td><Td>{o.fail.why}</Td><Td num>{o.fail.calls}</Td>
                <Td className="text-[13.5px]">{o.fail.done ? <b className="text-ok">{o.fail.done}</b> : NOWF[cat(o)]}</Td>
                <Td className="whitespace-nowrap">{!o.fail.done && !readOnly && <><Button small onClick={() => say(toast, nw.call(o))}>Call again</Button> <Button small variant="primary" onClick={() => say(toast, nw.rule(o))}>Apply rule</Button></>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No failed orders</Empty>}
      </Card>
    </>
  )
}
