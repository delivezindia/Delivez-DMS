// Row actions for a delivery record (All deliveries menu and the detail page header) and their dialogs.
// Same items, dialogs and toasts as the artifact's dlActs / dlModal.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HOUR, NDR_REASONS, NETWORK, ST } from '@/data/network.js'
import { gm, gt } from '@/data/hub.js'
import { allocate1, failAttempt, setSt, stnName } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { CX_UI, tkNew } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'
import { EX_UI } from '@/pages/OrderToDelivery/ExceptionsNdr/services/exceptions.js'
import { createRev } from '@/pages/OrderToDelivery/ReturnsRto/services/returns.js'
import { slotClosed, slotsOf } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import { Button, Field, Modal, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import * as L from '../services/lifecycle.js'
import { DETAIL } from './parts.jsx'
let oIn = () => {}
let oOut = () => {}
// Loaded lazily: integrations.js and the lifecycle services import each other.
import('@/pages/System/Integrations/services/integrations.js').then((m) => {
  oIn = m.oIn
  oOut = m.oOut
})
import { bump } from '@/data/store.js'

const ANY = ['DS', 'OFD', 'NDR']
// Items that only look or navigate; a read-only role sees just these (the artifact's view-role list).
const LOOK = ['view', 'label', 'track']
// [key, label] for one record. A read-only role does not see the items that change the record.
export function actionsFor(o, readOnly = false) {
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
  ].filter((a) => a[2] && (!readOnly || LOOK.includes(a[0])))
}

