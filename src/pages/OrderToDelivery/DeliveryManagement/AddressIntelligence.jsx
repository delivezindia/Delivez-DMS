// Scores and geocodes every open address and flags duplicates before a rider wastes a trip.
// The score feeds order validation: below ADDR_MIN an order cannot pass "Order received" until confirmed.
import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { confirmAddress, log } from './services/lifecycle.js'
import { ADDR_MIN, addrIQ, norm } from './services/address.js'
import { CheckList, ShipLink } from './components/parts.jsx'

export { addrIQ } // used by AI & automation and Network planning

const OPEN = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'HOLD', 'NDR', 'OFD']

export default function AddressIntelligence({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [test, setTest] = useState('')

  const open = orders.filter((o) => OPEN.includes(o.st))
  const scored = open.map((o) => [o, addrIQ(`${o.addr} ${o.pin}`, o.pin)])
  const passes = ([o, r]) => !!o.aconf || r.sc >= ADDR_MIN
  const attention = scored.filter((x) => !passes(x))

  const live = open.filter((o) => !o.dupOk)
  const byA = {}
  const byP = {}
  live.forEach((o) => {
    ;(byA[norm(o.addr) + o.pin] ??= []).push(o)
    if (o.phone) (byP[o.phone] ??= []).push(o)
  })
  const dupes = [
    ...Object.values(byA).filter((g) => g.length > 1 && new Set(g.map((o) => o.cust)).size > 1).map((g) => ['Same address, different names', g]),
    ...Object.values(byP).filter((g) => g.length > 1 && new Set(g.map((o) => norm(o.addr))).size > 1).map((g) => ['Same phone, different addresses', g]),
  ]

  const tPin = (test.match(/\b\d{6}\b/) || [''])[0]
  const t = test.trim() && addrIQ(test, tPin)

  const confirm = (o) => {
    confirmAddress(o)
    toast(`${o.awb || o.id}: address confirmed and geocoded`)
  }
  const notDup = (g) => {
    g.forEach((o) => {
      o.dupOk = true
      log(o, 'Delivez DMS', `Reviewed in Address intelligence: not a duplicate of ${g.filter((x) => x !== o).map((x) => x.awb || x.id).join(', ')}`)
    })
    bump()
    toast(`${plural(g.length, 'shipment')} marked as not a duplicate`)
  }

  return (
    <>
      <PageHead title="Address intelligence" sub={`Validates and scores every open address, geocodes it, and flags duplicates. Orders scoring under ${ADDR_MIN} cannot be validated until the customer confirms.`} />
      <Kpis
        items={[
          { v: open.length, l: 'Open addresses' },
          { v: scored.filter(passes).length, l: `Pass (score ${ADDR_MIN}+ or confirmed)` },
          { v: attention.length, l: 'Need attention', tone: attention.length ? 'r' : '' },
          { v: dupes.length, l: 'Duplicate groups', tone: dupes.length ? 'r' : '' },
        ]}
      />
      <Card title="Test an address">
        <label className="flex flex-col gap-1 text-[13.5px] text-muted">
          Address with PIN code
          <input className={inputCls} value={test} onChange={(e) => setTest(e.target.value)} placeholder="e.g. 42, 5th Cross, Koramangala 5th Block 560034" />
        </label>
        {t && (
          <>
            <CheckList items={t.c.map(([l, ok]) => [l, ok, ''])} />
            <p className="mt-1.5 text-sm">
              <b>Score {t.sc}/100</b> · {t.k ? `${t.conf} · ${t.lat}, ${t.lng} · ${STATIONS[t.k].name}` : tPin ? `${tPin} is not served by any station · not geocoded` : 'Add a 6-digit PIN code to geocode'}
              {' · '}
              <b className={t.sc >= ADDR_MIN ? 'text-ok' : 'text-accent'}>{t.sc >= ADDR_MIN ? 'passes validation' : 'would need customer confirmation'}</b>
            </p>
          </>
        )}
      </Card>
      <Card title="Needs attention">
        {attention.length ? (
          <>
            <Table cols={['Shipment', 'Address', 'Score', 'Geocode', 'Missing', '']}>
              {attention.map(([o, r]) => (
                <tr key={o.id}>
                  <Td><ShipLink o={o} sub={o.cust} /></Td>
                  <Td>{o.addr}, {o.pin}</Td>
                  <Td><Badge tone={r.sc >= 50 ? 'y' : 'r'}>{r.sc}</Badge></Td>
                  <Td className="whitespace-nowrap">{r.lat != null ? `${r.lat}, ${r.lng}` : '—'}<br /><small className="text-muted">{r.conf}</small></Td>
                  <Td><small>{r.c.filter((x) => !x[1]).map((x) => x[0]).join(', ')}</small></Td>
                  <Td>{!readOnly && <Button small onClick={() => confirm(o)}>Confirm with customer</Button>}</Td>
                </tr>
              ))}
            </Table>
            <p className="mt-2 text-[13.5px] text-muted">Confirmation sends a WhatsApp location request; the reply pins the location and adds the locality if it was missing.</p>
          </>
        ) : (
          <Empty>Every open address scores {ADDR_MIN} or more, or has been confirmed by the customer</Empty>
        )}
      </Card>
      <Card title="Possible duplicates">
        {dupes.length ? (
          <Table cols={['Pattern', 'Shipments', '']}>
            {dupes.map(([p, g]) => (
              <tr key={`${p}|${g.map((o) => o.id).join(',')}`}>
                <Td><b>{p}</b></Td>
                <Td>{g.map((o) => <div key={o.id}><ShipLink o={o} /> {o.cust} · {o.addr}</div>)}</Td>
                <Td>{!readOnly && <Button small onClick={() => notDup(g)}>Not a duplicate</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No possible duplicates</Empty>
        )}
      </Card>
    </>
  )
}
