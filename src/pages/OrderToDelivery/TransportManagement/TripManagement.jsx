import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Chip, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fmtN, plural } from '@/utils/format.js'
import { TM_UI, TYPES, bagOf, bagWt, gm, hubLabel, tType, tpGo, vSug, waitBags } from './services/transport.js'
import { Sel, TripSt, useTM } from './components/parts.jsx'

export default function TripManagement({ readOnly }) {
  const { trips, drs, cityOK } = useTM()
  const toast = useToast()
  const s = TM_UI.tp
  const W = waitBags(cityOK)
  s.ids = s.ids.filter((id) => W.some((m) => m.id === id))
  const bags = s.ids.map(gm)
  const fc0 = bags[0]?.fc
  const multiFc = new Set(bags.map((m) => m.fc)).size > 1
  const D = new Set(bags.map((m) => m.to))
  const n = (ty) => trips.filter((t) => tType(t) === ty).length
  const set = (p) => { Object.assign(s, p); bump() }
  const go = () => {
    const r = tpGo(s.type, bags)
    if (r.err) return toast(r.err, true)
    toast(`${r.t.id}: ${s.type.toLowerCase()} trip · ${r.t.stops.map((k) => dest(k)).join(' → ')}`)
    set({ ids: [] })
  }

  return (
    <>
      <PageHead title="Trip management" sub="Single, round, multi-stop and intercity trips. Build a trip from sealed bags waiting for a vehicle." />
      <Kpis items={[
        { v: n('Single'), l: 'Single trips' }, { v: n('Round'), l: 'Round trips' }, { v: n('Multi-stop'), l: 'Multi-stop trips' }, { v: n('Intercity'), l: 'Intercity trips' },
        { v: drs.filter((d) => d.st === 'Open').length, l: 'Multi-stop rider runs' },
      ]} />
      <Card title="Plan a trip">
        <Sel label="Trip type" value={s.type} onChange={(v) => set({ type: v })} className="max-w-xs">
          {TYPES.map(([k]) => <option key={k}>{k}</option>)}
        </Sel>
        <p className="mb-3 mt-1 text-[14px] text-muted">{TYPES.find((x) => x[0] === s.type)[1]}</p>
        {W.length ? (
          <Table cols={['', 'Bag', 'From', 'To', 'Weight#']}>
            {W.map((m) => (
              <tr key={m.id}>
                <Td><input type="checkbox" className="size-4" disabled={readOnly || (!!fc0 && m.fc !== fc0 && !s.ids.includes(m.id))} checked={s.ids.includes(m.id)} onChange={(e) => set({ ids: e.target.checked ? [...s.ids, m.id] : s.ids.filter((x) => x !== m.id) })} /></Td>
                <Td className="font-mono">{bagOf(m)}</Td><Td>{FCS[m.fc].name}</Td><Td>{dest(m.to)}</Td><Td num>{m.wt} kg</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No sealed bags waiting for a vehicle</Empty>}
        <p className="mt-3 text-[14px]">{plural(bags.length, 'bag')} · {fmtN(bagWt(bags))} kg · {plural(D.size, 'destination')}{bags.length ? ` · suggested ${vSug(bagWt(bags), bags.every((m) => STATIONS[m.to]))}` : ''}</p>
        {multiFc && <p className="text-[14px] text-accent">Bags must leave from the same warehouse.</p>}
        {!readOnly && <Button variant="primary" className="mt-2" disabled={!bags.length} onClick={go}>Create {s.type.toLowerCase()} trip</Button>}
      </Card>
      <Card title="Trips">
        <Table cols={['Trip', 'Type', 'Route', 'Vehicle', 'Status']}>
          {trips.slice(-30).reverse().map((t) => (
            <tr key={t.id}>
              <Td className="font-mono">{t.id}</Td><Td><Chip>{tType(t)}</Chip></Td>
              <Td>{hubLabel(t.fc || t.from)} → {(t.stops || [t.to]).map(dest).join(' → ')}{tType(t) === 'Round' ? ' → back' : ''}</Td>
              <Td>{t.veh}<br /><small className="text-muted">{t.vt}</small></Td><Td><TripSt t={t} /></Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