// Trip carrying the shipment (its bag's trip) and whether the warehouse has handed that trip over.
const tripOf = (o) => {
  const m = o.mf && gm(o.mf)
  return m && m.trip ? gt(m.trip) : null
}
const prePick = (o) => ['NEW', 'RTD'].includes(o.st) || (o.st === 'MAN' && !(tripOf(o) && tripOf(o).hov?.ok))
// Cancellation as OMS would send it: before pickup the shipment is cancelled, after pickup it is intercepted
// and returned to origin. Returns [message, ok].
export function omsCancel(o) {
  if (o.st === 'CXL') return ['Already cancelled', false]
  if (o.st === 'DEL') return ['Rejected · already delivered, raise a return request instead', false]
  if (o.st === 'RTO') return ['Already returning to origin', true]
  const offBag = () => {
    const m = o.mf && gm(o.mf)
    if (m) {
      m.ids = m.ids.filter((i) => i !== o.id)
      m.wt = +(m.wt - o.wt).toFixed(1)
    }
  }
  if (prePick(o)) {
    if (o.mf) {
      offBag()
      o.mf = ''
    }
    const v = o.awb ? ` · AWB ${o.awb} voided` : ''
    setSt(o, 'CXL', 'Delivez OMS', `Cancelled by OMS before pickup${v}`)
    o.cls = Date.now()
    bump()
    return [`Cancelled before pickup${v}`, true]
  }
  o.icp = Date.now()
  if (o.st === 'MAN' && o.mf) offBag()
  const where = o.st === 'OFD' ? `rider ${o.rider} told not to deliver, bringing it back` : o.st === 'MAN' ? 'offloaded from vehicle at the warehouse' : o.st === 'LH' ? 'intercept raised with destination hub' : `held at ${STATIONS[o.stn].name}`
  setSt(o, 'RTO', o.st === 'MAN' ? FCS[o.fc].name : stnName(o.stn), `OMS cancellation after pickup · intercept: ${where} · returning to ${FCS[o.fc].name}`)
  bump()
  return [`Intercept started · ${where}`, true]
}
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
    // As in the artifact, Track and Intercept open their screen with this shipment already entered.
    if (k === 'track') { CX_UI.t = o.awb || o.id; return navigate('/customer-experience/unified-tracking') }
    if (k === 'icp') { EX_UI.icq = o.awb || o.id; return navigate('/exceptions-ndr/shipment-interception') }
    if (k === 'ret') {
      if (readOnly) return toast('Not allowed for this role', true)
      const had = NETWORK.returns.find((r) => r.ord === o.id)
      if (had) return toast(`Return already raised · ${had.id}`, true)
      const r = createRev(o, 'Return', 'Return initiated by operations')
      return toast(`Return ${r.id} created · pickup scheduled`)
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
          // Every change is listed in one history entry, in the artifact's words.
          const ch = []
          const txt = [['altPhone', 'Alternate phone'], ['landmark', 'Landmark'], ['instr', 'Delivery instructions']]
          txt.forEach(([key, l]) => {
            const v = f[key].trim()
            if (v !== (o[key] || '')) {
              ch.push(`${l} updated`)
              o[key] = v
            }
          })
          if (pre && f.slot !== (o.slot || '')) {
            ch.push(`Preferred slot → ${f.slot || 'any time'}`)
            o.slot = f.slot
          }
          if (o.st === 'NEW') {
            const wt = f.wt.trim()
            if (+wt && +wt !== o.wt) {
              ch.push(`Weight (kg) ${o.wt}→${wt}`)
              o.wt = +wt
            }
            const pcs = f.pcs.trim()
            if (+pcs && +pcs !== o.pcs) {
              ch.push(`Packages ${o.pcs}→${pcs}`)
              o.pcs = +pcs
            }
          }
          if (['NEW', 'RTD'].includes(o.st) && (f.ob === 'Yes') !== !!o.ob) {
            ch.push(`Open-box delivery → ${f.ob === 'Yes' ? 'yes' : 'no'}`)
            o.ob = f.ob === 'Yes'
          }
          if (ch.length) L.log(o, 'Delivez DMS', `Edited by ${who}: ${ch.join(', ')}`)
          bump()
          close()
          toast(ch.length ? `Saved · ${ch.length} change(s) logged` : 'No changes')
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
      const riders = L.riderOpts(o).map((c) => [c.r, c.load, c.ok ? 'Qualified' : !c.av ? 'Vehicle or licence issue' : c.miss.length ? `Missing ${c.miss.map((x) => L.SKN[x]).join(', ')}` : 'At drop or COD cap'])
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
                      const prev = o.rider
                      if (o.st === 'OFD' && o.drs) {
                        const d = NETWORK.drs.find((x) => x.id === o.drs)
                        if (d) d.ids = d.ids.filter((i) => i !== o.id)
                        setSt(o, 'DS', stnName(o.stn), `Taken off ${prev}'s run for reassignment`)
                      }
                      if (o.st === 'NDR') setSt(o, 'DS', stnName(o.stn), 'Back on bay for reassignment')
                      allocate1(o, r)
                      close()
                      toast(`${o.awb} ${prev ? 'reassigned' : 'assigned'} to ${r}`)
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
          o.sla = day + +s.slice(6, 8) * HOUR
          if (['OFD', 'NDR'].includes(o.st)) {
            if (o.drs && o.st === 'OFD') {
              const d = NETWORK.drs.find((x) => x.id === o.drs)
              if (d) d.ids = d.ids.filter((i) => i !== o.id)
            }
            setSt(o, 'DS', stnName(o.stn), what)
          } else L.log(o, 'Delivez DMS', what)
          oOut('Updated ETA', o.id, `Rescheduled ${f.date} ${s}`)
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
          const r = f.reason
          // At the station or out for delivery a delivery reason is a failed attempt; anything else puts the
          // shipment on hold and opens a support ticket.
          if (['OFD', 'DS'].includes(o.st) && NDR_REASONS.includes(r)) failAttempt(o, r)
          else {
            o.hold = Date.now()
            L.log(o, 'Delivez DMS', `Exception raised: ${r}`)
            tkNew(o, r, ['Package missing', 'Damaged at hub'].includes(r) ? 'P1' : 'P2', 'Operations')
          }
          bump()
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
      const pre = prePick(o)
      modal = (
        <Modal title="Cancel delivery" onClose={close} footer={foot('Confirm cancel', () => {
          const [res, ok] = omsCancel(o)
          oIn('Cancellation request', o.id, `${res} (raised in DMS)`, ok)
          bump()
          close()
          toast(res, !ok)
        }, 'red')}>
          {cap}
          <p>{pre ? 'Not picked up yet: the shipment is cancelled and its AWB voided.' : 'Already picked up: cancelling starts an intercept and return to origin. The shipment is not deleted.'}</p>
        </Modal>
      )
    }
  }
  return { run, modal }
}
