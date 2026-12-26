import { useState } from 'react'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { bagOf, fo, isHL, mfDest } from '@/data/hub.js'
import { Button, Card, Empty, Field, LinkBtn, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { HT } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { BT, bagClose, bagDiscard, bagElig, bagReady, bagRemove, bagScan, bagVol, bdest, btOf, createBag, nextHub, openBags, sealBag } from './services/bags.js'
import { UBar, useBags } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBuildBoard } from './components/LiveBags.jsx'

function SampleBuildBoard({ readOnly }) {
  const net = useBags()
  const toast = useToast()
  const [bt, setBt] = useState({})
  const dests = {}
  net.O.filter((o) => o.st === 'RTD' && !o.bagO && !o.blk && !isHL(o)).forEach((o) => {
    const k = `${o.fc}>${mfDest(o)}`
    dests[k] = (dests[k] || 0) + 1
  })
  const OB = openBags(net)
  const add = (m, v) => {
    const r = bagScan(m, v)
    toast(r[1], !r[0])
  }

  return (
    <>
      <PageHead title={`${OB.length} bags being built`} sub="Create a bag for a destination, scan shipments in (destination and capacity are checked on every scan), then close, seal and manifest." />
      <Card title="Create a courier bag">
        {Object.keys(dests).length ? (
          <HT cols={['From', 'Destination', 'Waiting#', 'Bag type', '']}>
            {Object.entries(dests).map(([k, n]) => {
              const [fc, to] = k.split('>')
              const nh = nextHub({ fc, to }).nh
              return (
                <tr key={k}>
                  <Td>{FCS[fc].name}</Td><Td>{bdest(to)}<br /><small>Next hub: {HUBS[nh] ? HUBS[nh].name : bdest(to)}</small></Td><Td num>{n}</Td>
                  <Td><select aria-label="Bag type" className="min-h-9 rounded-md border border-line px-2" value={bt[k] ?? 'Small'} onChange={(e) => setBt({ ...bt, [k]: e.target.value })}>{Object.keys(BT).map((b) => <option key={b}>{b}</option>)}</select></Td>
                  <Td>{!readOnly && <Button small variant="primary" onClick={() => { const m = createBag(fc, to, bt[k] ?? 'Small'); toast(`${bagOf(m)} created · reusable bag ${m.asset}`) }}>Create bag</Button>}</Td>
                </tr>
              )
            })}
          </HT>
        ) : <Empty>No shipments are waiting to be bagged</Empty>}
      </Card>
      {OB.map((m) => {
        const c = BT[btOf(m)]
        const os = m.ids.map(fo).filter(Boolean)
        const v = bagVol(m)
        const E = bagElig(m, net.O)
        return (
          <Card key={m.id} title={`${bagOf(m)} · ${btOf(m)} · ${m.st} · to ${bdest(m.to)}`}>
            <div className="mb-3 grid gap-3 sm:grid-cols-3">
              <div>Weight <UBar u={Math.round((m.wt / c.wt) * 100)} /><small>{m.wt} of {c.wt} kg</small></div>
              <div>Volume <UBar u={Math.round((v / c.vol) * 100)} /><small>{v.toFixed(3)} of {c.vol} m³</small></div>
              <div>Count <UBar u={Math.round((os.length / c.n) * 100)} /><small>{os.length} of {c.n}</small></div>
            </div>
            {m.st === 'Open' && (
              <>
                {!readOnly && <Field label={`Scan shipment AWB into ${bagOf(m)}`}><input className={inputCls} autoComplete="off" placeholder="Scan, then Enter" onKeyDown={(e) => { if (e.key === 'Enter') { add(m, e.currentTarget.value); e.currentTarget.value = '' } }} /></Field>}
                <p className="mb-2 text-[13.5px] text-muted">Can go in: {E.length ? E.map((o) => <LinkBtn key={o.id} className="mr-2 font-mono" disabled={readOnly} onClick={() => add(m, o.awb)}>{o.awb}</LinkBtn>) : 'none'}</p>
              </>
            )}
            <HT cols={['Shipment', 'Destination', 'Weight#', '']}>
              {os.map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{STATIONS[o.stn].name}</Td><Td num>{o.wt} kg</Td><Td>{m.st === 'Open' && !readOnly && <LinkBtn onClick={() => bagRemove(m, o.id)}>Remove</LinkBtn>}</Td></tr>)}
            </HT>
            {!readOnly && (
              <div className="mt-3 flex flex-wrap gap-2">
                {m.st === 'Open' ? (
                  <>
                    <Button variant="primary" disabled={!os.length} onClick={() => { bagClose(m); toast(`${bagOf(m)} closed · ready to seal`) }}>Close bag</Button>
                    <Button onClick={() => bagDiscard(m)}>Discard empty bag</Button>
                  </>
                ) : (
                  <>
                    <Button onClick={() => bagReady(m)}>Reopen</Button>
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

// api mode: the same screen on the WMS bags (through the DMS server)
export default function BuildBoard(props) {
  return USE_API ? <LiveBuildBoard {...props} /> : <SampleBuildBoard {...props} />
}
