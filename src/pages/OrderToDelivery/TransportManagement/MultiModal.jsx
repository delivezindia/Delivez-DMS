import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { DRONEC, MODES, bagOf, droneGo, droneOK, hubLabel, hubOf, modeGo, modeOpts, waitBags } from './services/transport.js'
import { TripSt, useTM } from './components/parts.jsx'

export default function MultiModal({ readOnly }) {
  const { orders, trips, cityOK } = useTM()
  const toast = useToast()
  const W = waitBags(cityOK).filter((m) => FCS[m.fc].city !== hubOf(m.to))
  const dr = orders.filter(droneOK)
  const bk = trips.filter((t) => t.mode)

  return (
    <>
      <PageHead title="Multi-modal transportation" sub="Road, rail, air and approved drone operations, chosen per shipment by transit time and cost." />
      <Grid>
        <Card title="Modes">
          <Table cols={['Mode', 'Use']}>{MODES.map(([m, u]) => <tr key={m}><Td><b>{m}</b></Td><Td>{u}</Td></tr>)}</Table>
        </Card>
        <Card title="Approved drone corridors">
          <Table cols={['Corridor', 'Range', 'Approval', 'Status']}>
            {DRONEC.map((c) => (
              <tr key={c.id}>
                <Td>{c.n}<br /><small className="font-mono text-muted">{c.id}</small></Td><Td>{c.km} km</Td><Td className="font-mono text-[13px]">{c.ref}</Td>
                <Td><Badge tone={c.st === 'Approved' ? 'g' : 'y'}>{c.st}</Badge></Td>
              </tr>
            ))}
          </Table>
        </Card>
      </Grid>
      <Card title="Choose a mode for waiting intercity bags">
        {W.length ? (
          <Table cols={['Bag', 'Lane', 'Weight#', 'Options', '']}>
            {W.map((m) => {
              const O = modeOpts(m)
              return (
                <tr key={m.id}>
                  <Td className="font-mono">{bagOf(m)}</Td>
                  <Td>{FCS[m.fc].name} → {hubLabel(hubOf(m.to))}</Td>
                  <Td num>{m.wt} kg</Td>
                  <Td className="text-[14px]">{O.map(([md, h, c]) => <div key={md}>{md} {h} h · {inr(c)}</div>)}</Td>
                  <Td className="whitespace-nowrap">
                    {O.length > 1 ? !readOnly && O.slice(1).map((o) => (
                      <Button key={o[0]} small className="mr-1" onClick={() => { const t = modeGo(m, o); toast(`${t.id}: booked by ${o[0]} · ${o[1]} h`) }}>Book {o[0].toLowerCase()}</Button>
                    )) : <span className="text-muted">Road only</span>}
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No intercity bags waiting for a vehicle</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Road bags join normal trips. Rail and air are booked here.</p>
      </Card>
      <Card title={`Drone-eligible shipments · ${dr.length}`}>
        {dr.length ? (
          <Table cols={['Shipment', 'Station', 'Weight#', '']}>
            {dr.map((o) => (
              <tr key={o.id}>
                <Td><AwbLink o={o} /></Td><Td>{STATIONS[o.stn].name}</Td><Td num>{o.wt} kg</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => { droneGo(o); toast(`${o.awb} dispatched by drone`) }}>Dispatch by drone</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No shipments under 5 kg waiting at a station with an approved corridor</Empty>}
      </Card>
      {bk.length > 0 && (
        <Card title="Rail and air bookings">
          <Table cols={['Trip', 'Mode', 'Lane', 'ETA', 'Status']}>
            {bk.map((t) => (
              <tr key={t.id}><Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.veh}</small></Td><Td>{t.mode}</Td><Td>{hubLabel(t.from)} → {hubLabel(hubOf(t.to))}</Td><Td className="whitespace-nowrap">{fT(t.eta)}</Td><Td><TripSt t={t} /></Td></tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  )
}
