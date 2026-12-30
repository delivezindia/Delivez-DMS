import { useReducer } from 'react'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { bagOf, dest } from '@/data/hub.js'
import { Button, Card, Chip, Kpis, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { TM_UI, createTrip, dist, hubOf, tType, vSug } from './services/transport.js'
import { Frm, HT, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveTripManagement } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function TripManagement(props) {
  return USE_API ? <LiveTripManagement {...props} /> : <SampleTripManagement {...props} />
}

const TYPES = ['Single', 'Round', 'Multi-stop', 'Intercity']
const CAP = {
  Single: 'One origin to one destination, one way.',
  Round: 'Out to a destination and back to origin, carrying returns on the way back.',
  'Multi-stop': 'One origin, several destinations in order.',
  Intercity: 'Gateway to gateway in another city.',
}

function SampleTripManagement({ readOnly }) {
  const { trips, drs, bags } = useTM()
  const toast = useToast()
  const [, rerender] = useReducer((x) => x + 1, 0)
  const s = TM_UI.tp
  const TPS = new Set(s.ids)
  const W = bags.filter((m) => !m.trip && m.st === 'Closed')
  const sel = W.filter((m) => TPS.has(m.id))
  const wt = sel.reduce((a, m) => a + m.wt, 0)
  const dests = [...new Set(sel.map((m) => m.to))]
  const fcs = new Set(sel.map((m) => m.fc))
  const tog = (id) => (e) => {
    s.ids = e.target.checked ? [...s.ids, id] : s.ids.filter((x) => x !== id)
    rerender()
  }
  const go = () => {
    const L = W.filter((m) => TPS.has(m.id))
    if (!L.length) return
    if (new Set(L.map((m) => m.fc)).size > 1) return toast('Pick bags from one warehouse', true)
    const D = [...new Set(L.map((m) => m.to))]
    const tp = s.type
    const h = FCS[L[0].fc].city
    if (tp === 'Single' && D.length > 1) return toast('A single trip has one destination', true)
    if (tp === 'Multi-stop' && D.length < 2) return toast('Pick bags for at least two destinations', true)
    if (tp === 'Intercity' && D.every((d) => hubOf(d) === h)) return toast('Intercity needs a destination in another city', true)
    const t = createTrip(L, { vt: vSug(L.reduce((a, m) => a + m.wt, 0), L.every((m) => m.direct)) })
    t.type = tp
    t.stops = D.sort((a, b) => dist(h, a) - dist(h, b))
    const lt = t.stops.at(-1)
    if (!!STATIONS[lt] === !!STATIONS[t.to]) t.to = lt
    s.ids = []
    toast(`${t.id}: ${tp.toLowerCase()} trip · ${t.stops.map(dest).join(' → ')}`)
  }

  return (
    <>
      <PageHead title="Trip management" sub="Single, round, multi-stop and intercity trips. Build a trip from sealed bags waiting for a vehicle." />
      <Kpis items={[...TYPES.map((x) => ({ v: trips.filter((t) => tType(t) === x).length, l: `${x} trips` })), { v: drs.filter((d) => d.st === 'Open').length, l: 'Multi-stop rider runs' }]} />
      <Card title="Plan a trip">
        <Frm>
          <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>Trip type</span>
            <select className={inputCls} value={s.type} onChange={(e) => { s.type = e.target.value; rerender() }}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select>
          </label>
        </Frm>
        <p className="mb-2 text-[13.5px] text-muted">{CAP[s.type]}</p>
        <HT cols={['', 'Bag', 'From', 'To', 'Weight#']}>
          {W.map((m) => (
            <tr key={m.id}>
              <Td><input type="checkbox" className="size-5" checked={TPS.has(m.id)} onChange={tog(m.id)} disabled={readOnly || (sel.length > 0 && !fcs.has(m.fc))} aria-label={`Select ${bagOf(m)}`} /></Td>
              <Td className="font-mono">{bagOf(m)}</Td><Td>{m.fc}</Td><Td>{dest(m.to)}</Td><Td num>{m.wt} kg</Td>
            </tr>
          ))}
        </HT>
        {sel.length > 0 && <p className="my-2.5">{plural(sel.length, 'bag')} · {wt.toFixed(0)} kg · {plural(dests.length, 'destination')} · suggested {vSug(wt, sel.every((m) => m.direct))}</p>}
        {!readOnly && <Button variant="yellow" disabled={!sel.length} onClick={go}>Create {s.type.toLowerCase()} trip</Button>}
        {fcs.size > 1 && <p className="mt-2 text-[14px] font-semibold text-accent">Bags must leave from the same warehouse.</p>}
      </Card>
      <Card title="Trips">
        <HT cols={['Trip', 'Type', 'Route', 'Vehicle', 'Status']}>
          {trips.slice(-30).reverse().map((t) => (
            <tr key={t.id}>
              <Td className="font-mono">{t.id}</Td>
              <Td><Chip>{tType(t)}</Chip></Td>
              <Td>{HUBS[t.from]?.name ?? t.from} → {(t.stops || [t.to]).map(dest).join(' → ')}{tType(t) === 'Round' ? ' → back' : ''}</Td>
              <Td>{t.veh}<br /><small className="text-muted">{t.vt}</small></Td>
              <Td>{t.st}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}
