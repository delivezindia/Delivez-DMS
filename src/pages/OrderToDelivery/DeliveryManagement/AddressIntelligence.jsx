// Scores and geocodes every open address and flags duplicates before a rider wastes a trip.
import { USE_API } from '@/config/env.js'
import { LiveAddressIntelligence } from './components/LiveSchedule.jsx'
import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { log } from './services/lifecycle.js'
import { addrIQ, localityOf, norm } from './services/address.js'
import { CheckList, ShipLink } from './components/parts.jsx'

export { addrIQ } // used by AI & automation and Network planning

const OPEN = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'HOLD', 'NDR']
const DUP = ['NEW', 'RTD', 'MAN', 'DS', 'HOLD', 'NDR', 'OFD']
const none = (n) => <tr><td colSpan={n}><Empty>Nothing to show in this scope</Empty></td></tr>

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function AddressIntelligence(props) {
  return USE_API ? <LiveAddressIntelligence {...props} /> : <SampleAddressIntelligence {...props} />
}

function SampleAddressIntelligence({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [test, setTest] = useState('')

  const Q = orders.filter((o) => OPEN.includes(o.st)).map((o) => [o, addrIQ(o.addr, o.pin)])
  const low = Q.filter(([o, q]) => q.sc < 100 && !o.aconf)

  const byA = {}
  const byP = {}
  orders.filter((o) => DUP.includes(o.st) && !o.dupOk).forEach((o) => {
    ;(byA[norm(o.addr) + o.pin] ??= []).push(o)
    if (o.phone) (byP[o.phone] ??= []).push(o)
  })
  const D = [
    ...Object.values(byA).filter((g) => g.length > 1 && new Set(g.map((o) => o.cust)).size > 1).map((g) => ['Same address, different names', g]),
    ...Object.values(byP).filter((g) => g.length > 1 && new Set(g.map((o) => norm(o.addr))).size > 1).map((g) => ['Same phone, different addresses', g]),
  ]

  const tp = (test.match(/\b\d{6}\b/) || [''])[0]
  const tq = test ? addrIQ(test.replace(/\b\d{6}\b/, ''), tp) : null

  // The customer's WhatsApp reply fills what was missing and pins the location.
  const confirm = (o) => {
    const q = addrIQ(o.addr, o.pin)
    if (!/^\s*\d/.test(o.addr)) o.addr = `${10 + Math.floor(Math.random() * 300)}, ${o.addr}`
    if (!q.c[2][1] && STATIONS[o.stn] && !norm(o.addr).includes(localityOf(o.stn))) o.addr = `${o.addr}, ${STATIONS[o.stn].area}`
    o.aconf = Date.now()
    log(o, 'Delivez DMS', 'Address confirmed by customer on WhatsApp · location pin received')
    bump()
    toast(`${o.awb || o.id}: address confirmed and geocoded`)
  }
  const notDup = (g) => {
    g.forEach((o) => (o.dupOk = 1))
    bump()
  }

  return (
    <>
      <PageHead title="Address intelligence" sub="Validates and scores every open address, geocodes it, and flags duplicates before a rider wastes a trip." />
      <Kpis
        items={[
          { v: Q.length, l: 'Open addresses' },
          { v: Q.filter(([, q]) => q.sc >= 75).length, l: 'High confidence', tone: 'g' },
          { v: low.length, l: 'Need attention', tone: low.length ? 'r' : '' },
          { v: D.length, l: 'Duplicate groups', tone: D.length ? 'r' : '' },
        ]}
      />
      <Card title="Test an address">
        <label className="flex flex-col gap-1 text-[13.5px] text-muted">
          Address with PIN code
          <input className={inputCls} value={test} onChange={(e) => setTest(e.target.value)} placeholder="e.g. 42, 5th Cross, Koramangala 5th Block 560034" />
        </label>
        {tq && (
          <>
            <CheckList items={tq.c.map(([l, ok]) => [l, ok, ''])} />
            <p className="mt-1.5 text-sm"><b>Score {tq.sc}/100</b> · {tq.conf}{tq.lat != null ? ` · ${tq.lat}, ${tq.lng}` : ''}{tq.k ? ` · ${STATIONS[tq.k].name}` : ''}</p>
          </>
        )}
      </Card>
      <Card title="Needs attention">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Confirmation sends a WhatsApp location request; the reply updates the address and pins the location.</p>
        <Table cols={['Shipment', 'Address', 'Score', 'Geocode', 'Missing', '']}>
          {low.length
            ? low.map(([o, q]) => (
                <tr key={o.id}>
                  <Td><ShipLink o={o} sub={o.cust} /></Td>
                  <Td><small>{o.addr}, {o.pin}</small></Td>
                  <Td><Badge tone={q.sc >= 50 ? 'y' : 'r'}>{q.sc}</Badge></Td>
                  <Td className="whitespace-nowrap"><small className="font-mono">{q.lat != null ? `${q.lat}, ${q.lng}` : '—'}</small><br /><small>{q.conf}</small></Td>
                  <Td><small>{q.c.filter((x) => !x[1]).map((x) => x[0]).join(', ')}</small></Td>
                  <Td>{!readOnly && <Button small onClick={() => confirm(o)}>Confirm with customer</Button>}</Td>
                </tr>
              ))
            : none(6)}
        </Table>
      </Card>
      <Card title="Possible duplicates">
        <Table cols={['Pattern', 'Shipments', '']}>
          {D.length
            ? D.map(([w, g]) => (
                <tr key={`${w}|${g.map((o) => o.id).join(',')}`}>
                  <Td>{w}</Td>
                  <Td>{g.map((o) => <div key={o.id}><ShipLink o={o} /> <small>{o.cust} · {o.addr}</small></div>)}</Td>
                  <Td>{!readOnly && <Button small onClick={() => notDup(g)}>Not a duplicate</Button>}</Td>
                </tr>
              ))
            : none(3)}
        </Table>
      </Card>
    </>
  )
}
