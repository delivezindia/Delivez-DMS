import { useEffect, useRef, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { RIDERS } from '@/data/network.js'
import { riderVehicle, stationVehicles, vehicleOk } from '@/data/fleet.js'
import {
  BULK_RUNS, EVIDENCE, MERCHANT, PICKUPS, PKCANCEL, PKFR, PKNX, PKWIN, PK_TONE, assignBlock, autoGenerate, crewLoad, day0, dayLabel, dayOff,
  nxOptions, pkStat, vehicleById, vehicleFree, winPassed,
} from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Field, Modal, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { assignPickup } from './flow.js'

// Pickups at stations in the header scope (re-renders on store changes). Pickups belong to a
// delivery station and are not split by business or date range. Also creates the day's
// requests from recurring schedules the first time a pickup screen opens on a new day.
export function usePickups() {
  const { stations } = useNetwork()
  useEffect(() => {
    if (autoGenerate()) bump()
  }, [])
  return { stations, pickups: PICKUPS.filter((p) => stations.includes(p.stn)) }
}

export function PickupBadge({ p }) {
  const s = pkStat(p)
  const open = p.st === 'Requested'
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone={PK_TONE[s]}>{s}</Badge>
      {!p.ap && open && <Badge>Needs approval</Badge>}
      {p.ap && open && !p.ready && <Badge tone="y">Not packed yet</Badge>}
      {MERCHANT.hold[p.mer] && open && <Badge tone="r">Merchant on hold</Badge>}
      {p.bulk && <Badge>{p.bulk}</Badge>}
      {p.resv && open && <Badge tone="b">Crew reserved</Badge>}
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

// Station vehicles for a load. Another rider's own vehicle and vehicles too small or not active are disabled.
export function VehicleOptions({ stn, wt, r }) {
  return stationVehicles(stn).map((f) => {
    const big = vehicleOk(f, wt)
    const free = !r || vehicleFree(f, r)
    return (
      <option key={f.id} value={f.id} disabled={!big || !free}>
        {f.id} · {f.t} · {f.cap} kg{f.st !== 'Active' ? ' · not active' : !big ? ' · too small' : !free ? ` · ${f.who}’s vehicle` : ''}
      </option>
    )
  })
}

const DAY_OPTS = [[0, 'Today'], [1, 'Tomorrow'], [2, 'Day after']]

export function ScheduleModal({ p, onClose }) {
  const toast = useToast()
  // Start from the pickup's own day and window; if that has ended, the next open window.
  const [f, setF] = useState(() => {
    let day = Math.min(2, Math.max(0, dayOff(p.date)))
    let win = PKWIN.includes(p.win) ? p.win : PKWIN[1]
    if (winPassed(day0(day), win)) {
      win = PKWIN.find((w) => !winPassed(day0(day), w)) ?? win
      if (winPassed(day0(day), win)) day = Math.min(2, day + 1)
    }
    return { day, win, r: p.r || '', v: p.r && p.v !== riderVehicle(p.r)?.id ? p.v : '' }
  })
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: k === 'day' ? +e.target.value : e.target.value })
  const save = () => {
    const date = day0(f.day)
    if (winPassed(date, f.win)) return setErr('That window has already ended. Choose a later window or another day.')
    if (f.r) {
      const block = assignBlock(p, date, f.win)
      if (block) return setErr(block)
      const veh = f.v ? vehicleById(f.v) : riderVehicle(f.r)
      if (!vehicleFree(veh, f.r)) return setErr(`${veh?.id ?? 'That vehicle'} belongs to another rider. Choose a station vehicle.`)
      if (!vehicleOk(veh, p.wt)) return setErr(`The crew’s vehicle cannot carry ${p.wt} kg. Choose a bigger vehicle.`)
      p.date = date
      p.win = p.slot = f.win
      assignPickup(p, f.r, veh.id)
    } else {
      Object.assign(p, { r: '', v: '', st: 'Requested', date })
      p.win = p.slot = f.win
    }
    bump()
    onClose()
    toast(`${p.id} scheduled ${dayLabel(date).toLowerCase()} ${f.win}${f.r ? ` with ${f.r}` : ''}`)
  }
  return (
    <Modal title={`Schedule ${p.id}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save schedule</Button></>}>
      <p className="mb-3 text-sm text-muted">{p.mer} · {plural(p.pk, 'package')} · {p.wt} kg {p.cargo}</p>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Date">
          <select className={inputCls} value={f.day} onChange={set('day')}>{DAY_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </Field>
        <Field label="Time window">
          <select className={inputCls} value={f.win} onChange={set('win')}>
            {PKWIN.map((w) => <option key={w} value={w} disabled={winPassed(day0(f.day), w)}>{w}{winPassed(day0(f.day), w) ? ' · ended' : ''}</option>)}
          </select>
        </Field>
        <Field label="Crew">
          <select className={inputCls} value={f.r} onChange={set('r')}>
            <option value="">Assign later</option>
            {RIDERS[p.stn].map((r) => <option key={r} value={r}>{r} ({plural(crewLoad(r, p.stn), 'pickup')})</option>)}
          </select>
        </Field>
        <Field label="Vehicle">
          <select className={inputCls} value={f.v} disabled={!f.r} onChange={set('v')}>
            <option value="">Crew’s own vehicle</option>
            <VehicleOptions stn={p.stn} wt={p.wt} r={f.r} />
          </select>
        </Field>
      </div>
      <p className="text-[13.5px] text-muted">Vehicles too small for {p.wt} kg or belonging to another rider cannot be chosen. A crew can be sent only after the merchant confirms the packages are packed and labelled.</p>
      {err && <p className="mt-2 font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

export function FailModal({ p, onClose }) {
  const toast = useToast()
  const opts = nxOptions()
  const [f, setF] = useState({ why: PKFR[0], nx: opts.includes(PKNX[2]) ? PKNX[2] : opts[0], evd: EVIDENCE })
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
        <select className={inputCls} value={f.nx} onChange={(e) => setF({ ...f, nx: e.target.value })}>{opts.map((x) => <option key={x}>{x}</option>)}</select>
      </Field>
      <fieldset className="rounded-lg border-[1.5px] border-line px-3 py-2">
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

// Reject (not yet approved) or cancel an open request. A bulk-run member leaves its run.
export function CancelModal({ p, onClose }) {
  const toast = useToast()
  const [why, setWhy] = useState(PKCANCEL[0])
  const verb = p.ap ? 'Cancel' : 'Reject'
  const save = () => {
    const b = p.bulk && BULK_RUNS.find((x) => x.id === p.bulk)
    if (b) b.ids = b.ids.filter((id) => id !== p.id)
    Object.assign(p, { st: 'Cancelled', why, r: '', v: '', bulk: '', ct: Date.now() })
    bump()
    onClose()
    toast(`${p.id} ${p.ap ? 'cancelled' : 'rejected'}: ${why}`)
  }
  return (
    <Modal title={`${verb} ${p.id}`} onClose={onClose} footer={<><Button onClick={onClose}>Keep request</Button><Button variant="red" onClick={save}>{verb} request</Button></>}>
      <p className="mb-3 text-sm text-muted">{p.mer} · {plural(p.pk, 'package')}{p.bulk ? ` · leaves bulk run ${p.bulk}` : ''}</p>
      <Field label="Reason">
        <select className={inputCls} value={why} onChange={(e) => setWhy(e.target.value)}>{PKCANCEL.map((x) => <option key={x}>{x}</option>)}</select>
      </Field>
    </Modal>
  )
}

// Shared row action state for pages that open Schedule / Fail / Cancel dialogs.
export function usePickupDialogs() {
  const [dlg, setDlg] = useState(null)
  const toast = useToast()
  const openSchedule = (p) =>
    p.bulk
      ? toast(`${p.id} is in bulk run ${p.bulk}. Assign it in Bulk pickup.`, true)
      : MERCHANT.hold[p.mer] && p.st === 'Requested'
        ? toast(`${p.mer} is on hold. Release the merchant first.`, true)
        : setDlg({ k: 'sch', p })
  const openFail = (p) => setDlg({ k: 'fail', p })
  const openCancel = (p) => setDlg({ k: 'cxl', p })
  const close = () => setDlg(null)
  const modal = dlg && { sch: <ScheduleModal p={dlg.p} onClose={close} />, fail: <FailModal p={dlg.p} onClose={close} />, cxl: <CancelModal p={dlg.p} onClose={close} /> }[dlg.k]
  return { openSchedule, openFail, openCancel, modal }
}

// Merchant signature: draw with mouse, pen or finger. onChange gets a PNG data URL, or '' when cleared.
export function SignaturePad({ value, onChange, disabled }) {
  const ref = useRef(null)
  const drawing = useRef(false)
  useEffect(() => {
    const c = ref.current
    if (c && !value) c.getContext('2d').clearRect(0, 0, c.width, c.height)
  }, [value])
  const pos = (e) => {
    const r = ref.current.getBoundingClientRect()
    return [((e.clientX - r.left) * ref.current.width) / r.width, ((e.clientY - r.top) * ref.current.height) / r.height]
  }
  const down = (e) => {
    if (disabled) return
    drawing.current = true
    ref.current.setPointerCapture?.(e.pointerId)
    const ctx = ref.current.getContext('2d')
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#141414'
    ctx.beginPath()
    ctx.moveTo(...pos(e))
  }
  const move = (e) => {
    if (!drawing.current) return
    const ctx = ref.current.getContext('2d')
    ctx.lineTo(...pos(e))
    ctx.stroke()
  }
  const up = () => {
    if (!drawing.current) return
    drawing.current = false
    onChange(ref.current.toDataURL('image/png'))
  }
  return (
    <div>
      <canvas
        ref={ref}
        width={480}
        height={140}
        aria-label="Merchant signature"
        className={`block h-[140px] w-full touch-none rounded-lg border-[1.5px] border-dashed border-line bg-white ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-crosshair'}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
      />
      <div className="mt-1 flex items-center justify-between text-[13px] text-muted">
        <span>{value ? 'Signature captured' : 'Merchant signs here'}</span>
        {!disabled && value && <button type="button" className="font-semibold text-info hover:underline" onClick={() => onChange('')}>Clear</button>}
      </div>
    </div>
  )
}
