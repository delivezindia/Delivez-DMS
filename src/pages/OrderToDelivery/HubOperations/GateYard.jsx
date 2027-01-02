import { USE_API } from '@/config/env.js'
import { LiveGateYard } from './components/LiveYard.jsx'
import { useState } from 'react'
import { gt, loadOk, tripWt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Chip, Empty, Kpis, Modal, PageHead, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { BAYS, DAP, EXITCK, GSTEPS, SECCK, YARD, bookDock, gStep, startTrip, yardHistory, yardList } from './services/hubOps.js'
import { FacSelect, HT, Sub, useHub } from './components/parts.jsx'

const BTN = ['Record gate entry', 'Security check', 'Add to queue', 'Allocate parking', 'Assign dock', 'Mark loading or unloading done', 'Clear for exit']
const avg = (L) => (L.length ? Math.round(L.reduce((a, b) => a + b, 0) / L.length) : 0)

export default function GateYard(props) {
  return USE_API ? <LiveGateYard {...props} /> : <SampleGateYard {...props} />
}

function SampleGateYard({ readOnly }) {
  const { fac: f, cityOK } = useHub()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [ck, setCk] = useState([])
  const [err, setErr] = useState('')
  const list = yardList(f)
  const hist = [...Object.entries(YARD).filter(([, y]) => y.f === f && y.out).map(([id, y]) => ({ veh: gt(id)?.veh ?? id, dir: y.dir || 'Outbound', gin: y.in, dk: y.dkT || y.in, ld: y.ld || y.out, out: y.out })), ...yardHistory(f)]
  const m = (a, b) => Math.round((b - a) / 6e4)
  const steps = list.map(([t]) => gStep(YARD[t.id]))

  const next = (t, dir) => {
    const y = (YARD[t.id] ??= { f })
    y.f = f
    y.dir = dir
    const s = gStep(y)
    if (s === 0) { y.in = Date.now(); toast(`${t.veh} entered at gate`) }
    else if (s === 1) { setCk([]); setErr(''); return setDlg({ k: 'sec', t, y }) }
    else if (s === 2) { y.qt = Date.now(); toast(`${t.veh} added to the dock queue`) }
    else if (s === 3) {
      const used = new Set(Object.values(YARD).filter((x) => x.f === f && x.bay && !x.out && !x.dock).map((x) => x.bay))
      const bay = BAYS.find((b) => !used.has(b))
      if (!bay) return toast('No free parking bay', true)
      y.bay = bay
      toast(`${t.veh} parked at ${bay}`)
    } else if (s === 4) {
      const a = bookDock(f, t, dir === 'Inbound' ? 'Unloading' : 'Loading')
      if (!a) return toast('No dock free in the next 24 hours', true)
      a.st = 'Checked in'
      Object.assign(y, { dock: a.dock, dkT: Date.now(), bay: '' })
      toast(`${t.veh} assigned to dock ${a.dock}`)
    } else if (s === 5) {
      y.ld = Date.now()
      const a = DAP.find((x) => x.trip === t.id && x.st !== 'Done')
      if (a) a.st = 'Done'
      toast(dir === 'Inbound' ? 'Unloading complete' : 'Loading complete')
    } else if (s === 6) { setCk([]); setErr(''); return setDlg({ k: 'exit', t, y, dir }) }
    bump()
  }

  return (
    <>
      <PageHead title="Gate and yard workflow" sub="Gate entry, security verification, queue, parking, dock assignment, loading or unloading, waiting-time analysis and gate exit clearance." actions={<FacSelect bare cityOK={cityOK} value={f} />} />
      <Kpis items={[
        { v: steps.filter((s) => s <= 1).length, l: 'At the gate' }, { v: steps.filter((s) => s >= 2 && s <= 4).length, l: 'Queued or parked' }, { v: steps.filter((s) => s === 5).length, l: 'At a dock' },
        { v: `${avg(hist.map((h) => m(h.gin, h.dk)))} min`, l: 'Average wait for a dock' }, { v: `${avg(hist.map((h) => m(h.dk, h.ld)))} min`, l: 'Average dock time' }, { v: `${avg(hist.map((h) => m(h.gin, h.out)))} min`, l: 'Average turnaround' },
      ]} />
      <Card title="Vehicles">
        {list.length ? list.map(([t, dir]) => {
          const y = YARD[t.id]
          const s = gStep(y)
          const far = dir === 'Inbound' && s === 0 && t.st === 'Departed' && t.eta - Date.now() > 2 * 3600e3
          const qn = y?.qt && !y.dock ? list.filter(([x]) => YARD[x.id]?.qt && !YARD[x.id].dock && YARD[x.id].qt <= y.qt).length : 0
          return (
            <div key={t.id} className="border-b border-line py-3">
              <div className="flex flex-wrap items-center gap-2">
                <b className="font-mono">{t.veh}</b>
                <small className="text-muted">{t.vt} · {t.drv} · {t.id} · {dir}</small>
                {qn > 0 && <Badge tone="y">Queue #{qn}</Badge>}
                {y?.bay && <Chip>Bay {y.bay}</Chip>}
                {y?.dock && <Chip>Dock {y.dock}</Chip>}
              </div>
              <div className="my-2 flex flex-wrap gap-1">
                {GSTEPS.map((g, i) => <span key={g} className={`rounded-full px-2 py-0.5 text-xs ${i < s ? 'bg-[#e1f4ea] text-ok' : i === s ? 'bg-brand-soft font-bold' : 'bg-panel-2 text-muted'}`}>{g}</span>)}
              </div>
              {!readOnly && s < 7 && <Button small variant={s === 1 || s === 6 ? 'yellow' : 'primary'} disabled={far} onClick={() => next(t, dir)}>{BTN[s]}</Button>}
            </div>
          )
        }) : <Empty>No vehicles expected or inside</Empty>}
      </Card>
      <Card title="Waiting-time analysis">
        <Sub>Waits over an hour for a dock are highlighted. Earlier visits are sample history until the gate system is connected.</Sub>
        <HT cols={['Vehicle', 'Direction', 'Gate in', 'Wait for dock#', 'At dock#', 'Turnaround#']}>
          {hist.slice(0, 20).map((h, i) => (
            <tr key={i}><Td className="font-mono"><small>{h.veh}</small></Td><Td>{h.dir}</Td><Td className="whitespace-nowrap">{fT(h.gin)}</Td><Td num className={m(h.gin, h.dk) > 60 ? 'font-semibold text-accent' : ''}>{m(h.gin, h.dk)} min</Td><Td num>{m(h.dk, h.ld)} min</Td><Td num>{m(h.gin, h.out)} min</Td></tr>
          ))}
        </HT>
      </Card>
      {dlg && (
        <Modal
          title={dlg.k === 'sec' ? `Security check · ${dlg.t.veh}` : `Gate exit clearance · ${dlg.t.veh}`}
          onClose={() => setDlg(null)}
          footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={() => {
            const L = dlg.k === 'sec' ? SECCK : EXITCK
            if (ck.length < L.length) return setErr(dlg.k === 'sec' ? 'Every security check must pass. Hold the vehicle at the gate if any fails.' : 'Complete every exit check')
            if (dlg.k === 'sec') { dlg.y.sec = Date.now(); toast('Security verification passed') }
            else {
              if (dlg.dir === 'Outbound' && dlg.t.st === 'Planned') {
                const t = dlg.t
                const why = !t.handover ? 'finish warehouse handover scans and checks first' : !loadOk(t) ? `load ${tripWt(t)} kg exceeds ${t.vt} capacity` : ''
                if (why || startTrip(t) === false) { setDlg(null); return toast(`${t.id}: dispatch blocked · ${why || 'finish warehouse handover scans and checks first'}`, true) }
              }
              dlg.y.out = Date.now()
              toast(`${dlg.t.veh} cleared for exit`)
            }
            bump()
            setDlg(null)
          }}>{dlg.k === 'sec' ? 'Pass security' : 'Clear for exit'}</Button></>}
        >
          {(dlg.k === 'sec' ? SECCK : EXITCK).map((c) => (
            <label key={c} className="flex cursor-pointer items-center gap-2.5 py-1"><input type="checkbox" className="size-4 accent-ink" checked={ck.includes(c)} onChange={(e) => setCk(e.target.checked ? [...ck, c] : ck.filter((x) => x !== c))} />{c}</label>
          ))}
          {dlg.k === 'exit' && dlg.dir === 'Outbound' && dlg.t.st === 'Planned' && <p className="mt-2 text-[13.5px] text-muted">The trip will be dispatched when the vehicle clears the gate.</p>}
          {err && <p role="alert" className="mt-2 text-sm font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
