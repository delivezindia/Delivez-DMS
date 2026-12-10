// Row actions for a delivery record (All deliveries menu and the detail page header) and their dialogs.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { NDR_REASONS, NETWORK, RIDERS, ST } from '@/data/network.js'
import { Button, Field, Modal, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { slotsOf } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import * as L from '../services/lifecycle.js'
import { DETAIL } from './parts.jsx'
import { bump } from '@/data/store.js'

const ANY = ['DS', 'OFD', 'NDR']
const VIEW_ONLY = ['view', 'label', 'track']
// [key, label] for one record. A read-only role only gets the actions that change nothing.
export function actionsFor(o, readOnly = false) {
  const open = !L.isTerminal(o)
  return [
    ['view', 'View', true],
    ['edit', 'Edit permitted fields', open],
    ['assign', o.rider ? 'Reassign' : 'Assign', ANY.includes(o.st) && !L.blockOf(o)],
    ['release', 'Release hold', !!(o.hold || o.blk) && open],
    ['label', 'Print label', !!o.awb],
    ['track', 'Track', true],
    ['note', 'Add note', true],
    ['resched', 'Reschedule', ['DS', 'NDR', 'OFD', 'INB', 'LH', 'MAN', 'RTD', 'HOLD'].includes(o.st)],
    ['icp', 'Intercept', ['LH', 'INB', 'DS', 'OFD', 'HOLD', 'NDR', 'MAN'].includes(o.st)],
    ['exc', 'Raise exception', open],
    ['cancel', 'Cancel', open],
    ['ret', 'Initiate return', o.st === 'DEL' && !NETWORK.returns.some((r) => r.ord === o.id)],
  ].filter((a) => a[2] && (!readOnly || VIEW_ONLY.includes(a[0])))
}

const nextReturnId = () => `RV${1 + Math.max(120, ...NETWORK.returns.map((r) => +String(r.id).replace(/\D/g, '') || 0))}`
const editErr = (f, st) => {
  if (f.altPhone && !L.phoneOk(f.altPhone)) return 'Alternate phone must be a 10-digit Indian number'
  if (st === 'NEW') {
    if (!(Number.isFinite(+f.wt) && +f.wt > 0)) return 'Weight must be a number above 0'
    if (!(Number.isInteger(+f.pcs) && +f.pcs >= 1)) return 'Packages must be a whole number of 1 or more'
  }
  return ''
}

export function useRecordActions({ readOnly }) {
  const [dlg, setDlg] = useState(null) // { k, o }
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  const toast = useToast()
  const navigate = useNavigate()
  const { user } = useAuth()
  const who = user?.roleLabel ?? 'Ops user'

  const run = (k, o) => {
    if (k === 'view') return navigate(DETAIL(o))
    if (k === 'label') return navigate(`/delivery-management/labels-and-documents?doc=label&id=${o.id}`)
    if (k === 'track') return navigate('/customer-experience/unified-tracking')
    if (readOnly) return toast(`${who} has read-only access to deliveries`, true)
    if (k === 'icp') return navigate('/exceptions-ndr/shipment-interception')
    if (k === 'ret') {
      const id = nextReturnId()
      NETWORK.returns.push({ id, type: 'Return', ord: o.id, awb: o.awb, stn: o.stn, fc: o.fc, ch: o.ch, cust: o.cust, st: 'Pickup scheduled', t: Date.now() })
      L.log(o, 'Delivez OMS', `Return ${id} created · reverse pickup scheduled`)
      bump()
      return toast(`Return ${id} created · pickup scheduled`)
    }
    if (k === 'release') {
      L.releaseHold(o, who)
      return toast(`${o.awb || o.id}: hold released`)
    }
    setErr('')
    setF(
      k === 'edit'
        ? { altPhone: o.altPhone ?? '', landmark: o.landmark ?? '', instr: o.instr ?? '', slot: o.slot ?? '', wt: o.wt, pcs: o.pcs, ob: o.ob ? 'Yes' : 'No' }
        : k === 'resched'
          ? { day: 1, slot: slotsOf(o.stn).includes(o.slot) ? o.slot : slotsOf(o.stn)[0] }
          : k === 'exc'
            ? { reason: NDR_REASONS[0] }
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
    const set = (key) => (e) => {
      setF({ ...f, [key]: e.target.value })
      setErr('')
    }
    const foot = (label, onOk, disabled = false) => (
      <>
        <Button onClick={close}>Cancel</Button>
        <Button variant="primary" disabled={disabled} onClick={onOk}>{label}</Button>
      </>
    )

    if (k === 'edit') {
      const pre = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'NDR'].includes(o.st)
      const slotOpts = [...new Set([...(o.slot ? [o.slot] : []), ...slotsOf(o.stn)])]
      modal = (
        <Modal title="Edit permitted fields" onClose={close} footer={foot('Save', () => {
          const e = editErr(f, o.st)
          if (e) return setErr(e)
          const patch = { altPhone: f.altPhone.trim(), landmark: f.landmark.trim(), instr: f.instr.trim() }
          if (pre) patch.slot = f.slot
          if (o.st === 'NEW') Object.assign(patch, { wt: f.wt, pcs: f.pcs })
          if (['NEW', 'RTD'].includes(o.st)) patch.ob = f.ob
          const n = L.editFields(o, patch, who)
          close()
          toast(n ? `Saved · ${n} change${n === 1 ? '' : 's'} logged` : 'No changes')
        })}>
          {cap}
          <Field label="Alternate phone"><input className={inputCls} value={f.altPhone} onChange={set('altPhone')} placeholder="+91 …" /></Field>
          <Field label="Landmark"><input className={inputCls} value={f.landmark} onChange={set('landmark')} /></Field>
          <Field label="Delivery instructions"><input className={inputCls} value={f.instr} onChange={set('instr')} /></Field>
          {pre && (
            <Field label="Preferred slot">
              <select className={inputCls} value={f.slot} onChange={set('slot')}>
                <option value="">Any time</option>
                {slotOpts.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          )}
          {o.st === 'NEW' && (
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Weight (kg)"><input className={inputCls} type="number" min="0.1" step="0.1" value={f.wt} onChange={set('wt')} /></Field>
              <Field label="Packages"><input className={inputCls} type="number" min="1" step="1" value={f.pcs} onChange={set('pcs')} /></Field>
            </div>
          )}
          {['NEW', 'RTD'].includes(o.st) && (
            <Field label="Open-box delivery">
              <select className={inputCls} value={f.ob} onChange={set('ob')}><option>No</option><option>Yes</option></select>
            </Field>
          )}
          {err && <p className="mb-2 font-semibold text-accent">{err}</p>}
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
                <Td className={status === 'Qualified' ? '' : 'text-accent'}>{status}</Td>
                <Td>
                  {o.rider === r ? (
                    <small className="text-muted">Current</small>
                  ) : (
                    <Button small variant={status === 'Qualified' ? 'primary' : 'default'} onClick={() => {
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
          if (!f.text?.trim()) return setErr('Write a note first')
          L.addNote(o, f.text.trim(), who)
          close()
          toast('Note added')
        })}>
          {cap}
          <textarea className={`${inputCls} min-h-24 py-2`} placeholder="Visible to operations and in the shipment history" value={f.text ?? ''} onChange={set('text')} autoFocus />
          {err && <p className="mt-1.5 font-semibold text-accent">{err}</p>}
          {o.notes.length > 0 && (
            <ul className="mt-3 text-sm">
              {o.notes.map((n, i) => <li key={i} className="border-b border-line py-1.5">{n.text}<br /><small className="text-muted">{n.who} · {fT(n.t)}</small></li>)}
            </ul>
          )}
        </Modal>
      )
    } else if (k === 'resched') {
      const issue = L.slotIssue(o, +f.day, f.slot)
      modal = (
        <Modal title="Reschedule" onClose={close} footer={foot('Reschedule', () => {
          const e = L.reschedule(o, +f.day, f.slot)
          if (e) return setErr(e)
          close()
          toast(`Rescheduled to ${L.DAY_NAMES[+f.day]} ${f.slot}`)
        }, !!issue)}>
          {cap}
          <Field label="Day">
            <select className={inputCls} value={f.day} onChange={set('day')}>
              {L.DAY_NAMES.map((d, i) => <option key={d} value={i}>{d[0].toUpperCase() + d.slice(1)}</option>)}
            </select>
          </Field>
          <Field label="Slot">
            <select className={inputCls} value={f.slot} onChange={set('slot')}>{slotsOf(o.stn).map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          {(issue || err) && <p className="font-semibold text-accent">{issue || err}</p>}
          <p className="mt-1 text-[13.5px] text-muted">Slot capacity, closed slots and blackouts come from Slot management.</p>
        </Modal>
      )
    } else if (k === 'exc') {
      modal = (
        <Modal title="Raise exception" onClose={close} footer={foot('Raise', () => {
          const r = L.raiseException(o, f.reason)
          close()
          toast(`${f.reason}: ${r}`)
        })}>
          {cap}
          <Field label="Exception">
            <select className={inputCls} value={f.reason} onChange={set('reason')}>
              {[...NDR_REASONS, 'Damaged at hub', 'Package missing', 'Address issue', 'Customer dispute'].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <p className="text-[13.5px] text-muted">
            {o.st === 'OFD'
              ? `Out for delivery: recorded as failed attempt ${o.att + 1} of ${L.MAX_ATT}${o.att + 1 >= L.MAX_ATT ? ', which returns the shipment to origin' : ''}.`
              : 'Not out for delivery: the shipment is put on hold and a ticket opened. It cannot move on until the hold is released.'}
          </p>
        </Modal>
      )
    } else if (k === 'cancel') {
      const pre = L.atOrigin(o)
      modal = (
        <Modal title="Cancel delivery" onClose={close} footer={foot('Confirm cancel', () => {
          const r = L.cancelDelivery(o)
          close()
          toast(r)
        })}>
          {cap}
          <p>{pre ? 'Still at the origin warehouse: the shipment is cancelled and its AWB voided.' : 'Already dispatched: cancelling starts an intercept and return to origin. The shipment is not deleted.'}</p>
        </Modal>
      )
    }
  }
  return { run, modal }
}
