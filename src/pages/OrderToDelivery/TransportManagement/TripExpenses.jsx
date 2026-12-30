import { Badge, Button, Card, Kpis, PageHead, Td, useToast } from '@/components/ui'
import { fmtN, inr } from '@/utils/format.js'
import { DIESEL, TEXP, exOk, exSub, expEst, tType, tripKm } from './services/transport.js'
import { HT, Sub, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveTripExpenses } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function TripExpenses(props) {
  return USE_API ? <LiveTripExpenses {...props} /> : <SampleTripExpenses {...props} />
}

const KS = ['fuel', 'toll', 'park', 'allow', 'frt']

function SampleTripExpenses({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const E = trips.slice(-30).reverse().map((t) => [t, expEst(t), TEXP[t.id]])
  const sum = (k) => E.reduce((a, [, e, x]) => a + ((x && x[k]) ?? e[k]), 0)

  return (
    <>
      <PageHead title="Trip expense management" sub="Fuel, tolls, parking and driver allowances for every trip: estimate at planning, actuals with receipts, then approval." />
      <Kpis items={[
        { v: inr(sum('fuel')), l: 'Fuel' },
        { v: inr(sum('toll')), l: 'Tolls' },
        { v: inr(sum('park')), l: 'Parking' },
        { v: inr(sum('allow')), l: 'Allowances' },
        { v: inr(sum('frt')), l: 'Rail and air freight' },
      ]} />
      <Card title="Trips">
        <Sub>Fuel at ₹{DIESEL}/litre by vehicle mileage, tolls by axle class, ₹150 parking per stop, ₹650 driver allowance per day. Approved totals go to finance.</Sub>
        <HT cols={['Trip', 'Vehicle', 'Fuel#', 'Tolls#', 'Parking#', 'Allowance#', 'Total#', 'Status', '']}>
          {E.map(([t, e, x]) => {
            const v = (k) => (x ? x[k] : e[k])
            const tot = KS.reduce((a, k) => a + v(k), 0)
            const over = x && tot > e.tot * 1.1
            return (
              <tr key={t.id} className={over ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{tType(t)} · {fmtN(tripKm(t))} km</small></Td>
                <Td>{t.vt}</Td>
                <Td num>{inr(v('fuel'))}</Td><Td num>{inr(v('toll'))}</Td><Td num>{inr(v('park'))}</Td><Td num>{inr(v('allow'))}</Td>
                <Td num><b>{inr(tot)}</b>{x && <><br /><small className="text-muted">est. {inr(e.tot)}</small></>}</Td>
                <Td>{!x ? <Badge>Estimate</Badge> : x.st === 'Approved' ? <Badge tone="g">Approved</Badge> : <Badge tone={over ? 'r' : 'y'}>{over ? 'Over 10%' : 'Submitted'}</Badge>}</Td>
                <Td>
                  {!readOnly && t.st === 'Arrived' && !x && <Button small onClick={() => { exSub(t); toast('Actuals submitted with 4 receipts') }}>Add actuals</Button>}
                  {!readOnly && x && x.st !== 'Approved' && <Button small variant="primary" onClick={() => { exOk(t); toast('Approved · sent to finance') }}>Approve</Button>}
                </Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}
