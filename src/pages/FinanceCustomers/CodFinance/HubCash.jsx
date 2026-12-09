import { STATIONS } from '@/config/scope.js'
import { Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { DEP, HCASH, hcAck, isToday, runsIn } from './services/finance.js'
import { crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { useFin } from './components/parts.jsx'

/* ---------- Hub cash custody ---------- */
export default function HubCash({ readOnly }) {
  const { stations, user } = useFin()
  const toast = useToast()
  return (
    <>
      <PageHead title="Hub cash custody" sub="Each station cashier’s opening balance, receipts from riders and deposits to the bank." />
      {stations.map((k) => {
        const R = runsIn([k]).filter((d) => d.st === 'Closed' && isToday(d.ct || 0))
        const sup = crew().find((c) => c.stn === k && c.r === 'Supervisor')?.n ?? 'Station cashier'
        const open = Math.round(1500 + (k.charCodeAt(4) % 7) * 900)
        const rec = R.reduce((a, d) => a + (d.cash || 0), 0)
        const dep = DEP.filter((x) => x.stn === k && isToday(x.t)).reduce((a, x) => a + x.amt, 0)
        return (
          <Card key={k} title={`${STATIONS[k].name} · cashier ${sup}`}>
            <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[['Opening balance', open], ['Receipts today', rec], ['Deposits today', dep], ['Closing balance', open + rec - dep]].map(([l, v]) => <div key={l}><small className="text-muted">{l}</small><b className="block font-display text-2xl">{inr(v)}</b></div>)}
            </div>
            {R.length ? (
              <Table cols={['Run sheet', 'Rider', 'Counted#', 'Acknowledgement']}>
                {R.map((d) => <tr key={d.id}><Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td num>{inr(d.cash)}</Td><Td>{HCASH[d.id] ? <span className="text-ok">Counted by {HCASH[d.id].by} · {fT(HCASH[d.id].t)}</span> : !readOnly && <Button small onClick={() => toast(hcAck(d, user.name))}>Count and acknowledge</Button>}</Td></tr>)}
              </Table>
            ) : <p className="text-muted">No run sheets closed today.</p>}
          </Card>
        )
      })}
    </>
  )
}
