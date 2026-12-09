// Row actions for a delivery record (All deliveries menu and the detail page header) and their dialogs.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { NDR_REASONS, NETWORK, RIDERS, SLOTS, ST } from '@/data/network.js'
import { Button, Field, Modal, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import * as L from '../services/lifecycle.js'
import { DETAIL } from './parts.jsx'
import { bump } from '@/data/store.js'

const ANY = ['DS', 'OFD', 'NDR']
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
    if (k === 'icp') return navigate('/exceptions-ndr/shipment-interception')
    if (readOnly && k !== 'note') return toast(`${who} cannot change deliveries`, true)
    if (k === 'ret') {
      const id = `RV${130 + NETWORK.returns.length}`
      NETWORK.returns.push({ id, type: 'Return', ord: o.id, awb: o.awb, stn: o.stn, fc: o.fc, ch: o.ch, cust: o.cust, st: 'Pickup scheduled', t: Date.now() })
      L.log(o, 'Delivez OMS', `Return ${id} created · reverse pickup scheduled`)
      bump()
      return toast(`Return ${id} created · pickup scheduled`)
    }
    setErr('')
    setF(
      k === 'edit'
        ? { altPhone: o.altPhone ?? '', landmark: o.landmark ?? '', instr: o.instr ?? '', slot: o.slot ?? '', wt: o.wt, pcs: o.pcs, ob: o.ob ? 'Yes' : 'No' }
        : k === 'resched'
          ? { day: 1, slot: SLOTS[0] }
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
    const set = (key) => (e) => setF({ ...f, [key]: e.target.value })
    const foot = (label, onOk) => (
      <>
        <Button onClick={close}>Cancel</Button>
        <Button variant="primary" onClick={onOk}>{label}</Button>
      </>
    )

    if (k === 'edit') {
      const pre = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'NDR'].includes(o.st)
      modal = (
        <Modal title="Edit permitted fields" onClose={close} footer={foot('Save', () => {
          const patch = { altPhone: f.altPhone, landmark: f.landmark, instr: f.instr }
          if (pre) patch.slot = f.slot
          if (o.st === 'NEW') Object.assign(patch, { wt: f.wt, pcs: f.pcs })
          if (['NEW', 'RTD'].includes(o.st)) patch.ob = f.ob
          const n = L.editFields(o, patch, who)
          close()
          toast(n ? `Saved · ${n} change${n === 1 ? '' : 's'} logged` : 'No changes')
        })}>
          {cap}
          <Field label="Alternate phone"><input className={inputCls} value={f.altPhone} onChange={set('altPhone')} /></Field>
          <Field label="Landmark"><input className={inputCls} value={f.landmark} onChange={set('landmark')} /></Field>
          <Field label="Delivery instructions"><input className={inputCls} value={f.instr} onChange={set('instr')} /></Field>
          {pre && (
            <Field label="Preferred slot">
              <select className={inputCls} value={f.slot} onChange={set('slot')}>
                <option value="">Any time</option>
                {SLOTS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          )}
          {o.st === 'NEW' && (
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Weight (kg)"><input className={inputCls} value={f.wt} onChange={set('wt')} /></Field>
              <Field label="Packages"><input className={inputCls} value={f.pcs} onChange={set('pcs')} /></Field>
            </div>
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
      const riders = riderRows(o)
      modal = (
        <Modal title={o.rider ? 'Reassign rider' : 'Assign rider'} onClose={close}>
          {cap}
          <Table cols={['Rider', 'On run#', 'Status', '']}>
            {riders.map(([r, load, status]) => (
              <tr key={r}>
                <Td><b>{r}</b></Td>
                <Td num>{load}</Td>
                <Td>{status}</Td>
                <Td>
                  {o.rider === r ? (
                    <small className="text-muted">Current</small>
                  ) : (
                    <Button small variant={status === 'Qualified' ? 'primary' : 'default'} onClick={() => {
                      const was = o.rider
                      L.assignRider(o, r)
                      close()
                      toast(`${o.awb} ${was ? 'reassigned' : 'assigned'} to ${r}`)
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
      modal = (
        <Modal title="Reschedule" onClose={close} footer={foot('Reschedule', () => {
          L.reschedule(o, +f.day, f.slot)
          close()
          toast(`Rescheduled to ${['today', 'tomorrow', 'day after'][+f.day]} ${f.slot}`)
        })}>
          {cap}
          <Field label="Day">
            <select className={inputCls} value={f.day} onChange={set('day')}>
              <option value={0}>Today</option><option value={1}>Tomorrow</option><option value={2}>Day after</option>
            </select>
          </Field>
          <Field label="Slot">
            <select className={inputCls} value={f.slot} onChange={set('slot')}>{SLOTS.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
        </Modal>
      )
    } else if (k === 'exc') {
      modal = (
        <Modal title="Raise exception" onClose={close} footer={foot('Raise', () => {
          L.raiseException(o, f.reason)
          close()
          toast(`Exception raised: ${f.reason}`)
        })}>
          {cap}
          <Field label="Exception">
            <select className={inputCls} value={f.reason} onChange={set('reason')}>
              {[...NDR_REASONS, 'Damaged at hub', 'Package missing', 'Address issue', 'Customer dispute'].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <p className="text-[13.5px] text-muted">Out for delivery or waiting at the station: recorded as a failed attempt. Elsewhere: the shipment is put on hold and a ticket opened.</p>
        </Modal>
      )
    } else if (k === 'cancel') {
      const pre = ['NEW', 'RTD'].includes(o.st)
      modal = (
        <Modal title="Cancel delivery" onClose={close} footer={foot('Confirm cancel', () => {
          const r = L.cancelDelivery(o)
          close()
          toast(r)
        })}>
          {cap}
          <p>{pre ? 'Not picked up yet: the shipment is cancelled and its AWB voided.' : 'Already picked up: cancelling starts an intercept and return to origin. The shipment is not deleted.'}</p>
        </Modal>
      )
    }
  }
  return { run, modal }
}

function riderRows(o) {
  return RIDERS[o.stn].map((r, i) => {
    const load = L.riderLoad(o.stn, r)
    const status = i === 2 && (o.ob || o.qc) ? `Missing ${o.ob ? 'Open box' : 'Doorstep QC'}` : load >= 18 ? 'At drop or COD cap' : 'Qualified'
    return [r, load, status]
  })
}
