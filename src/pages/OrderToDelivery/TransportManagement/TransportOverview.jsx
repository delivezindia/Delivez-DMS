import { Link } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, ST } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { DETAIL } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { Card, Grid, PageHead, Td } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { TM_UI, chStep, chainLive, isHL, tCost } from './services/transport.js'
import { PICKUPS } from '@/data/pickups.js'
import { Chain, Frm, HT, Sel, Sub, lk, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveTransportOverview } from './components/LiveTransport.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function TransportOverview(props) {
  return USE_API ? <LiveTransportOverview /> : <SampleTransportOverview {...props} />
}

const stnName = (k) => `${STATIONS[k].name}, ${STATIONS[k].cn}`

function SampleTransportOverview() {
  const net = useTM()
  const { orders, trips, drs } = net
  // Trace a shipment (artifact tm-legs wrapper)
  const os = orders.filter((o) => chStep(o) >= 0 && o.st !== 'DEL')
  const sel = os.find((o) => o.id === TM_UI.chO) || os.find((o) => o.st === 'LH') || os[0]
  const hlN = orders.filter((o) => o.hl).length
  let cells = []
  if (sel) {
    const c = chStep(sel)
    const hl = sel.hl || isHL(sel)
    cells = Array.from({ length: 6 }, (_, i) =>
      hl && (i === 2 || i === 3) ? { cls: 'skip', sub: 'Bypassed: direct local delivery' } : i < c ? { cls: 'done', sub: 'Done' } : i === c ? { cls: 'cur', sub: ST[sel.st][0] } : { cls: 'todo', sub: 'Not yet' },
    )
  }
  // Legs (artifact tm-legs base)
  const fm = PICKUPS // artifact tm-legs uses pks(), every station
  const mm = trips.filter((t) => t.kind === 'Feeder')
  const lh = trips.filter((t) => t.kind === 'Line-haul')
  const ot = (L) => {
    const a = L.filter((t) => t.arr)
    return a.length ? `${Math.round((a.filter((t) => t.arr <= t.eta + 15 * 60e3).length / a.length) * 100)}%` : '—'
  }
  const rows = [
    ['First mile', 'Merchant pickups to FC', fm.filter((p) => ['Requested', 'Assigned'].includes(p.st)).length, fm.filter((p) => p.st === 'Picked').length, '—', fm.length * 180],
    ['Middle mile', 'FC to station feeders and shuttles', mm.filter((t) => t.st !== 'Arrived').length, mm.filter((t) => t.st === 'Arrived').length, ot(mm), mm.reduce((a, t) => a + tCost(t), 0)],
    ['Line-haul', 'Gateway to gateway', lh.filter((t) => t.st !== 'Arrived').length, lh.filter((t) => t.st === 'Arrived').length, ot(lh), lh.reduce((a, t) => a + tCost(t), 0)],
    ['Last mile', 'Station to customer', drs.filter((d) => d.st === 'Open').length, drs.filter((d) => d.st === 'Closed').length, '—', drs.reduce((a, d) => a + d.ids.length * 28, 0)],
  ]

  return (
    <>
      <PageHead title="Transport management" sub="The full shipment movement chain, from pickup to final delivery, not just the last mile." />
      <Card title="Shipment movement chain">
        <Chain cells={chainLive(net)} note={`Live counts across your scope. Example multi-leg shipment shown in order; direct local deliveries (${hlN} so far) bypass the intermediate hubs.`} />
      </Card>
      {sel && (
        <Card title="Trace a shipment">
          <Frm>
            <Sel label="Shipment" value={sel.id} onChange={(v) => { TM_UI.chO = v; bump() }}>
              {os.slice(-60).reverse().map((o) => <option key={o.id} value={o.id}>{o.awb || o.id} · {ST[o.st][0]} · {STATIONS[o.stn].cn}</option>)}
            </Sel>
          </Frm>
          <Chain
            cells={cells}
            note={<>{FCS[sel.fc].name} → {stnName(sel.stn)}{sel.hl || isHL(sel) ? ' · same-city express, hubs bypassed' : ''} · <Link to={DETAIL(sel)} className={lk}>Full details</Link></>}
          />
        </Card>
      )}
      <Card title="Legs">
        <Sub>Pickup cost ₹180 per request and last-mile ₹28 per drop are planning rates.</Sub>
        <HT cols={['Leg', 'Covers', 'Active#', 'Completed#', 'On time', 'Cost#']}>
          {rows.map((r) => (
            <tr key={r[0]}><Td><b>{r[0]}</b></Td><Td>{r[1]}</Td><Td num>{r[2]}</Td><Td num>{r[3]}</Td><Td>{r[4]}</Td><Td num>{inr(r[5])}</Td></tr>
          ))}
        </HT>
      </Card>
      <Grid>
        <Card title="First mile · active">
          <HT cols={['Pickup', 'Merchant', 'Status']}>
            {fm.filter((p) => ['Requested', 'Assigned'].includes(p.st)).slice(0, 8).map((p) => (
              <tr key={p.id}><Td className="font-mono">{p.id}</Td><Td>{p.mer}</Td><Td>{p.st}</Td></tr>
            ))}
          </HT>
        </Card>
        <Card title="Middle mile · active">
          <HT cols={['Trip', 'Lane', 'Status']}>
            {mm.filter((t) => t.st !== 'Arrived').slice(0, 8).map((t) => (
              <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{t.fc} → {dest(t.to)}</Td><Td>{t.st}</Td></tr>
            ))}
          </HT>
        </Card>
        <Card title="Line-haul · active">
          <HT cols={['Trip', 'Lane', 'ETA']}>
            {lh.filter((t) => t.st !== 'Arrived').slice(0, 8).map((t) => (
              <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{HUBS[t.from].name} → {dest(t.to)}</Td><Td>{fT(t.eta)}</Td></tr>
            ))}
          </HT>
        </Card>
        <Card title="Last mile · active">
          <HT cols={['Run sheet', 'Rider', 'Drops#']}>
            {drs.filter((d) => d.st === 'Open').slice(0, 8).map((d) => (
              <tr key={d.id}><Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td num>{d.ids.length}</Td></tr>
            ))}
          </HT>
        </Card>
      </Grid>
    </>
  )
}
