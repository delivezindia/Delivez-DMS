// Row actions for a delivery record (All deliveries menu and the detail page header) and their dialogs.
// Same items, dialogs and toasts as the artifact's dlActs / dlModal.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { STATIONS } from '@/config/scope.js'
import { HOUR, NDR_REASONS, NETWORK, RIDERS, ST } from '@/data/network.js'
import { slotClosed, slotsOf } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import { Button, Field, Modal, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import * as L from '../services/lifecycle.js'
import { DETAIL } from './parts.jsx'
import { bump } from '@/data/store.js'

const ANY = ['DS', 'OFD', 'NDR']
// [key, label] for one record. Every role sees the same menu; changes are refused for read-only roles.
export function actionsFor(o) {
  const open = !L.isTerminal(o)
  return [
    ['view', 'View', true],
    ['edit', 'Edit permitted fields', open],
    ['assign', o.rider ? 'Reassign' : 'Assign', ANY.includes(o.st)],
    ['label', 'Print label', !!o.awb],
    ['track', 'Track', true],
    ['note', 'Add note', true],
    ['resched', 'Reschedule', ['DS', 'NDR', 'OFD', 'INB', 'LH', 'MAN', 'RTD'].includes(o.st)],
    ['icp', 'Intercept', ['LH', 'INB', 'DS', 'OFD', 'HOLD', 'NDR', 'MAN'].includes(o.st)],
    ['exc', 'Raise exception', open],
    ['cancel', 'Cancel', open],
    ['ret', 'Initiate return', o.st === 'DEL' && !NETWORK.returns.some((r) => r.ord === o.id)],
  ].filter((a) => a[2])
}

const nextReturnId = () => `RV${1 + Math.max(120, ...NETWORK.returns.map((r) => +String(r.id).replace(/\D/g, '') || 0))}`
const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const EXC = [...NDR_REASONS, 'Damaged at hub', 'Package missing', 'Address issue', 'Customer dispute']

export function useRecordActions({ readOnly }) {
  const [dlg, setDlg] = useState(null) // { k, o }
  const [f, setF] = useState({})
  const toast = useToast()
  const navigate = useNavigate()
  const { user } = useAuth()
  const who = user?.roleLabel ?? 'Ops user'

  const run = (k, o) => {
    if (k === 'view') return navigate(DETAIL(o))
    if (k === 'label') return navigate(`/delivery-management/labels-and-documents?doc=label&id=${o.id}`)
    if (k === 'track') return navigate('/customer-experience/unified-tracking')
    if (k === 'icp') return navigate('/exceptions-ndr/shipment-interception')
    if (k === 'ret') {
      if (readOnly) return toast('Not allowed for this role', true)
      const id = nextReturnId()
      NETWORK.returns.push({ id, type: 'Return', ord: o.id, awb: o.awb, stn: o.stn, fc: o.fc, ch: o.ch, cust: o.cust, st: 'Pickup scheduled', t: Date.now() })
      L.log(o, 'Delivez OMS', `Return ${id} created · reverse pickup scheduled`)
      bump()
      return toast(`Return ${id} created · pickup scheduled`)
    }
    if (readOnly) return toast(`${who} cannot change deliveries`, true)
    setF(
      k === 'edit'
        ? { altPhone: o.altPhone ?? '', landmark: o.landmark ?? '', instr: o.instr ?? '', slot: o.slot ?? '', wt: String(o.wt), pcs: String(o.pcs), ob: o.ob ? 'Yes' : 'No' }
        : k === 'resched'
          ? { date: ymd(day0() + 24 * HOUR), slot: slotsOf(o.stn)[0] }
          : k === 'exc'
            ? { reason: EXC[0] }
            : {},
    )
    setDlg({ k, o })
  }
  const close = () => setDlg(null)

  let modal = null
  if (dlg) {
    const { k, o } = dlg
    const cap = (
      <p className="mb-3 text-sm text-muted">
        <span className="font-mono">{o.awb || o.id}</span> · {o.cust} · {ST[o.st][0]}
      </p>
    )
    const set = (key) => (e) => setF({ ...f, [key]: e.target.value })
    const foot = (label, onOk, variant = 'primary') => <Button variant={variant} onClick={onOk}>{label}</Button>

    if (k === 'edit') {
      const pre = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'NDR'].includes(o.st)
      modal = (
        <Modal title="Edit permitted fields" onClose={close} footer={foot('Save', () => {
          const patch = { altPhone: f.altPhone.trim(), landmark: f.landmark.trim(), instr: f.instr.trim() }
          if (pre) patch.slot = f.slot
          // Blank or non-numeric weight / packages are ignored, as in the artifact.
          if (o.st === 'NEW') Object.assign(patch, { wt: +f.wt > 0 ? f.wt : o.wt, pcs: +f.pcs > 0 ? f.pcs : o.pcs })
          if (['NEW', 'RTD'].includes(o.st)) patch.ob = f.ob
          const n = L.editFields(o, patch, who)
          close()
          toast(n ? `Saved · ${n} change(s) logged` : 'No changes')
        })}>
          {cap}
          <Field label="Alternate phone"><input className={inputCls} value={f.altPhone} onChange={set('altPhone')} /></Field>
          <Field label="Landmark"><input className={inputCls} value={f.landmark} onChange={set('landmark')} /></Field>
          <Field label="Delivery instructions"><input className={inputCls} value={f.instr} onChange={set('instr')} /></Field>
          {pre && (
            <Field label="Preferred slot">
              <select className={inputCls} value={f.slot} onChange={set('slot')}>
                <option value="">Any time</option>
                {[...new Set([...slotsOf(o.stn), ...(o.slot ? [o.slot] : [])])].map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          )}
          {o.st === 'NEW' && (
            <>
              <Field label="Weight (kg)"><input className={inputCls} value={f.wt} onChange={set('wt')} /></Field>
              <Field label="Packages"><input className={inputCls} value={f.pcs} onChange={set('pcs')} /></Field>
            </>
          )}
          {['NEW', 'RTD'].includes(o.st) && (
            <Field label="Open-box delivery">
              <select className={inputCls} value={f.ob} onChange={set('ob')}><option>No</option><option>Yes</option></select>
            </Field>
          )}
          <p className="text-[13.5px] text-muted">Customer name, address, items, price and payment are owned by OMS: change them there, or use Address correction.</p>
        </Modal>
      )
    } else if (k === 'assign') {
      const riders = RIDERS[o.stn].map((r, i) => {
        const load = L.riderLoad(o.stn, r)
        const gap = L.riderSkillGap(o, i)
        return [r, load, gap || (load >= 18 ? 'At drop or COD cap' : 'Qualified')]
      })
      modal = (
        <Modal title={o.rider ? 'Reassign rider' : 'Assign rider'} onClose={close}>
          {cap}
          <Table cols={['Rider', 'On run#', 'Status', '']}>
            {riders.map(([r, load, status]) => (
              <tr key={r}>
                <Td><b>{r}</b></Td>
                <Td num>{load}</Td>
                <Td><small className={status === 'Qualified' ? 'text-ok' : ''}>{status}</small></Td>
                <Td>
                  {o.rider === r ? (
                    <small className="text-muted">Current</small>
                  ) : (
                    <Button small variant={status === 'Qualified' ? 'primary' : 'default'} title={status === 'Qualified' ? undefined : 'Override: not qualified'} onClick={() => {
                      const was = o.rider
                      const ok = L.assignRider(o, r)
                      if (ok && status !== 'Qualified') L.log(o, 'Delivez DMS', `Assignment override by ${who}: ${status}`)
                      close()
                      toast(ok ? `${o.awb} ${was ? 'reassigned' : 'assigned'} to ${r}` : `${o.awb} is on hold and cannot be assigned`, !ok)
                    }}>
                      {status === 'Qualified' ? 'Assign' : 'Override'}
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        </Modal>
      )
    } else if (k === 'note') {
      modal = (
        <Modal title="Add note" onClose={close} footer={foot('Add note', () => {
          if (!f.text?.trim()) return
          L.addNote(o, f.text.trim(), who)
          close()
          toast('Note added')
        })}>
          {cap}
          <Field label="Note"><textarea rows={3} className={`${inputCls} min-h-24 py-2`} placeholder="Visible to operations and in the shipment history" value={f.text ?? ''} onChange={set('text')} autoFocus /></Field>
          {o.notes.length > 0 && (
            <ul className="mt-1 text-sm">
              {o.notes.map((n, i) => <li key={i} className="py-1"><small className="text-muted">{fT(n.t)} · {n.who}</small> {n.text}</li>)}
            </ul>
          )}
        </Modal>
      )
    } else if (k === 'resched') {
      modal = (
        <Modal title="Reschedule" onClose={close} footer={foot('Reschedule', () => {
          const day = new Date(`${f.date}T00:00:00`).getTime()
          if (!Number.isFinite(day)) return toast('Pick a date', true)
          const s = f.slot
          if (slotClosed(o.stn, s, day)) return toast('That slot is closed or blacked out', true)
          const what = `Rescheduled to ${fD(day)} ${s}`
          o.slot = s
          o.sla = day + L.slotHours(s)[1] * HOUR
          if (['OFD', 'NDR'].includes(o.st)) {
            if (o.st === 'OFD') NETWORK.drs.forEach((d) => (d.ids = d.ids.filter((x) => x !== o.id)))
            o.st = 'DS'
            o.rider = ''
          }
          L.log(o, o.st === 'DS' ? STATIONS[o.stn].name : 'Delivez DMS', what)
          bump()
          close()
          toast(what)
        })}>
          {cap}
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Date"><input type="date" className={inputCls} value={f.date} min={ymd(day0())} onChange={set('date')} /></Field>
            <Field label="Slot">
              <select className={inputCls} value={f.slot} onChange={set('slot')}>{slotsOf(o.stn).map((s) => <option key={s}>{s}</option>)}</select>
            </Field>
          </div>
        </Modal>
      )
    } else if (k === 'exc') {
      modal = (
        <Modal title="Raise exception" onClose={close} footer={foot('Raise', () => {
          L.raiseException(o, f.reason)
          close()
          toast(`Exception raised: ${f.reason}`)
        }, 'red')}>
          {cap}
          <Field label="Exception">
            <select className={inputCls} value={f.reason} onChange={set('reason')}>
              {EXC.map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <p className="text-[13.5px] text-muted">Out for delivery or waiting at the station: recorded as a failed attempt. Elsewhere: the shipment is put on hold and a ticket opened.</p>
        </Modal>
      )
    } else if (k === 'cancel') {
      const pre = L.atOrigin(o)
      modal = (
        <Modal title="Cancel delivery" onClose={close} footer={foot('Confirm cancel', () => {
          const awb = o.awb
          const where = o.st === 'OFD' ? `rider ${o.rider} told not to deliver, bringing it back` : o.st === 'MAN' ? 'offloaded from vehicle at the warehouse' : o.st === 'LH' ? 'intercept raised with destination hub' : `held at ${STATIONS[o.stn].name}`
          L.cancelDelivery(o)
          close()
          toast(pre ? `Cancelled before pickup${awb ? ` · AWB ${awb} voided` : ''}` : `Intercept started · ${where}`)
        }, 'red')}>
          {cap}
          <p>{pre ? 'Not picked up yet: the shipment is cancelled and its AWB voided.' : 'Already picked up: cancelling starts an intercept and return to origin. The shipment is not deleted.'}</p>
        </Modal>
      )
    }
  }
  return { run, modal }
}
