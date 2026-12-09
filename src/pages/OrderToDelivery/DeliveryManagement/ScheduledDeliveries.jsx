import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { SLOTS } from '@/data/network.js'
import { Button, Card, Empty, Field, Modal, PageHead, StatusBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, plural } from '@/utils/format.js'
import { reschedule } from './services/lifecycle.js'
import { ServiceChips, ShipLink } from './components/parts.jsx'

export default function ScheduledDeliveries({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({ slot: SLOTS[0], day: 1 })

  const L = orders
    .filter((o) => !['DEL', 'RTO', 'CXL'].includes(o.st) && (o.slot || ['Scheduled slot', 'Appointment'].includes(o.opt)))
    .sort((a, b) => a.sla - b.sla)
  const groups = {}
  L.forEach((o) => (groups[`${fD(o.sla)} · ${o.slot || 'Any time'}`] ??= []).push(o))

  return (
    <>
      <PageHead title={`${L.length} scheduled deliveries`} sub="Customer-chosen slots, B2B appointments and re-attempts booked after a failed delivery, grouped by date and slot." />
      {Object.keys(groups).length ? (
        Object.entries(groups).map(([g, os]) => (
          <Card key={g} title={g}>
            <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">{plural(os.length, 'shipment')}</p>
            <Table cols={['Shipment', 'Customer', 'Service', 'Station', 'Status', '']}>
              {os.map((o) => (
                <tr key={o.id}>
                  <Td><ShipLink o={o} /></Td>
                  <Td>{o.cust}<br /><small className="text-muted">{o.phone}</small></Td>
                  <Td><ServiceChips o={o} /></Td>
                  <Td>{STATIONS[o.stn].name}</Td>
                  <Td><StatusBadge st={o.st} /></Td>
                  <Td>{!readOnly && <Button small onClick={() => { setF({ slot: SLOTS.includes(o.slot) ? o.slot : SLOTS[0], day: 1 }); setDlg(o) }}>Reschedule</Button>}</Td>
                </tr>
              ))}
            </Table>
          </Card>
        ))
      ) : (
        <Empty>No scheduled deliveries in this scope</Empty>
      )}
      {dlg && (
        <Modal
          title={`Reschedule ${dlg.awb || dlg.id}`}
          onClose={() => setDlg(null)}
          footer={<Button variant="primary" onClick={() => { reschedule(dlg, +f.day, f.slot); setDlg(null); toast('Rescheduled') }}>Save</Button>}
        >
          <Field label="New slot">
            <select className={inputCls} value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}>{SLOTS.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          <Field label="Day">
            <select className={inputCls} value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })}>
              <option value={0}>Today</option><option value={1}>Tomorrow</option><option value={2}>Day after</option>
            </select>
          </Field>
        </Modal>
      )}
    </>
  )
}
