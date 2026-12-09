import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { RIDERS } from '@/data/network.js'
import { FLEET, riderVehicle, stationVehicles, vehicleOk } from '@/data/fleet.js'
import { MERCHANT, PICKUPS, PKFR, PKNX, PKWIN, PK_TONE, crewLoad, day0, pkStat } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Field, Modal, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'

// Pickups at stations in the header scope (re-renders on store changes).
export function usePickups() {
  const { stations } = useNetwork()
  return { stations, pickups: PICKUPS.filter((p) => stations.includes(p.stn)) }
}

export function PickupBadge({ p }) {
  const s = pkStat(p)
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone={PK_TONE[s]}>{s}</Badge>
      {!p.ap && p.st === 'Requested' && <Badge>Needs approval</Badge>}
      {MERCHANT.hold[p.mer] && p.st === 'Requested' && <Badge tone="r">Merchant on hold</Badge>}
      {p.bulk && <Badge>{p.bulk}</Badge>}
    </span>
  )
}

export const CargoCell = ({ p }) => (
  <>
    {plural(p.pk, 'package')} · {p.wt} kg
    <br />
    <small className="text-muted">{p.cargo}</small>
  </>
)

export function VehicleOptions({ stn, wt }) {
  return stationVehicles(stn).map((f) => {
    const ok = vehicleOk(f, wt)
    return (
      <option key={f.id} value={f.id} disabled={!ok}>
        {f.id} · {f.t} · {f.cap} kg{ok ? '' : f.st !== 'Active' ? ' · not active' : ' · too small'}
      </option>
    )
  })
}

export function ScheduleModal({ p, onClose }) {
  const toast = useToast()
  const [f, setF] = useState({ day: p.date > day0() ? 1 : 0, win: PKWIN.includes(p.win) ? p.win : PKWIN[1], r: p.r || '', v: p.r && p.v !== riderVehicle(p.r)?.id ? p.v : '' })
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = () => {
    if (f.r) {
      const veh = f.v ? FLEET.find((x) => x.id === f.v) : riderVehicle(f.r)
      if (!vehicleOk(veh, p.wt)) return setErr(`The crew’s vehicle cannot carry ${p.wt} kg. Choose a bigger vehicle.`)
      Object.assign(p, { r: f.r, v: veh.id, st: 'Assigned' })
    } else Object.assign(p, { r: '', v: '', st: 'Requested' })
    p.date = day0(+f.day)
    p.win = p.slot = f.win
    bump()
    onClose()
    toast(`${p.id} scheduled ${+f.day ? 'tomorrow' : 'today'} ${f.win}${f.r ? ` with ${f.r}` : ''}`)
  }
  return (
    <Modal title={`Schedule ${p.id}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save schedule</Button></>}>
      <p className="mb-3 text-sm text-muted">{p.mer} · {plural(p.pk, 'package')} · {p.wt} kg {p.cargo}</p>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Date">
          <select className={inputCls} value={f.day} onChange={set('day')}><option value={0}>Today</option><option value={1}>Tomorrow</option></select>
        </Field>
        <Field label="Time window">
          <select className={inputCls} value={f.win} onChange={set('win')}>{PKWIN.map((w) => <option key={w}>{w}</option>)}</select>
        </Field>
        <Field label="Crew">
          <select className={inputCls} value={f.r} onChange={set('r')}>
            <option value="">Assign later</option>
            {RIDERS[p.stn].map((r) => <option key={r} value={r}>{r} ({plural(crewLoad(r, p.stn), 'pickup')})</option>)}
          </select>
        </Field>
        <Field label="Vehicle">
          <select className={inputCls} value={f.v} onChange={set('v')}>
            <option value="">Crew’s own vehicle</option>
            <VehicleOptions stn={p.stn} wt={p.wt} />
          </select>
        </Field>
      </div>
      <p className="text-[13.5px] text-muted">Vehicles too small for {p.wt} kg cannot be chosen.</p>
      {err && <p className="mt-2 font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

const EVIDENCE = ['Photo at location', 'GPS location captured', 'Call attempted to merchant']
export function FailModal({ p, onClose }) {
  const toast = useToast()
  const [f, setF] = useState({ why: PKFR[0], nx: PKNX[2], evd: EVIDENCE })
  const [err, setErr] = useState('')
  const save = () => {
    if (!f.evd.length) return setErr('Record at least one piece of evidence')
    Object.assign(p, { st: 'Failed', why: f.why, nx: f.nx, evd: f.evd })
    bump()
    onClose()
    toast(`${p.id} recorded as failed`)
  }
  return (
    <Modal title={`Failed pickup ${p.id}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="red" onClick={save}>Record failure</Button></>}>
      <Field label="Reason">
        <select className={inputCls} value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })}>{PKFR.map((x) => <option key={x}>{x}</option>)}</select>
      </Field>
      <Field label="Next availability">
        <select className={inputCls} value={f.nx} onChange={(e) => setF({ ...f, nx: e.target.value })}>{PKNX.map((x) => <option key={x}>{x}</option>)}</select>
      </Field>
      <fieldset className="rounded-[10px] border-[1.5px] border-line px-3 py-2">
        <legend className="px-1.5 font-bold">Evidence</legend>
        {EVIDENCE.map((x) => (
          <label key={x} className="flex cursor-pointer items-center gap-2.5 py-1">
            <input type="checkbox" className="size-4 accent-ink" checked={f.evd.includes(x)} onChange={(e) => setF({ ...f, evd: e.target.checked ? [...f.evd, x] : f.evd.filter((y) => y !== x) })} />
            {x}
          </label>
        ))}
      </fieldset>
      {err && <p className="mt-2 font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

// Shared row action state for pages that open Schedule / Fail dialogs.
export function usePickupDialogs() {
  const [dlg, setDlg] = useState(null)
  const toast = useToast()
  const openSchedule = (p) => (MERCHANT.hold[p.mer] ? toast(`${p.mer} is on hold. Release the merchant first.`, true) : setDlg({ k: 'sch', p }))
  const openFail = (p) => setDlg({ k: 'fail', p })
  const modal = dlg && (dlg.k === 'sch' ? <ScheduleModal p={dlg.p} onClose={() => setDlg(null)} /> : <FailModal p={dlg.p} onClose={() => setDlg(null)} />)
  return { openSchedule, openFail, modal }
}
