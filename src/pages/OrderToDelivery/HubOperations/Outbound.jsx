import { useNavigate } from 'react-router-dom'
import { USE_API } from '@/config/env.js'
import { LiveOutbound } from './components/LiveHub.jsx'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { stnBlocked } from '@/config/permissions.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { VCAP, VCOST } from '@/data/network.js'
import { dest, loadOk, tripWt } from '@/data/hub.js'
import { Badge, Button, Card, Grid, Kpis, PageHead, StatusBadge, Td, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { inr } from '@/utils/format.js'
import { startTrip } from './services/hubOps.js'
import { HT, Sub, UBar, useHub } from './components/parts.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function Outbound(props) {
  return USE_API ? <LiveOutbound {...props} /> : <SampleOutbound {...props} />
}

function SampleOutbound({ readOnly }) {
  const { orders, drs, MF, TR } = useHub()
  const { user } = useAuth()
  const toast = useToast()
  const nav = useNavigate()
  const planned = TR.filter((t) => t.st === 'Planned')
  const waiting = MF.filter((m) => !m.trip)
  const hl = orders.filter((o) => o.hl && o.st !== 'DEL').concat(orders.filter((o) => o.hl && o.st === 'DEL').slice(-5))
  const dispatch = (t, msg = 'scanned and departed') => {
    if (!t.handover) return toast(`${t.id}: dispatch blocked · finish warehouse handover scans and checks first`, true)
    if (!loadOk(t)) return toast(`${t.id}: dispatch blocked · load ${tripWt(t)} kg exceeds ${t.vt} capacity`, true)
    if (startTrip(t) === false) return toast(`${t.id}: dispatch blocked · finish warehouse handover scans and checks first`, true)
    toast(`${t.id} ${msg}`)
  }

  return (
    <>
      <PageHead title="Outbound" sub="Everything leaving: shipments to bag, bags waiting for a vehicle, trips ready to depart and riders out." />
      <Card title="Load validation before dispatch">
        <Sub>A trip is dispatched only when its load fits the vehicle and the warehouse handover is confirmed.</Sub>
        <HT cols={['Trip', 'Vehicle', 'Bags#', 'Load', 'Handover', 'Verdict', '']}>
          {planned.map((t) => {
            const w = tripWt(t)
            const cap = VCAP[t.vt] || 5000
            const ok = loadOk(t)
            return (
              <tr key={t.id} className={ok ? '' : '[&>td]:bg-[#fde8ea]'}>
                <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{dest(t.to)}</small></Td>
                <Td>{t.veh}<br /><small className="text-muted">{t.vt} · {cap.toLocaleString('en-IN')} kg</small></Td>
                <Td num>{(t.mfs || []).length}</Td>
                <Td className="min-w-[130px]"><UBar u={Math.round((w / cap) * 100)} /><small>{w} kg</small></Td>
                <Td>{t.handover ? <Badge tone="g">Confirmed</Badge> : <Badge tone="y">Pending</Badge>}</Td>
                <Td>{!ok ? <span className="font-semibold text-accent">Overloaded · re-plan</span> : t.handover ? <span className="font-semibold text-ok">Cleared to dispatch</span> : 'Waiting for handover'}</Td>
                <Td>{!readOnly && ok && (t.handover ? <Button small variant="yellow" onClick={() => dispatch(t)}>Dispatch</Button> : <Button small onClick={() => nav(`/hub-operations/warehouse-handover?trip=${t.id}`)}>Handover</Button>)}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      {hl.length > 0 && (
        <Card title="Hyperlocal bypass">
          <Sub>No feeder trip, no station inbound: shipments leave the FC with the rider.</Sub>
          <HT cols={['Shipment', 'Route', 'Status', 'Saved']}>
            {hl.map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{FCS[o.fc].name} → customer</Td><Td><StatusBadge st={o.st} /></Td><Td>≈3 h · {inr((VCOST['14 ft'] * 35) / 12)}</Td></tr>)}
          </HT>
        </Card>
      )}
      <Kpis
        items={[
          { v: orders.filter((o) => o.st === 'RTD').length, l: 'To bag', to: '/outbound-dispatch/outbound-overview' },
          { v: waiting.length, l: 'Bags without vehicle', to: '/transport-management/line-haul-and-feeder-trips' },
          { v: planned.length, l: 'Trips to depart', to: '/transport-management/line-haul-and-feeder-trips' },
          { v: drs.filter((d) => d.st === 'Open').length, l: 'Riders out', to: '/lastmile-dispatch/riders-on-run' },
        ]}
      />
      <Grid>
        <Card title="Trips ready to depart">
          <HT cols={['Trip', 'Lane', 'Vehicle', 'Bags#', '']}>
            {planned.map((t) => <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{t.from} → {STATIONS[t.to]?.name ?? t.to}</Td><Td className="font-mono">{t.veh}</Td><Td num>{(t.mfs || []).length}</Td><Td>{!readOnly && !stnBlocked(user?.role, 'dep') && <Button small variant="primary" onClick={() => dispatch(t, 'departed')}>Depart</Button>}</Td></tr>)}
          </HT>
        </Card>
        <Card title="Bags waiting for a vehicle">
          <HT cols={['Bag / manifest', 'From', 'To', 'Shipments#']}>
            {waiting.map((m) => <tr key={m.id}><Td className="font-mono">{m.id}<br /><small className="text-muted">{m.seal}</small></Td><Td>{m.fc}</Td><Td>{dest(m.to)}</Td><Td num>{m.ids.length}</Td></tr>)}
          </HT>
        </Card>
      </Grid>
    </>
  )
}
