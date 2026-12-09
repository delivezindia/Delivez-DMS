import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { CODHOLD } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { codHold, codInvestigate, codSignals, invOf, mcPendingFor, mcRaise } from './services/security.js'
import { SP, say, sevTone, useBy } from './components/shared.jsx'

/* ---------- COD fraud ---------- */
export default function CodFraud({ readOnly }) {
  const { orders, stations } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const R = codSignals(orders, stations)
  return (
    <>
      <PageHead title="COD fraud detection" sub="Unusual collection and deposit patterns: short hand-ins, delayed deposits, odd cash share and shared UPI IDs." />
      <Kpis items={[{ v: R.length, l: 'Signals' }, { v: R.filter((s) => s.sev === 'High').length, l: 'High severity', tone: 'r' }, { v: Object.keys(CODHOLD).length, l: 'Riders on COD hold', tone: 'y' }]} />
      <Card title="Signals">
        {R.length ? (
          <Table cols={['Signal', 'Who', 'Detail', 'Severity', '']}>
            {R.map((s) => {
              const inv = invOf(s.k)
              const wo = s.drs && mcPendingFor({ t: 'writeoff', drs: s.drs.id })
              return (
                <tr key={s.k} className={s.sev === 'High' ? 'bg-accent/5' : ''}>
                  <Td>{s.sig}</Td>
                  <Td>{s.who}{s.rider && CODHOLD[s.rider] && <><br /><Badge tone="y">COD on hold</Badge></>}</Td>
                  <Td className="text-[13.5px]">{s.d}</Td>
                  <Td><Badge tone={sevTone(s.sev)}>{s.sev}</Badge></Td>
                  <Td>{!readOnly && (
                    <div className="flex flex-col items-start gap-1">
                      {inv ? <Badge tone="b">{inv.id} · {inv.st}</Badge> : <Button small onClick={() => say(toast, codInvestigate(s, by))}>Investigate</Button>}
                      {s.rider && !CODHOLD[s.rider] && <Button small variant="red" onClick={() => say(toast, codHold(s.rider, by))}>Hold rider COD</Button>}
                      {s.drs && (wo ? <Badge tone="y">{wo.id} · write-off pending</Badge> : <Button small onClick={() => say(toast, mcRaise({ ty: 'COD write-off', d: `Write off ${inr(s.drs.cashExp - s.drs.cash)} short on ${s.drs.id} (${s.drs.rider})`, act: { t: 'writeoff', drs: s.drs.id }, by }))}>Request write-off</Button>)}
                    </div>
                  )}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No COD signals in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">A COD hold stops dispatch from giving the rider COD shipments. Releasing a hold and writing off a shortfall both need a second person in <Link className="font-semibold underline" to={`${SP}maker-checker`}>Maker-checker</Link>.</p>
      </Card>
      {Object.keys(CODHOLD).length > 0 && (
        <Card title="Riders on COD hold">
          <Table cols={['Rider', 'Since', '']}>
            {Object.entries(CODHOLD).map(([r, t]) => {
              const q = mcPendingFor({ t: 'codrel', r })
              return <tr key={r}><Td>{r}</Td><Td>{fT(t)}</Td><Td>{!readOnly && (q ? <Badge tone="y">{q.id} · release pending</Badge> : <Button small onClick={() => say(toast, mcRaise({ ty: 'COD hold release', d: `Release COD hold on ${r} after investigation`, act: { t: 'codrel', r }, by }))}>Request release</Button>)}</Td></tr>
            })}
          </Table>
        </Card>
      )}
    </>
  )
}
