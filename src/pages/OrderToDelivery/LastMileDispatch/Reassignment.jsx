import { STATIONS } from '@/config/scope.js'
import { USE_API } from '@/config/env.js'
import { LiveReassignment } from './components/LiveDispatch.jsx'
import { RIDERS } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, Field, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { DSP, REAS, cands, drsPending, profFor, reassign, weights } from './services/dispatch.js'
import { useDsp } from './components/parts.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function Reassignment(props) {
  return USE_API ? <LiveReassignment {...props} /> : <SampleReassignment {...props} />
}

function SampleReassignment({ readOnly }) {
  const { drs } = useDsp()
  const { user } = useAuth()
  const toast = useToast()
  const runs = drs.filter((d) => d.st === 'Open' && drsPending(d).length)
  const sub = 'Move stops from one crew member to another. Both sides confirm the physical handover before the system changes the run sheet.'
  const hist = REAS.slice(0, 12)
  const History = () => (
    <Card title="Reassignment history">
      {hist.length ? (
        <Table cols={['Time', 'Shipments#', 'From', 'To', 'Handover', 'By']}>
          {hist.map((x) => <tr key={x.t}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td num>{x.ids.length}</Td><Td>{x.from}</Td><Td><b>{x.to}</b></Td><Td>{x.how} · both scans confirmed</Td><Td>{x.by}</Td></tr>)}
        </Table>
      ) : <Empty>No reassignments yet</Empty>}
    </Card>
  )
  if (!runs.length) return <><PageHead title="Reassignment" sub="Move stops from one crew member to another with a confirmed handover." /><Empty>No open runs with pending stops</Empty></>

  if (!runs.some((d) => d.id === DSP.rsD)) DSP.rsD = runs[0].id
  const d = runs.find((x) => x.id === DSP.rsD)
  const P = drsPending(d)
  DSP.rsSel = DSP.rsSel.filter((id) => P.some((o) => o.id === id))
  const others = RIDERS[d.stn].filter((r) => r !== d.rider)
  const nr = others.includes(DSP.rsN) ? DSP.rsN : others[0]
  const os = DSP.rsSel.map(fo)
  const c = os.length ? cands(os, d.stn, weights(profFor(os))).find((x) => x.r === nr) : null
  const set = (p) => { Object.assign(DSP, p); bump() }
  const ok = os.length && DSP.rsA && DSP.rsB && c && !c.hard.length
  const go = () => {
    if (c?.hard.length) return toast(`Blocked: ${c.hard[0]}`, true)
    const n = reassign(d, DSP.rsSel, nr, DSP.rsHow, user?.name ?? 'Dispatcher', c.v)
    toast(`${plural(n, 'stop')} moved to ${nr}`)
    set({ rsSel: [], rsA: false, rsB: false })
  }

  return (
    <>
      <PageHead title="Reassignment" sub={sub} />
      <Card>
        <Field label="Run">
          <select className={inputCls} value={d.id} onChange={(e) => set({ rsD: e.target.value, rsSel: [], rsA: false, rsB: false })}>
            {runs.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.rider} · {STATIONS[x.stn].name}</option>)}
          </select>
        </Field>
      </Card>
      <Grid>
        <Card title={`Existing crew: ${d.rider}`}>
          <p className="mb-2 text-[13.5px] text-muted">{plural(P.length, 'pending stop')} · select the ones to move</p>
          <Table cols={['', 'Shipment', 'Address', 'Cargo']}>
            {P.map((o) => (
              <tr key={o.id}>
                <Td><input type="checkbox" className="size-4" aria-label={`Move ${o.awb}`} disabled={readOnly} checked={DSP.rsSel.includes(o.id)} onChange={(e) => set({ rsSel: e.target.checked ? [...DSP.rsSel, o.id] : DSP.rsSel.filter((x) => x !== o.id) })} /></Td>
                <Td><AwbLink o={o} /></Td><Td><small>{o.pin}</small></Td><Td><small>{o.wt} kg{o.cod ? ` · COD ${inr(o.cod)}` : ''}</small></Td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="New crew and handover">
          <Field label="New crew"><select className={inputCls} value={nr} onChange={(e) => set({ rsN: e.target.value, rsA: false, rsB: false })}>{others.map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Handover point"><select className={inputCls} value={DSP.rsHow} onChange={(e) => set({ rsHow: e.target.value })}>{['Meet on route', 'Back at station'].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <p className="mb-3 text-[13.5px] text-muted">
            {!c ? 'Select stops to move.' : c.hard.length ? <span className="font-semibold text-accent">Blocked: {c.hard.join('; ')}</span> : <>{`Match score ${c.score} · ETA ${fT(c.eta).split(', ').pop()} · +${c.km.toFixed(1)} km`}{c.soft.length > 0 && <> · <span className="text-[#b06000]">{c.soft.join('; ')}</span></>}</>}
          </p>
          <label className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" disabled={readOnly} checked={DSP.rsA} onChange={(e) => set({ rsA: e.target.checked })} />{` ${d.rider} scanned the packages out`}</label>
          <label className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" disabled={readOnly} checked={DSP.rsB} onChange={(e) => set({ rsB: e.target.checked })} />{` ${nr} scanned the packages in`}</label>
          {!readOnly && <Button variant="primary" className="mt-3" disabled={!ok} onClick={go}>Confirm handover and reassign</Button>}
        </Card>
      </Grid>
      <History />
    </>
  )
}
