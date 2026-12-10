import { useState } from 'react'
import { hubName } from '@/data/hub.js'
import { obReady } from '@/pages/OrderToDelivery/OutboundDispatch/services/outbound.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { BAYS, DAP, EXITCK, GSTEPS, SECCK, YARD, arriveAt, bookDock, sealOpen, gStep, startTrip, yardHistory, yardList } from './services/hubOps.js'
import { FacSelect, useHub } from './components/parts.jsx'

const BTN = ['Record gate entry', 'Security check', 'Add to queue', 'Allocate parking', 'Assign dock', 'Mark loading or unloading done', 'Clear for exit']
const avg = (L) => {
  const F = L.filter(Number.isFinite)
  return F.length ? Math.round(F.reduce((a, b) => a + b, 0) / F.length) : 0
}

export default function GateYard({ readOnly }) {
  const { fac: f, cityOK } = useHub()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [ck, setCk] = useState([])
  const [seal, setSeal] = useState('')
  const list = yardList(f)
  // Completed visits only (gate in, dock, done, gate out all recorded), newest first, then sample history.
  const hist = [...Object.values(YARD).filter((y) => y.f === f && y.in && y.dkT && y.ld && y.out).sort((a, b) => b.out - a.out).map((y) => ({ veh: y.veh, dir: y.dir, gin: y.in, dk: y.dkT, ld: y.ld, out: y.out })), ...yardHistory(f)]
  const m = (a, b) => Math.round((b - a) / 6e4)
  const steps = list.map(([t]) => gStep(YARD[t.id]))
  const queue = list.filter(([t]) => [2, 3, 4].includes(gStep(YARD[t.id])))

  const next = (t, dir) => {
    const y = (YARD[t.id] ??= { f, dir, veh: t.veh })
    const s = gStep(y)
    if (s === 0) {
      if (dir === 'Inbound' && t.st === 'Departed') { setSeal(t.seal ?? ''); return setDlg({ k: 'arr', t, y }) }
      y.in = Date.now()
      toast(`${t.veh} entered at gate`)
    }
    else if (s === 1) { setCk([]); return setDlg({ k: 'sec', t, y }) }
    else if (s === 2) { y.qt = Date.now(); toast(`${t.veh} added to the dock queue`) }
    else if (s === 3) {
      const used = new Set(Object.values(YARD).filter((x) => x.f === f && x.bay && !x.out).map((x) => x.bay))
      const bay = BAYS.find((b) => !used.has(b))
      if (!bay) return toast('No free parking bay', true)
      y.bay = bay
      toast(`${t.veh} parked at ${bay}`)
    } else if (s === 4) {
      const a = DAP.find((x) => x.trip === t.id && x.st !== 'Done') ?? bookDock(f, t, dir === 'Inbound' ? 'Unloading' : 'Loading')
      if (!a) return toast('No dock free in the next 24 hours', true)
      a.st = 'Checked in'
      Object.assign(y, { dock: a.dock, dkT: Date.now(), bay: '' })
      toast(`${t.veh} assigned to dock ${a.dock}`)
    } else if (s === 5) {
      if (dir === 'Inbound' && sealOpen(t)) return toast('Seal investigation open: do not unload until it is resolved in Hub discrepancies', true)
      y.ld = Date.now()
      const a = DAP.find((x) => x.trip === t.id && x.st === 'Checked in')
      if (a) a.st = 'Done'
      toast(dir === 'Inbound' ? 'Unloading complete' : 'Loading complete')
    } else if (s === 6) { setCk([]); return setDlg({ k: 'exit', t, y, dir }) }
    bump()
  }

  return (
    <>
      <PageHead title="Gate and yard workflow" sub="Gate entry, security verification, queue, parking, dock assignment, loading or unloading, waiting-time analysis and gate exit clearance." actions={<FacSelect cityOK={cityOK} value={f} />} />
      <Kpis items={[
        { v: steps.filter((s) => s === 0).length, l: 'Expected' }, { v: steps.filter((s) => s === 1).length, l: 'At the gate' }, { v: steps.filter((s) => s >= 2 && s <= 4).length, l: 'Queued or parked' }, { v: steps.filter((s) => s === 5).length, l: 'At a dock' },
        { v: `${avg(hist.map((h) => m(h.gin, h.dk)))} min`, l: 'Average wait for a dock' }, { v: `${avg(hist.map((h) => m(h.dk, h.ld)))} min`, l: 'Average dock time' }, { v: `${avg(hist.map((h) => m(h.gin, h.out)))} min`, l: 'Average turnaround' },
      ]} />
      <Card title="Vehicles">
        {list.length ? list.map(([t, dir]) => {
          const y = YARD[t.id]
          const s = gStep(y)
          const far = dir === 'Inbound' && s === 0 && t.st === 'Departed' && t.eta - Date.now() > 2 * 3600e3
          const qn = queue.findIndex(([x]) => x.id === t.id)
          return (
            <div key={t.id} className="border-b border-line py-3">
              <div className="flex flex-wrap items-center gap-2">
                <b className="font-mono">{t.veh}</b>
                <small className="text-muted">{t.vt} · {t.drv} · {t.id} · {dir}</small>
                {qn >= 0 && <Badge tone="y">Queue #{qn + 1}</Badge>}
                {y?.bay && <Badge>Bay {y.bay}</Badge>}
                {y?.dock && <Badge tone="b">Dock {y.dock}</Badge>}
              </div>
              <div className="my-2 flex flex-wrap gap-1">
                {GSTEPS.map((g, i) => <span key={g} className={`rounded-full px-2 py-0.5 text-xs ${i < s ? 'bg-[#e1f4ea] text-ok' : i === s ? 'bg-brand-soft font-bold' : 'bg-panel-2 text-muted'}`}>{g}</span>)}
              </div>
              {!readOnly && s < 7 && <Button small variant="primary" disabled={far} title={far ? 'Vehicle more than 2 h away' : ''} onClick={() => next(t, dir)}>{BTN[s]}</Button>}
            </div>
          )
        }) : <Empty>No vehicles expected or inside</Empty>}
      </Card>
      <Card title="Waiting-time analysis">
        <Table cols={['Vehicle', 'Direction', 'Gate in', 'Wait for dock#', 'At dock#', 'Turnaround#']}>
          {hist.slice(0, 20).map((h, i) => (
            <tr key={i}><Td className="font-mono">{h.veh}</Td><Td>{h.dir}</Td><Td className="whitespace-nowrap">{fT(h.gin)}</Td><Td num className={m(h.gin, h.dk) > 60 ? 'font-semibold text-accent' : ''}>{m(h.gin, h.dk)}</Td><Td num>{m(h.dk, h.ld)}</Td><Td num>{m(h.gin, h.out)}</Td></tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Waits over an hour for a dock are highlighted. Earlier visits are sample history until the gate system is connected. Facility: {hubName(f)}.</p>
      </Card>
      {dlg && (
        <Modal
          title={dlg.k === 'arr' ? `Gate entry · ${dlg.t.veh}` : dlg.k === 'sec' ? `Security check · ${dlg.t.veh}` : `Gate exit clearance · ${dlg.t.veh}`}
          onClose={() => setDlg(null)}
          footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={() => {
            if (dlg.k === 'arr') {
              const [ok, msg] = arriveAt(dlg.t, seal)
              if (dlg.t.st !== 'Arrived') return toast(msg, true)
              dlg.y.in = Date.now()
              toast(msg, !ok)
              bump()
              return setDlg(null)
            }
            const L = dlg.k === 'sec' ? SECCK : EXITCK
            if (ck.length < L.length) return toast(dlg.k === 'sec' ? 'Every security check must pass. Hold the vehicle at the gate if any fails.' : 'Complete every exit check', true)
            if (dlg.k === 'sec') { dlg.y.sec = Date.now(); toast('Security verification passed') }
            else {
              if (dlg.dir === 'Outbound' && dlg.t.st === 'Planned') {
                const bad = obReady(dlg.t).find((c) => !c[1])
                if (bad) return toast(`${dlg.t.id}: dispatch blocked · ${bad[0]}: ${bad[2]}`, true)
                if (!startTrip(dlg.t)) return toast(`${dlg.t.id}: warehouse handover not complete`, true)
              }
              dlg.y.out = Date.now()
              toast(`${dlg.t.veh} cleared for exit`)
            }
            bump()
            setDlg(null)
          }}>{dlg.k === 'arr' ? 'Record arrival' : dlg.k === 'sec' ? 'Pass security' : 'Clear for exit'}</Button></>}
        >
          {dlg.k === 'arr' && (
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">
              Trip seal on the vehicle (expected {dlg.t.seal})
              <input className={`${inputCls} font-mono`} value={seal} onChange={(e) => setSeal(e.target.value)} autoFocus />
              <small>A different reading records the arrival with a seal mismatch and opens an investigation; unloading stays blocked.</small>
            </label>
          )}
          {dlg.k !== 'arr' && (dlg.k === 'sec' ? SECCK : EXITCK).map((c) => (
            <label key={c} className="flex cursor-pointer items-center gap-2.5 py-1"><input type="checkbox" className="size-4 accent-ink" checked={ck.includes(c)} onChange={(e) => setCk(e.target.checked ? [...ck, c] : ck.filter((x) => x !== c))} />{c}</label>
          ))}
          {dlg.k === 'sec' && dlg.t.sealOk === false && <p className="mt-2 text-sm font-semibold text-accent">Seal mismatch recorded at entry: the vehicle may wait in the yard but must not unload until the investigation is resolved.</p>}
          {dlg.k === 'exit' && dlg.dir === 'Outbound' && dlg.t.st === 'Planned' && <p className="mt-2 text-sm text-muted">The trip will be dispatched when the vehicle clears the gate.</p>}
        </Modal>
      )}
    </>
  )
}
