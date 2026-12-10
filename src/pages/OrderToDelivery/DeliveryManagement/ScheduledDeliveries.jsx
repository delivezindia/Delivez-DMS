// Scheduled deliveries: customer slots, B2B appointments and re-attempts, grouped by date and slot.
import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { SLOTS } from '@/data/network.js'
import { Badge, Button, Card, Empty, Field, Modal, PageHead, StatusBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, plural } from '@/utils/format.js'
import { DAY_NAMES, isTerminal, maskPh, reschedule, slotIssue } from './services/lifecycle.js'
import { slotsOf } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import { ServiceChips, ShipLink } from './components/parts.jsx'

export default function ScheduledDeliveries({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({ slot: SLOTS[0], day: 1 })
  const now = Date.now()

  const L = orders
    .filter((o) => !isTerminal(o) && (o.slot || ['Scheduled slot', 'Appointment'].includes(o.opt)))
    .sort((a, b) => a.sla - b.sla)
  const groups = {}
  L.forEach((o) => (groups[`${fD(o.sla)} · ${o.slot || 'Any time'}`] ??= []).push(o))
  const overdue = L.filter((o) => o.sla < now).length

  const opts = dlg ? slotsOf(dlg.stn) : SLOTS
  const issue = dlg ? slotIssue(dlg, +f.day, f.slot) : ''
  const save = () => {
    const err = reschedule(dlg, +f.day, f.slot)
    if (err) return toast(err, true)
    toast(`${dlg.awb || dlg.id} rescheduled to ${DAY_NAMES[+f.day]} ${f.slot}`)
    setDlg(null)
  }

  return (
    <>
      <PageHead title={`${L.length} scheduled ${L.length === 1 ? 'delivery' : 'deliveries'}`} sub={`Customer-chosen slots, B2B appointments and re-attempts booked after a failed delivery, grouped by date and slot.${overdue ? ` ${overdue} past their slot.` : ''}`} />
      {Object.keys(groups).length ? (
        Object.entries(groups).map(([g, os]) => {
          const late = os[0].sla < now
          return (
            <Card key={g} title={g} action={late && <Badge tone="r">Slot passed</Badge>}>
              <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">{plural(os.length, 'shipment')}{late ? ' · not delivered in the booked slot: reschedule or raise an exception' : ''}</p>
              <Table cols={['Shipment', 'Customer', 'Service', 'Station', 'Status', '']}>
                {os.map((o) => (
                  <tr key={o.id}>
                    <Td><ShipLink o={o} /></Td>
                    <Td>{o.cust}<br /><small className="text-muted">{maskPh(o.phone)}</small></Td>
                    <Td><ServiceChips o={o} /></Td>
                    <Td>{STATIONS[o.stn].name}</Td>
                    <Td><StatusBadge st={o.st} /></Td>
                    <Td>{!readOnly && <Button small onClick={() => { setF({ slot: slotsOf(o.stn).includes(o.slot) ? o.slot : SLOTS[0], day: 1 }); setDlg(o) }}>Reschedule</Button>}</Td>
                  </tr>
                ))}
              </Table>
            </Card>
          )
        })
      ) : (
        <Empty>No scheduled deliveries in this scope</Empty>
      )}
      {dlg && (
        <Modal
          title={`Reschedule ${dlg.awb || dlg.id}`}
          onClose={() => setDlg(null)}
          footer={
            <>
              <Button onClick={() => setDlg(null)}>Cancel</Button>
              <Button variant="primary" disabled={!!issue} onClick={save}>Save</Button>
            </>
          }
        >
          <Field label="Day">
            <select className={inputCls} value={f.day} onChange={(e) => setF({ ...f, day: +e.target.value })}>
              {DAY_NAMES.map((d, i) => <option key={d} value={i}>{d[0].toUpperCase() + d.slice(1)}</option>)}
            </select>
          </Field>
          <Field label="New slot">
            <select className={inputCls} value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}>{opts.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          {issue && <p className="font-semibold text-accent">{issue}</p>}
          <p className="mt-1 text-[13.5px] text-muted">Slot capacity, closed slots and blackouts come from Slot management.</p>
        </Modal>
      )}
    </>
  )
}
