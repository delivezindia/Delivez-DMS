import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { DISC, UNL, addDisc, bagOf, dest, fo, gm, hubKind, hubName } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { CONDS, DAP, docksOf, sealInv, sealOpen } from './services/hubOps.js'
import { HubSelect, useHub } from './components/parts.jsx'

export default function Unloading({ readOnly }) {
  const { hub: k, cityOK } = useHub()
  const toast = useToast()
  const kd = hubKind(k)
  const trips = NETWORK.trips
    .filter((t) => (kd === 'ds' ? t.to === k : kd === 'gw' ? t.to === k && t.kind === 'Line-haul' : false))
    .filter((t) => t.st === 'Departed' || (t.st === 'Arrived' && Date.now() - (t.arr || 0) < 864e5))
    .sort((a, b) => (a.st === b.st ? (a.arr || a.eta) - (b.arr || b.eta) : a.st === 'Arrived' ? -1 : 1))
  const docks = docksOf(k)
  // Docks taken by another vehicle that has not finished unloading here.
  const taken = (id) => new Set(Object.entries(UNL).filter(([tid, u]) => tid !== id && u.dock && !u.done && u.hub === k).map(([, u]) => u.dock))

  return (
    <>
      <PageHead title="Unloading" sub="Dock allocation, unload sequence and package condition for every vehicle arriving at the hub." actions={<HubSelect cityOK={cityOK} value={k} />} />
      {trips.length ? trips.map((t) => {
        const u = (UNL[t.id] ??= { dock: '', c: {}, done: 0, hub: k })
        const appt = DAP.find((a) => a.trip === t.id && a.st !== 'Done')
        if (!u.dock && appt && docks.includes(appt.dock)) u.dock = appt.dock
        const bags = (t.mfs || []).map(gm).filter(Boolean).map((m) => ({ m, exp: m.ids.map(fo).some((o) => ['Express', 'Same day'].includes(o?.opt)) })).sort((a, b) => b.exp - a.exp || b.m.wt - a.m.wt)
        const arrived = t.st === 'Arrived'
        const blocked = arrived && sealOpen(t)
        const busy = taken(t.id)
        const finish = () => {
          if (blocked) return toast('Seal investigation open: resolve it before unloading', true)
          u.done = Date.now()
          bags.filter(({ m }) => (u.c[m.id] ?? 'Good') !== 'Good').forEach(({ m }) => {
            const c = u.c[m.id]
            m.ids.map(fo).filter(Boolean).forEach((o) => addDisc(c === 'Seal broken' ? 'Seal mismatch' : 'Damaged', k, o, `Unloading ${t.id}: bag ${bagOf(m)} ${c.toLowerCase()}`, { mf: m.id }))
          })
          bump()
          toast(`${t.id} unloaded at ${u.dock}`)
        }
        return (
          <Card key={t.id} title={`${t.id} · ${t.veh}`} action={
            <div className="flex items-center gap-2">
              <select aria-label="Dock" disabled={readOnly || !!u.done || blocked} className="min-h-9 rounded-lg border border-line px-2" value={u.dock} onChange={(e) => { u.dock = e.target.value; bump() }}>
                <option value="">Allocate dock</option>
                {docks.map((d) => <option key={d} value={d} disabled={busy.has(d)}>{d}{busy.has(d) ? ' · in use' : ''}</option>)}
              </select>
              {u.done ? <Badge tone="g">Unloaded</Badge> : !readOnly && <Button small variant="primary" disabled={!u.dock || !arrived || blocked} onClick={finish}>Unloading complete</Button>}
            </div>
          }>
            <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">{arrived ? `Arrived ${fT(t.arr)}` : `ETA ${fT(t.eta)}`} · {plural(bags.length, 'bag')} · {t.wt} kg · seal {t.sealOk === false ? <b className="text-accent">mismatch{t.sealRead ? ` (read ${t.sealRead}, expected ${t.seal})` : ''}</b> : arrived ? 'intact' : 'to check at arrival'}</p>
            {blocked && (
              <div className="mb-2 rounded-lg bg-[#fde8ea] px-3 py-2 text-sm">
                <b className="text-accent">Seal investigation open · do not unload.</b> Resolve it in <Link to="/hub-operations/hub-discrepancies" className="font-semibold text-info">Hub discrepancies</Link>.
                {!readOnly && !DISC.some((d) => d.trip === t.id && d.ty === 'Seal mismatch') && <Button small className="ml-2" onClick={() => toast(`Investigation ${sealInv(t).id} opened`)}>Open investigation</Button>}
              </div>
            )}
            {bags.length ? (
              <Table cols={['#', 'Bag', 'Destination', 'Weight#', 'Condition']}>
                {bags.map(({ m, exp }, i) => (
                  <tr key={m.id}>
                    <Td>{i + 1}</Td>
                    <Td className="font-mono">{bagOf(m)} {exp && <Badge tone="y">Express</Badge>}</Td>
                    <Td>{STATIONS[m.to]?.name ?? dest(m.to)}</Td>
                    <Td num>{m.wt} kg</Td>
                    <Td>
                      <select aria-label={`Condition of ${bagOf(m)}`} className="min-h-8 rounded-md border border-line px-1.5 text-sm" disabled={readOnly || !!u.done || !arrived} value={u.c[m.id] ?? 'Good'} onChange={(e) => { u.c[m.id] = e.target.value; bump() }}>
                        {CONDS.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : <p className="text-sm text-muted">{plural(t.bags ?? 0, 'bag')} on the trip sheet; bag details not received from the origin system.</p>}
            <p className="mt-2 text-[13px] text-muted">Express bags come off first, then heaviest first.{!arrived && ' Unloading starts when the vehicle arrives and its seal is checked (Inbound receiving).'}</p>
          </Card>
        )
      }) : <Empty>No vehicles arriving at {hubName(k)}. Unloading happens at delivery stations and gateway hubs; fulfilment centres receive stock in Stock transfers.</Empty>}
    </>
  )
}
