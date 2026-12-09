import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Kpis, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { DEP, ERP, day0, erpPost } from './services/integrations.js'
import { Adapter, FailNote, say, useMe } from './components/shared.jsx'

/* ---------- Finance (ERP) ---------- */
export default function FinanceIntegration({ readOnly }) {
  const { orders, stations } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const D = DEP.filter((x) => stations.includes(x.stn))
  const upi = orders.filter((o) => o.pod && o.pay === 'COD' && o.pod.pm === 'UPI' && o.pod.t >= day0())
  return (
    <Adapter k="erp" title="Finance and ERP" sub="Bank deposits, UPI collections and settlements are posted to the ledger; bank credits come back to confirm deposits." readOnly={readOnly} actions={!readOnly && <Button small variant="yellow" onClick={() => say(toast, erpPost(stations, by))}>Post credited deposits</Button>}>
      <Kpis items={[{ v: D.filter((x) => x.st !== 'Credited').length, l: 'Deposits awaiting bank credit', to: '/cod-finance/bank-deposits' }, { v: D.filter((x) => x.st === 'Credited' && !ERP[x.id]).length, l: 'Credited, not posted', tone: 'y' }, { v: D.filter((x) => ERP[x.id]).length, l: 'Posted to ledger', tone: 'g' }, { v: inr(upi.reduce((a, o) => a + o.cod, 0)), l: `UPI COD today · ${upi.length}` }]} />
      <FailNote k="pay" />
      <Card title="Deposits">
        {D.length ? (
          <Table cols={['Deposit', 'Station', 'Amount#', 'Bank status', 'Ledger']}>
            {D.slice().reverse().map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{x.stn}</Td><Td num>{inr(x.amt)}</Td><Td><Badge tone={x.st === 'Credited' ? 'g' : 'y'}>{x.st}</Badge></Td><Td>{ERP[x.id] ? `Posted ${fT(ERP[x.id])}` : '—'}</Td></tr>)}
          </Table>
        ) : <Empty>No deposits yet · create them in COD &amp; Finance › Bank deposits</Empty>}
      </Card>
    </Adapter>
  )
}
