import { STATIONS } from '@/config/scope.js'
import { Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { ymd2 } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { DEP, HCASH, h01, hcAck, isToday, now } from './services/finance.js'
import { crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { useFin } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveHubCash } from './components/LiveCash.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function HubCash(props) {
  return USE_API ? <LiveHubCash {...props} /> : <SampleHubCash {...props} />
}

/* ---------- Hub cash custody ---------- */
function SampleHubCash({ readOnly }) {
  const { stations, drs, user } = useFin()
  const toast = useToast()
  return (
    <>
      <PageHead title="Hub cash custody" sub="Each station cashier’s opening balance, receipts from riders and deposits to the bank." />
      {stations.map((k) => {
        const R = drs.filter((d) => d.stn === k && d.st === 'Closed' && isToday(d.ct || 0))
        const sup = crew().find((c) => c.stn === k && c.r === 'Supervisor')?.n ?? 'Station supervisor'
        const open = Math.round(h01(`${k}${ymd2(now())}ob`) * 8) * 1000
        const rec = R.reduce((a, d) => a + (d.cash || 0), 0)
        const dep = DEP.filter((x) => x.stn === k && isToday(x.t)).reduce((a, x) => a + x.amt, 0)
        return (
          <Card key={k} title={`${STATIONS[k].name} · cashier ${sup}`}>
            <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[['Opening balance', open], ['Receipts today', rec], ['Deposits today', dep], ['Closing balance', open + rec - dep]].map(([l, v]) => <div key={l}><small className="text-muted">{l}</small><b className="block font-display text-2xl">{inr(v)}</b></div>)}
            </div>
            {R.length ? (
              <Table cols={['Run sheet', 'Rider', 'Counted#', 'Acknowledgement']}>
                {R.map((d) => <tr key={d.id}><Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td num>{inr(d.cash)}</Td><Td>{HCASH[d.id] ? <><span className="text-ok">Counted by {HCASH[d.id].by}</span><br /><small className="text-muted">{fT(HCASH[d.id].t)}</small></> : !readOnly && <Button small variant="primary" onClick={() => toast(hcAck(d, user.name))}>Count and acknowledge</Button>}</Td></tr>)}
              </Table>
            ) : <p className="text-muted">No run sheets closed today.</p>}
          </Card>
        )
      })}
    </>
  )
}
