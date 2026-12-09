import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fmtN, inr } from '@/utils/format.js'
import { TEXP, exOk, exSub, expEst, expTot, planKm, tType } from './services/transport.js'
import { useTM } from './components/parts.jsx'

export default function TripExpenses({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const T = trips.slice(-30).reverse()
  const row = (t) => {
    const e = expEst(t)
    const x = TEXP[t.id]
    return { t, e, x, v: x ?? e }
  }
  const R = T.map(row)
  const sum = (k) => inr(trips.map(row).reduce((a, r) => a + r.v[k], 0))

  return (
    <>
      <PageHead title="Trip expense management" sub="Fuel, tolls, parking and driver allowances for every trip: estimate at planning, actuals with receipts, then approval." />
      <Kpis items={[{ v: sum('fuel'), l: 'Fuel' }, { v: sum('toll'), l: 'Tolls' }, { v: sum('park'), l: 'Parking' }, { v: sum('allow'), l: 'Allowances' }, { v: sum('frt'), l: 'Rail and air freight' }]} />
      <Card title="Trips">
        <Table cols={['Trip', 'Vehicle', 'Fuel#', 'Tolls#', 'Parking#', 'Allowance#', 'Total#', 'Status', '']}>
          {R.map(({ t, e, x, v }) => {
            const tot = x ? expTot(x) : e.tot
            const hi = x && tot > e.tot * 1.1
            const [st, tone] = !x ? ['Estimate', 'n'] : x.st === 'Approved' ? ['Approved', 'g'] : hi ? ['Over 10%', 'r'] : ['Submitted', 'y']
            return (
              <tr key={t.id} className={hi && x.st !== 'Approved' ? '[&>td]:bg-[#fdeff0]' : ''}>
                <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{tType(t)} · {fmtN(planKm(t))} km</small></Td>
                <Td>{t.veh}<br /><small className="text-muted">{t.vt}</small></Td>
                <Td num>{inr(v.fuel)}</Td><Td num>{inr(v.toll)}</Td><Td num>{inr(v.park)}</Td><Td num>{inr(v.allow)}</Td>
                <Td num><b>{inr(tot)}</b>{x && <><br /><small className="text-muted">est. {inr(e.tot)}</small></>}</Td>
                <Td><Badge tone={tone}>{st}</Badge>{x && <><br /><small className="text-muted">{x.rc} receipts</small></>}</Td>
                <Td>
                  {!readOnly && t.st === 'Arrived' && !x && <Button small onClick={() => { exSub(t); toast('Actuals submitted with 4 receipts') }}>Add actuals</Button>}
                  {!readOnly && x?.st === 'Submitted' && <Button small variant="primary" onClick={() => { exOk(t); toast('Approved · sent to finance') }}>Approve</Button>}
                </Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Fuel at ₹92/litre by vehicle mileage, tolls by axle class, ₹150 parking per stop, ₹650 driver allowance per day. Approved totals go to finance.</p>
      </Card>
    </>
  )
}
