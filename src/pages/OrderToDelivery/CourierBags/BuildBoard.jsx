import { useState } from 'react'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { MFS, bagOf, dest, fo, isHL, mfDest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { BT, bagElig, bagRemove, bagScan, bagVol, btOf, createBag, nextHub, openBags, sealBag } from './services/bags.js'
import { Bar, useBags } from './components/parts.jsx'

export default function BuildBoard({ readOnly }) {
  const { orders } = useBags()
  const toast = useToast()
  const [bt, setBt] = useState({})
  const [code, setCode] = useState({})
  const g = {}
  orders.filter((o) => o.st === 'RTD' && !o.bagO && !o.blk && !isHL(o)).forEach((o) => (g[`${o.fc}>${mfDest(o)}`] ??= []).push(o))
  const bags = openBags()
  const scan = (m) => {
    const r = bagScan(m, code[m.id] ?? '')
    setCode({ ...code, [m.id]: '' })
    toast(r[1], !r[0])
  }

  return (
    <>
      <PageHead title={`${bags.length} bags being built`} sub="Create a bag for a destination, scan shipments in (destination and capacity are checked on every scan), then close, seal and manifest." />
      <Card title="Create a courier bag">
        {Object.keys(g).length ? (
          <Table cols={['From', 'Destination', 'Waiting#', 'Bag type', '']}>
            {Object.entries(g).map(([k, L]) => {
              const [fc, to] = k.split('>')
              const nh = nextHub({ fc, to }).nh
              return (
                <tr key={k}>
                  <Td>{FCS[fc].name}</Td><Td>{dest(to)}<br /><small className="text-muted">Next hub: {HUBS[nh]?.name ?? dest(nh)}</small></Td><Td num>{L.length}</Td>
                  <Td><select className={`${inputCls} !min-h-9 w-auto`} value={bt[k] ?? 'Small'} onChange={(e) => setBt({ ...bt, [k]: e.target.value })}>{Object.keys(BT).map((b) => <option key={b}>{b}</option>)}</select></Td>
                  <Td>{!readOnly && <Button small variant="primary" onClick={() => { const m = createBag(fc, to, bt[k] ?? 'Small'); toast(`${bagOf(m)} created · reusable bag ${m.asset}`) }}>Create bag</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No shipments are waiting to be bagged</Empty>}
      </Card>
      {bags.map((m) => {
        const c = BT[btOf(m)]
        const elig = bagElig(m, orders)
        return (
          <Card key={m.id} title={`${bagOf(m)} · ${btOf(m)} · ${m.st} · to ${dest(m.to)}`}>
            <Bar label="Weight" v={m.wt} max={c.wt} unit=" kg" />
            <Bar label="Volume" v={bagVol(m)} max={c.vol} unit=" m³" />
            <Bar label="Count" v={m.ids.length} max={c.n} />
            {m.st === 'Open' && !readOnly && (
              <>
                <input className={`${inputCls} my-2 font-mono`} aria-label={`Scan shipment AWB into ${bagOf(m)}`} placeholder="Scan, then Enter" value={code[m.id] ?? ''} onChange={(e) => setCode({ ...code, [m.id]: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && scan(m)} />
                {elig.length > 0 && <p className="mb-2 text-[13.5px] text-muted">Can go in: {elig.slice(0, 12).map((o) => <LinkBtn key={o.id} className="mr-2 font-mono" onClick={() => { const r = bagScan(m, o.awb); toast(r[1], !r[0]) }}>{o.awb}</LinkBtn>)}</p>}
              </>
            )}
            {m.ids.length > 0 && (
              <Table cols={['Shipment', 'Destination', 'Weight#', '']}>
                {m.ids.map(fo).map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{dest(o.stn)}</Td><Td num>{o.wt} kg</Td><Td>{m.st === 'Open' && !readOnly && <LinkBtn onClick={() => bagRemove(m, o.id)}>Remove</LinkBtn>}</Td></tr>)}
              </Table>
            )}
            {!readOnly && (
              <div className="mt-3 flex gap-2">
                {m.st === 'Open' ? (
                  <>
                    <Button variant="primary" disabled={!m.ids.length} onClick={() => { m.st = 'Ready to seal'; bump(); toast(`${bagOf(m)} closed · ready to seal`) }}>Close bag</Button>
                    {!m.ids.length && <Button onClick={() => { MFS.splice(MFS.indexOf(m), 1); bump() }}>Discard empty bag</Button>}
                  </>
                ) : (
                  <>
                    <Button onClick={() => { m.st = 'Open'; bump() }}>Reopen</Button>
                    <Button variant="yellow" onClick={() => { sealBag(m); toast(`${bagOf(m)} sealed · seal ${m.seal}`) }}>Seal and manifest</Button>
                  </>
                )}
              </div>
            )}
          </Card>
        )
      })}
    </>
  )
}
