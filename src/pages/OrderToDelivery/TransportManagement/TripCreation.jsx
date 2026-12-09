import { useNavigate } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Grid, LinkBtn, PageHead, Table, Td, useToast } from '@/components/ui'
import { fmtN, plural } from '@/utils/format.js'
import { DRIVERS, TM_UI, bagOf, bagWt, dBusy, genEwb, gm, tmnChecks, tmnGo, tmnStops, truckPool, vBusy, vSug, waitBags } from './services/transport.js'
import { Checks, KV, Sel, useTM } from './components/parts.jsx'

const hhmm = (t) => new Date(t).toTimeString().slice(0, 5)

export default function TripCreation({ readOnly }) {
  const { cityOK } = useTM()
  const toast = useToast()
  const navigate = useNavigate()
  const s = TM_UI.tmn
  const W = waitBags(cityOK)
  const fcs = [...new Set(W.map((m) => m.fc))]
  if (!fcs.includes(s.fc)) Object.assign(s, { fc: fcs[0] ?? '', ids: [], xs: [] })
  if (!s.dep) s.dep = hhmm(Date.now() + 36e5)
  const set = (p) => { Object.assign(s, p); bump() }
  if (!fcs.length) return (<><PageHead title="Trip creation" /><Empty>No sealed bags are waiting for a vehicle in this scope</Empty></>)

  const B = W.filter((m) => m.fc === s.fc)
  s.ids = s.ids.filter((id) => B.some((m) => m.id === id))
  const bags = s.ids.map(gm)
  const city = FCS[s.fc].city
  const stops = tmnStops(s.fc, bags, s.xs)
  const checks = tmnChecks(s)
  const ok = checks.every((c) => c[1])
  const ewb = checks[5][3]
  if (ewb?.length && !readOnly) checks[5][3] = <LinkBtn className="ml-1 text-[13px]" onClick={() => { genEwb(ewb); toast(`${plural(ewb.length, 'e-way bill')} generated`) }}>Generate</LinkBtn>
  else checks[5][3] = null
  const all = [...Object.keys(HUBS), ...Object.keys(STATIONS)].filter((k) => !stops.includes(k) && k !== city)
  const pool = truckPool(s.fc)

  const go = () => {
    if (!ok) return toast('Checks not passed', true)
    const t = tmnGo(s)
    toast(`${t.id} created: ${t.veh} with ${t.drv}, ${plural(bags.length, 'bag')}, ${plural(stops.length, 'stop')}`)
    Object.assign(s, { ids: [], veh: '', drv: '', xs: [], dep: '' })
    navigate('/transport-management/trip-monitoring')
  }

  return (
    <>
      <PageHead title="Trip creation" sub="Build a trip from sealed bags: vehicle, driver, origin, destination and planned stops. Capacity, availability and statutory checks must pass before the trip is created." />
      <Grid>
        <Card title="Bags at origin">
          <Sel label="Origin" value={s.fc} onChange={(v) => set({ fc: v, ids: [], xs: [] })} className="mb-3">
            {fcs.map((k) => <option key={k} value={k}>{FCS[k].name}</option>)}
          </Sel>
          <Table cols={['', 'Bag', 'Destination', 'Weight#']}>
            {B.map((m) => (
              <tr key={m.id}>
                <Td><input type="checkbox" className="size-4" disabled={readOnly} checked={s.ids.includes(m.id)} onChange={(e) => set({ ids: e.target.checked ? [...s.ids, m.id] : s.ids.filter((x) => x !== m.id) })} /></Td>
                <Td className="font-mono">{bagOf(m)}</Td><Td>{dest(m.to)}</Td><Td num>{m.wt} kg</Td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="Trip details">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Sel label="Vehicle" value={s.veh} onChange={(v) => set({ veh: v })}>
              <option value="">Choose a vehicle</option>
              {pool.map((v) => {
                const b = vBusy(v.id)
                return <option key={v.id} value={v.id} disabled={!!b || v.st !== 'Active'}>{v.id} · {v.t} · {fmtN(v.cap)} kg{b ? ' · on a trip' : v.st !== 'Active' ? ` · ${v.st}` : v.base !== city ? ' · other city' : ''}</option>
              })}
            </Sel>
            <Sel label="Driver" value={s.drv} onChange={(v) => set({ drv: v })}>
              <option value="">Choose a driver</option>
              {DRIVERS().map((d) => {
                const b = dBusy(d.n)
                return <option key={d.n} value={d.n} disabled={!!b}>{d.n} · {d.lic}{b ? ` · on ${b.id}` : ''}</option>
              })}
            </Sel>
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">Planned departure
              <input type="time" className="min-h-10 rounded-lg border-[1.5px] border-line px-2.5 text-ink" value={s.dep} onChange={(e) => set({ dep: e.target.value })} />
            </label>
            <Sel label="Add a stop" value="" onChange={(v) => v && set({ xs: [...s.xs, v] })}>
              <option value="">Choose a hub or station</option>
              {all.map((k) => <option key={k} value={k}>{dest(k)}</option>)}
            </Sel>
          </div>
          <div className="mt-3">
            <KV rows={[
              ['Origin', FCS[s.fc].name],
              ['Destination', stops.length ? dest(stops.at(-1)) : '—'],
              ['Planned stops', stops.length ? (
                <ol className="list-decimal pl-5">
                  {stops.map((k) => <li key={k}>{dest(k)} {s.xs.includes(k) && !bags.some((m) => m.to === k) && <LinkBtn className="text-[13px]" onClick={() => set({ xs: s.xs.filter((x) => x !== k) })}>remove</LinkBtn>}</li>)}
                </ol>
              ) : '—'],
              ['Suggested vehicle', bags.length ? vSug(bagWt(bags), bags.every((m) => STATIONS[m.to])) : '—'],
            ]} />
          </div>
          <h3 className="mb-2 mt-4 font-display text-lg font-bold">Checks</h3>
          <Checks rows={checks} />
          {!readOnly && <Button variant="primary" className="mt-4" disabled={!ok} onClick={go}>Create trip</Button>}
        </Card>
      </Grid>
    </>
  )
}
