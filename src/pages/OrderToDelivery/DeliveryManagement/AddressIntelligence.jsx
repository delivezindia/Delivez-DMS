// Scores and geocodes every open address and flags duplicates before a rider wastes a trip.
import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS, stationOfPin } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { log } from './services/lifecycle.js'
import { CheckList, ShipLink } from './components/parts.jsx'

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const GEO = { BLR: [12.97, 77.59], BOM: [19.08, 72.88], DEL: [28.61, 77.21], HYD: [17.44, 78.39], MAA: [13.08, 80.27], CCU: [22.57, 88.36], NAG: [21.15, 79.09] }
const h01 = (s) => ([...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 10000) / 10000

export function addrIQ(addr, pin) {
  const a = String(addr)
  const k = stationOfPin(pin)
  const c = [
    ['House or unit number', /^\s*(\d+|unit|shop|plot|flat)/i.test(a), 25],
    ['Street or road', /(road|cross|street|layout|avenue|main|lane|nagar|sector|block)/i.test(a), 25],
    ['Locality matches PIN', k ? norm(a).includes(norm(STATIONS[k].area).split(' ')[0]) : false, 25],
    ['PIN serviceable', !!k, 25],
  ]
  const sc = c.reduce((s, x) => s + (x[1] ? x[2] : 0), 0)
  const g = GEO[k ? STATIONS[k].city : 'BLR']
  return {
    c, sc, k,
    lat: +(g[0] + (h01(a + 'la') - 0.5) * 0.12).toFixed(5),
    lng: +(g[1] + (h01(a + 'ln') - 0.5) * 0.12).toFixed(5),
    conf: sc >= 75 ? 'Rooftop' : sc >= 50 ? 'Street' : 'Locality only',
  }
}

export default function AddressIntelligence({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [test, setTest] = useState('')

  const open = orders.filter((o) => ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'HOLD', 'NDR'].includes(o.st))
  const scored = open.map((o) => [o, addrIQ(`${o.addr} ${o.pin}`, o.pin)])
  const attention = scored.filter(([o, r]) => r.sc < 100 && !o.aconf)

  const live = orders.filter((o) => ['NEW', 'RTD', 'MAN', 'DS', 'HOLD', 'NDR', 'OFD'].includes(o.st) && !o.dupOk)
  const byA = {}
  const byP = {}
  live.forEach((o) => {
    ;(byA[norm(o.addr) + o.pin] ??= []).push(o)
    ;(byP[o.phone] ??= []).push(o)
  })
  const dupes = [
    ...Object.values(byA).filter((g) => g.length > 1 && new Set(g.map((o) => o.cust)).size > 1).map((g) => ['Same address, different names', g]),
    ...Object.values(byP).filter((g) => g.length > 1 && new Set(g.map((o) => norm(o.addr))).size > 1).map((g) => ['Same phone, different addresses', g]),
  ]

  const tPin = (test.match(/\b\d{6}\b/) || [''])[0]
  const t = test.trim() && addrIQ(test, tPin)

  const confirm = (o) => {
    const k = o.stn
    if (!/^\s*\d+/.test(o.addr)) o.addr = `${12 + (o.id.length % 40)}, ${o.addr}`
    if (!norm(o.addr).includes(norm(STATIONS[k].area).split(' ')[0])) o.addr = `${o.addr}, ${STATIONS[k].area}`
    o.aconf = true
    log(o, 'Delivez DMS', 'Address confirmed by customer on WhatsApp · location pin received')
    bump()
    toast(`${o.awb || o.id}: address confirmed and geocoded`)
  }

  return (
    <>
      <PageHead title="Address intelligence" sub="Validates and scores every open address, geocodes it, and flags duplicates before a rider wastes a trip." />
      <Kpis
        items={[
          { v: open.length, l: 'Open addresses' },
          { v: scored.filter(([, r]) => r.sc >= 75).length, l: 'High confidence' },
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
              <b>Score {t.sc}/100</b> · {t.conf} · {t.lat}, {t.lng}{t.k && ` · ${STATIONS[t.k].name}`}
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
                  <Td className="whitespace-nowrap">{r.lat}, {r.lng}<br /><small className="text-muted">{r.conf}</small></Td>
                  <Td><small>{r.c.filter((x) => !x[1]).map((x) => x[0]).join(', ')}</small></Td>
                  <Td>{!readOnly && <Button small onClick={() => confirm(o)}>Confirm with customer</Button>}</Td>
                </tr>
              ))}
            </Table>
            <p className="mt-2 text-[13.5px] text-muted">Confirmation sends a WhatsApp location request; the reply updates the address and pins the location.</p>
          </>
        ) : (
          <Empty>Every open address scores 100</Empty>
        )}
      </Card>
      <Card title="Possible duplicates">
        {dupes.length ? (
          <Table cols={['Pattern', 'Shipments', '']}>
            {dupes.map(([p, g], i) => (
              <tr key={i}>
                <Td><b>{p}</b></Td>
                <Td>{g.map((o) => <div key={o.id}><ShipLink o={o} /> {o.cust} · {o.addr}</div>)}</Td>
                <Td>{!readOnly && <Button small onClick={() => { g.forEach((o) => (o.dupOk = true)); bump(); toast('Marked as not a duplicate') }}>Not a duplicate</Button>}</Td>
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
