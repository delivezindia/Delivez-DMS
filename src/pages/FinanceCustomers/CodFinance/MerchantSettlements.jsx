import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { MER, SET, codPaid, handedIn, rate, setNew, setPay, unsettled } from './services/finance.js'
import { merOf } from '@/data/pickups.js'
import { say, useFin } from './components/parts.jsx'

/* ---------- Merchant settlements ---------- */
export default function MerchantSettlements({ readOnly }) {
  const { orders } = useFin()
  const toast = useToast()
  const done = new Set(SET.flatMap((s) => s.ids))
  const rec = MER.map((m) => {
    const L = orders.filter((o) => o.ch !== 'B2B' && merOf(o) === m)
    const D = L.filter((o) => o.st === 'DEL' && o.pay === 'COD')
    const hand = D.filter(handedIn).reduce((a, o) => a + codPaid(o), 0)
    const set = D.filter((o) => done.has(o.id)).reduce((a, o) => a + codPaid(o), 0)
    const R = L.filter((o) => o.st === 'RTO')
    return { m, del: L.filter((o) => o.st === 'DEL').length, due: D.reduce((a, o) => a + o.cod, 0), col: D.reduce((a, o) => a + codPaid(o), 0), hand, set, rto: R.length, rtoC: R.reduce((a, o) => a + rate(o) * 0.8, 0) }
  })
  const U = MER.map((m) => {
    const os = unsettled(orders, m)
    const c = os.reduce((a, o) => a + o.cod, 0)
    const fr = os.reduce((a, o) => a + rate(o), 0)
    return { m, os, c, fee: c * 0.015, fr, net: c - c * 0.015 - fr, ready: os.filter(handedIn).length }
  }).filter((x) => x.os.length)
  return (
    <>
      <PageHead title={`${inr(U.reduce((a, x) => a + x.c, 0))} COD due to merchants`} sub="COD collected on behalf of merchants, remitted weekly after deducting the COD fee and freight." />
      <Card title="Delivery and collection reconciliation">
        <Table cols={['Merchant', 'Delivered#', 'COD due#', 'Collected#', 'Handed in#', 'Settled#', 'Pending#', 'RTOs#', 'RTO charges#']}>
          {rec.map((r) => <tr key={r.m}><Td><b>{r.m}</b></Td><Td num>{r.del}</Td><Td num>{inr(r.due)}</Td><Td num>{inr(r.col)}</Td><Td num>{inr(r.hand)}</Td><Td num>{inr(r.set)}</Td><Td num>{inr(r.hand - r.set)}</Td><Td num>{r.rto}</Td><Td num>{inr(r.rtoC)}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Only cash that riders have handed in can be settled. RTO charges are deducted at the next settlement.</p>
      </Card>
      <Card title="Unsettled">
        {U.length ? (
          <Table cols={['Merchant', 'Shipments#', 'COD collected#', 'COD fee 1.5%#', 'Freight#', 'Net payable#', '']}>
            {U.map((x) => <tr key={x.m}><Td>{x.m}</Td><Td num>{x.os.length}{x.ready < x.os.length && <><br /><small className="text-muted">{x.ready} handed in</small></>}</Td><Td num>{inr(x.c)}</Td><Td num>{inr(x.fee)}</Td><Td num>{inr(x.fr)}</Td><Td num><b>{inr(x.net)}</b></Td><Td>{!readOnly && <Button small variant="primary" disabled={!x.ready} onClick={() => say(toast, setNew(orders, x.m))}>Settle</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>Everything is settled</Empty>}
      </Card>
      <Card title="Settlements">
        {SET.length ? (
          <Table cols={['Batch', 'Merchant', 'Amount#', 'Created', 'Status', '']}>
            {SET.slice().reverse().map((s) => <tr key={s.id}><Td className="font-mono">{s.id}</Td><Td>{s.m}</Td><Td num>{inr(s.amt)}</Td><Td>{fT(s.t)}</Td><Td><Badge tone={s.st === 'Paid' ? 'g' : 'y'}>{s.st}</Badge></Td><Td>{s.utr ? <span className="font-mono text-[13px]">{s.utr}</span> : !readOnly && <Button small onClick={() => setPay(s)}>Mark paid</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>No settlements yet</Empty>}
      </Card>
    </>
  )
}
