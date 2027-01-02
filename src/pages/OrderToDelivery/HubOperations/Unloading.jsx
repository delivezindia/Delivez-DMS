import { USE_API } from '@/config/env.js'
import { LiveUnloading } from './components/LiveYard.jsx'
import { NETWORK } from '@/data/network.js'
import { HMASTER, UNL, addDisc, bagOf, dest, fo, gm, hubCity, hubKind, tripWt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, PageHead, Td, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { CONDS, hubDocks } from './services/hubOps.js'
import { HT, HubSelect, useHub } from './components/parts.jsx'

export default function Unloading(props) {
  return USE_API ? <LiveUnloading {...props} /> : <SampleUnloading {...props} />
}

function SampleUnloading({ readOnly }) {
  const { hub: k, cityOK } = useHub()
  const toast = useToast()
  const kd = hubKind(k)
  const trips = NETWORK.trips
    .filter((t) => (kd === 'ds' ? t.to === k : kd === 'gw' ? t.to === k || (hubCity(t.to) === k && t.kind === 'Line-haul') : false))
    .filter((t) => t.st === 'Departed' || (t.st === 'Arrived' && Date.now() - (t.arr || 0) < 864e5))
    .slice(-12)
  const docks = hubDocks(HMASTER[k].docks)

  return (
    <>
      <PageHead title="Unloading" sub="Dock allocation, unload sequence and package condition for every vehicle arriving at the hub." actions={<HubSelect cityOK={cityOK} value={k} />} />
      {trips.length ? trips.map((t) => {
        const u = (UNL[t.id] ??= { dock: '', c: {}, done: 0 })
        const bags = (t.mfs || []).map(gm).filter(Boolean).map((m) => ({ m, exp: m.ids.map(fo).some((o) => ['Express', 'Same day'].includes(o?.opt)) })).sort((a, b) => b.exp - a.exp || b.m.wt - a.m.wt)
        const arrived = t.st === 'Arrived'
        const finish = () => {
          u.done = Date.now()
          bags.filter(({ m }) => (u.c[m.id] ?? 'Good') !== 'Good').forEach(({ m }) => m.ids[0] && addDisc('Damaged', k, fo(m.ids[0]), `Unloading ${t.id}: bag ${bagOf(m)} ${u.c[m.id].toLowerCase()}`, { o: m.ids[0] }))
          bump()
          toast(`${t.id} unloaded at ${u.dock}`)
        }
        return (
          <Card key={t.id} title={<><span className="font-mono">{t.id}</span> · {t.veh}</>} action={
            <div className="flex items-center gap-2">
              <select aria-label="Dock" disabled={readOnly} className="min-h-9 rounded-lg border border-line px-2" value={u.dock} onChange={(e) => { u.dock = e.target.value; bump() }}>
                <option value="">Allocate dock</option>
                {docks.map((d) => <option key={d}>{d}</option>)}
              </select>
              {u.done ? <Badge tone="g">Unloaded</Badge> : !readOnly && <Button small variant="primary" disabled={!u.dock || !arrived} onClick={finish}>Unloading complete</Button>}
            </div>
          }>
            <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">{arrived ? `Arrived ${fT(t.arr)}` : `ETA ${fT(t.eta)}`} · {plural(bags.length, 'bag')} · {tripWt(t)} kg · seal {t.sealOk === false ? <span className="text-accent">exception</span> : arrived ? 'intact' : 'to check'}</p>
            <HT cols={['Order', 'Bag', 'Destination', 'Weight#', 'Condition']}>
              {bags.map(({ m, exp }, i) => (
                <tr key={m.id}>
                  <Td num>{i + 1}</Td>
                  <Td className="font-mono">{bagOf(m)} {exp && <Badge tone="y">Express</Badge>}</Td>
                  <Td>{dest(m.to)}</Td>
                  <Td num>{m.wt} kg</Td>
                  <Td>
                    <select aria-label="Condition" className="min-h-8 rounded-md border border-line px-1.5 text-sm" disabled={readOnly || !!u.done} value={u.c[m.id] ?? 'Good'} onChange={(e) => { u.c[m.id] = e.target.value; bump() }}>
                      {CONDS.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </Td>
                </tr>
              ))}
            </HT>
            <p className="mt-2 text-[13px] text-muted">Express bags come off first, then heaviest first.{!arrived && ' Unloading starts when the vehicle arrives.'}</p>
          </Card>
        )
      }) : <Empty>No vehicles arriving at this hub. Choose a delivery station or gateway hub.</Empty>}
    </>
  )
}
