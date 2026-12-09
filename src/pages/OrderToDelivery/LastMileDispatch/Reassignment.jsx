import { STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, Field, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { DSP, REAS, cands, drsPending, profFor, reassign, weights } from './services/dispatch.js'
import { useDsp } from './components/parts.jsx'

export default function Reassignment({ readOnly }) {
  const { stations } = useDsp()
  const { user } = useAuth()
  const toast = useToast()
  const runs = NETWORK.drs.filter((d) => d.st === 'Open' && stations.includes(d.stn) && drsPending(d).length)
  const sub = 'Move stops from one crew member to another. Both sides confirm the physical handover before the system changes the run sheet.'
  const hist = REAS.filter((x) => x.ids.some((id) => stations.includes(fo(id)?.stn))).slice(0, 12)
  const History = () => (
    <Card title="Reassignment history">
      {hist.length ? (
        <Table cols={['Time', 'Shipments#', 'From', 'To', 'Handover', 'By']}>
          {hist.map((x) => <tr key={x.t}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td num>{x.ids.length}</Td><Td>{x.from}</Td><Td>{x.to}</Td><Td>{x.how} · both scans confirmed</Td><Td>{x.by}</Td></tr>)}
        </Table>
      ) : <Empty>No reassignments yet</Empty>}
    </Card>
  )
  if (!runs.length) return <><PageHead title="Reassignment" sub="Move stops from one crew member to another with a confirmed handover." /><Empty>No open runs with pending stops</Empty><div className="mt-4"><History /></div></>

  if (!runs.some((d) => d.id === DSP.rsD)) Object.assign(DSP, { rsD: runs[0].id, rsSel: [], rsN: '', rsA: false, rsB: false })
  const d = runs.find((x) => x.id === DSP.rsD)
  const P = drsPending(d)
  DSP.rsSel = DSP.rsSel.filter((id) => P.some((o) => o.id === id))
  const others = RIDERS[d.stn].filter((r) => r !== d.rider)
  if (!others.includes(DSP.rsN)) DSP.rsN = others[0]
  const os = DSP.rsSel.map(fo)
  const c = os.length ? cands(os, d.stn, weights(profFor(os))).find((x) => x.r === DSP.rsN) : null
  const set = (p) => { Object.assign(DSP, p); bump() }
  const ok = os.length && DSP.rsA && DSP.rsB && c && !c.hard.length
  const go = () => {
    if (c?.hard.length) return toast(`Blocked: ${c.hard[0]}`, true)
    const n = reassign(d, DSP.rsSel, DSP.rsN, DSP.rsHow, user?.name ?? 'Dispatcher', c.v)
    toast(`${plural(n, 'stop')} moved to ${DSP.rsN}`)
    set({ rsSel: [], rsA: false, rsB: false })
  }

  return (
    <>
      <PageHead title="Reassignment" sub={sub} actions={
        <label className="flex flex-col gap-1 text-[13.5px] text-muted">Run
          <select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={d.id} onChange={(e) => set({ rsD: e.target.value, rsSel: [], rsN: '', rsA: false, rsB: false })}>
            {runs.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.rider} · {STATIONS[x.stn].name}</option>)}
          </select>
        </label>
      } />
      <Grid>
        <Card title={`Existing crew: ${d.rider}`}>
          <Table cols={['', 'Shipment', 'Address', 'Cargo']}>
            {P.map((o) => (
              <tr key={o.id}>
                <Td><input type="checkbox" className="size-4" disabled={readOnly} checked={DSP.rsSel.includes(o.id)} onChange={(e) => set({ rsSel: e.target.checked ? [...DSP.rsSel, o.id] : DSP.rsSel.filter((x) => x !== o.id) })} /></Td>
                <Td><AwbLink o={o} /></Td><Td className="font-mono">{o.pin}</Td><Td>{o.wt} kg{o.cod ? ` · COD ${inr(o.cod)}` : ''}</Td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">{plural(P.length, 'pending stop')} · select the ones to move</p>
        </Card>
        <Card title="New crew and handover">
          <Field label="New crew"><select className={inputCls} value={DSP.rsN} onChange={(e) => set({ rsN: e.target.value, rsA: false, rsB: false })}>{others.map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Handover point"><select className={inputCls} value={DSP.rsHow} onChange={(e) => set({ rsHow: e.target.value })}>{['Meet on route', 'Back at station'].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <p className={`mb-3 text-[14px] ${c?.hard.length ? 'font-semibold text-accent' : 'text-muted'}`}>
            {!c ? 'Select stops to move.' : c.hard.length ? `Blocked: ${c.hard.join('; ')}` : `Match score ${c.score} · ETA ${fT(c.eta)} · +${c.km.toFixed(1)} km${c.soft.length ? ` · ${c.soft.join('; ')}` : ''}`}
          </p>
          <label className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" disabled={readOnly} checked={DSP.rsA} onChange={(e) => set({ rsA: e.target.checked })} />{d.rider} scanned the packages out</label>
          <label className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" disabled={readOnly} checked={DSP.rsB} onChange={(e) => set({ rsB: e.target.checked })} />{DSP.rsN} scanned the packages in</label>
          {!readOnly && <Button variant="primary" className="mt-3" disabled={!ok} onClick={go}>Confirm handover and reassign</Button>}
        </Card>
      </Grid>
      <History />
    </>
  )
}
