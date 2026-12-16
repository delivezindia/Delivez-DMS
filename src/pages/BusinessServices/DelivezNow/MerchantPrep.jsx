import { Button, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { NOWO, nowM, nowRdy, nw } from './services/now.js'
import { St, hm, useNow } from './components/shared.jsx'

/* ---------- Merchant preparation ---------- */
export default function MerchantPrep({ readOnly }) {
  useNow()
  const L = NOWO.filter((o) => ['Accepted', 'Preparing', 'Ready', 'Delayed'].includes(o.st))
  const n = (s) => NOWO.filter((o) => o.st === s).length
  return (
    <>
      <PageHead title="Merchant preparation" sub="Accepted, preparing, ready and delayed orders at each merchant." />
      <Kpis items={[{ v: n('Accepted'), l: 'Accepted' }, { v: n('Preparing'), l: 'Preparing' }, { v: n('Ready'), l: 'Ready' }, { v: n('Delayed'), l: 'Delayed', tone: 'r' }]} />
      <Card title="Orders">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Merchants update status from the Delivez Partners app; buttons here stand in for it.</p>
          <Table empty cols={['Order', 'Merchant', 'Status', 'Promised ready', 'Update']}>
            {L.map((o) => (
              <tr key={o.id}>
                <Td className="font-mono">{o.id}</Td><Td>{nowM(o)[0]}</Td><Td><St o={o} /></Td>
                <Td className={nowRdy(o) < Date.now() && o.st !== 'Ready' ? 'font-semibold text-accent' : ''}>{hm(nowRdy(o))}</Td>
                <Td className="whitespace-nowrap">{!readOnly && (
                  <div className="flex gap-1.5">
                    {o.st === 'Accepted' && <Button small onClick={() => nw.status(o, 'Preparing')}>Preparing</Button>}
                    {['Preparing', 'Delayed'].includes(o.st) && <Button small variant="primary" onClick={() => nw.status(o, 'Ready')}>Ready</Button>}
                    {o.st === 'Preparing' && <Button small onClick={() => nw.status(o, 'Delayed')}>Delayed</Button>}
                  </div>
                )}</Td>
              </tr>
            ))}
          </Table>
      </Card>
    </>
  )
}
