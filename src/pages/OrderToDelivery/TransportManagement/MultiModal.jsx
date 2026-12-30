import { allocate1 } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Grid, PageHead, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { DRONEC, MODES, bagOf, droneGo, droneOK, hubOf, modeGo, modeOpts, waitBags } from './services/transport.js'
import { HT, Sub, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveMultiModal } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function MultiModal(props) {
  return USE_API ? <LiveMultiModal {...props} /> : <SampleMultiModal {...props} />
}

const hubN = (k) => HUBS[k]?.name ?? k

function SampleMultiModal({ readOnly }) {
  const { orders, trips, bags } = useTM()
  const toast = useToast()
  const W = waitBags(bags).filter((m) => FCS[m.fc].city !== hubOf(m.to))
  const Dr = orders.filter(droneOK)
  const T = trips.filter((t) => t.mode && t.mode !== 'Road')
  const book = (m, o) => {
    const t = modeGo(m, o)
    toast(`${t.id}: booked by ${o[0].toLowerCase()} · ${o[1]} h`)
  }

  return (
    <>
      <PageHead title="Multi-modal transportation" sub="Road, rail, air and approved drone operations, chosen per shipment by transit time and cost." />
      <Grid>
        <Card title="Modes">
          <HT cols={['Mode', 'Use']}>{MODES.map(([m, u]) => <tr key={m}><Td><b>{m}</b></Td><Td>{u}</Td></tr>)}</HT>
        </Card>
        <Card title="Approved drone corridors">
          <HT cols={['Corridor', 'Range', 'Approval', 'Status']}>
            {DRONEC.map((c) => (
              <tr key={c.id}>
                <Td>{c.n}<br /><small className="font-mono text-muted">{c.id}</small></Td>
                <Td>{c.km} km</Td>
                <Td className="font-mono"><small>{c.ref}</small></Td>
                <Td><Badge tone={c.st === 'Approved' ? 'g' : 'y'}>{c.st}</Badge></Td>
              </tr>
            ))}
          </HT>
        </Card>
      </Grid>
      <Card title="Choose a mode for waiting intercity bags">
        <Sub>Road bags join normal trips. Rail and air are booked here.</Sub>
        <HT cols={['Bag', 'Lane', 'Weight#', 'Options', '']}>
          {W.map((m) => {
            const opts = modeOpts(m)
            const nr = opts.filter((x) => x[0] !== 'Road')
            return (
              <tr key={m.id}>
                <Td className="font-mono">{bagOf(m)}</Td>
                <Td>{hubN(FCS[m.fc].city)} → {dest(m.to)}</Td>
                <Td num>{m.wt} kg</Td>
                <Td>{opts.map(([md, h, c]) => <small key={md} className="block"><b>{md}</b> {h} h · {inr(c)}</small>)}</Td>
                <Td>
                  <div className="flex gap-1.5">
                    {nr.length ? nr.map((o) => !readOnly && <Button key={o[0]} small onClick={() => book(m, o)}>Book {o[0].toLowerCase()}</Button>) : <small className="text-muted">Road only</small>}
                  </div>
                </Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title={`Drone-eligible shipments · ${Dr.length}`}>
        <HT cols={['Shipment', 'Station', 'Weight#', '']}>
          {Dr.map((o) => (
            <tr key={o.id}>
              <Td><AwbLink o={o} /></Td>
              <Td>{STATIONS[o.stn].name}</Td>
              <Td num>{o.wt} kg</Td>
              <Td>{!readOnly && <Button small onClick={() => { droneGo(o, allocate1); toast(`${o.awb} dispatched by drone`) }}>Dispatch by drone</Button>}</Td>
            </tr>
          ))}
        </HT>
      </Card>
      {T.length > 0 && (
        <Card title="Rail and air bookings">
          <HT cols={['Trip', 'Mode', 'Lane', 'ETA', 'Status']}>
            {T.map((t) => <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{t.mode}</Td><Td>{hubN(t.from)} → {dest(t.to)}</Td><Td>{fT(t.eta)}</Td><Td>{t.st}</Td></tr>)}
          </HT>
        </Card>
      )}
    </>
  )
}
