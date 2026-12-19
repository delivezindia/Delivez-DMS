import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { MER, SET, finO, handedIn, rate, setNew, setPay, unsettled } from './services/finance.js'
import { merOf } from '@/data/pickups.js'
import { RED, say, useFin } from './components/parts.jsx'

/* ---------- Merchant settlements ---------- */
export default function MerchantSettlements({ readOnly }) {
  const { orders, user } = useFin()
  const toast = useToast()
  const done = new Set(SET.flatMap((s) => s.ids))
  const sum = (L) => L.reduce((a, o) => a + o.cod, 0)
  const rec = MER.map((m) => {
    const L = finO(orders).filter((o) => merOf(o) === m && o.ch !== 'B2B')
    const del = L.filter((o) => o.st === 'DEL')
    const cod = del.filter((o) => o.pay === 'COD')
    const coll = cod.filter((o) => o.pod)
    const R = L.filter((o) => o.st === 'RTO')
    return { m, del: del.length, due: sum(cod), col: sum(coll), hand: sum(coll.filter(handedIn)), set: sum(cod.filter((o) => done.has(o.id))), rto: R.length, rtoC: R.reduce((a, o) => a + rate(o) * 0.8, 0) }
  }).filter((r) => r.del || r.rto)
  // Unsettled COD per merchant, in the order the shipments appear.
  const all = unsettled(orders)
  const g = {}
  all.forEach((o) => (g[merOf(o)] ??= []).push(o))
  const U = Object.entries(g).map(([m, os]) => {
    const c = sum(os)
    const fr = os.reduce((a, o) => a + rate(o), 0)
    return { m, os, c, fee: c * 0.015, fr, net: c - c * 0.015 - fr }
  })
  return (
    <>
      <PageHead title={`${inr(sum(all))} COD due to merchants`} sub="COD collected on behalf of merchants, remitted weekly after deducting the COD fee and freight." />
      <Card title="Delivery and collection reconciliation">
        <Table empty cols={['Merchant', 'Delivered#', 'COD due#', 'Collected#', 'Handed in#', 'Settled#', 'Pending#', 'RTOs#', 'RTO charges#']}>
          {rec.map((r) => <tr key={r.m} className={r.col < r.due ? RED : ''}><Td><b>{r.m}</b></Td><Td num>{r.del}</Td><Td num>{inr(r.due)}</Td><Td num>{inr(r.col)}</Td><Td num>{inr(r.hand)}</Td><Td num>{inr(r.set)}</Td><Td num>{inr(r.hand - r.set)}</Td><Td num>{r.rto}</Td><Td num>{inr(r.rtoC)}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Only cash that riders have handed in can be settled. RTO charges are deducted at the next settlement.</p>
      </Card>
      <Card title="Unsettled">
        <Table empty cols={['Merchant', 'Shipments#', 'COD collected#', 'COD fee 1.5%#', 'Freight#', 'Net payable#', '']}>
          {U.map((x) => <tr key={x.m}><Td><b>{x.m}</b></Td><Td num>{x.os.length}</Td><Td num>{inr(x.c)}</Td><Td num>−{inr(x.fee)}</Td><Td num>−{inr(x.fr)}</Td><Td num><b>{inr(x.net)}</b></Td><Td>{!readOnly && <Button small variant="primary" onClick={() => say(toast, setNew(orders, x.m))}>Settle</Button>}</Td></tr>)}
        </Table>
      </Card>
      <Card title="Settlements">
        <Table empty cols={['Batch', 'Merchant', 'Amount#', 'Created', 'Status', 'UTR']}>
          {SET.slice().reverse().map((s) => <tr key={s.id}><Td className="font-mono">{s.id}</Td><Td>{s.m}</Td><Td num>{inr(s.amt)}</Td><Td>{fT(s.t)}</Td><Td><Badge tone={s.st === 'Paid' ? 'g' : 'y'}>{s.st}</Badge></Td><Td>{s.utr ? s.utr : !readOnly && <Button small onClick={() => say(toast, setPay(s, user.name))}>Mark paid</Button>}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
