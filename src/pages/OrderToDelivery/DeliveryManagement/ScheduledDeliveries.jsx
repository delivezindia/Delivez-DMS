// Scheduled deliveries: customer slots, B2B appointments and re-attempts, grouped by date and slot.
import { USE_API } from '@/config/env.js'
import { LiveScheduledDeliveries } from './components/LiveSchedule.jsx'
import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { HOUR, SLOTS } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, Modal, PageHead, StatusBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, plural } from '@/utils/format.js'
import { log } from './services/lifecycle.js'
import { ShipLink } from './components/parts.jsx'

const DAYS = ['Today', 'Tomorrow', 'Day after']

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function ScheduledDeliveries(props) {
  return USE_API ? <LiveScheduledDeliveries {...props} /> : <SampleScheduledDeliveries {...props} />
}

function SampleScheduledDeliveries({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({ slot: SLOTS[0], day: 0 })

  const L = orders.filter((o) => !['DEL', 'RTO'].includes(o.st) && (o.slot || ['Scheduled slot', 'Appointment'].includes(o.opt))).sort((a, b) => a.sla - b.sla)
  const groups = {}
  L.forEach((o) => (groups[`${fD(o.sla)} · ${o.slot || 'Any time'}`] ??= []).push(o))

  const open = (o) => { setF({ slot: SLOTS.includes(o.slot) ? o.slot : SLOTS[0], day: 0 }); setDlg(o) }
  const save = () => {
    const o = dlg
    const d0 = new Date()
    d0.setHours(0, 0, 0, 0)
    o.slot = f.slot
    o.sla = d0.getTime() + f.day * 24 * HOUR + (+f.slot.slice(0, 2) + 3) * HOUR
    log(o, `${STATIONS[o.stn].name}, ${STATIONS[o.stn].cn}`, `Rescheduled to ${DAYS[f.day].toLowerCase()} ${f.slot}`)
    bump()
    setDlg(null)
    toast('Rescheduled')
  }

  return (
    <>
      <PageHead title={`${L.length} scheduled deliveries`} sub="Customer-chosen slots, B2B appointments and re-attempts booked after a failed delivery, grouped by date and slot." />
      {L.length ? (
        Object.entries(groups).map(([g, os]) => (
          <Card key={g} title={g}>
            <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">{plural(os.length, 'shipment')}</p>
            <Table cols={['Shipment', 'Customer', 'Service', 'Station', 'Status', '']}>
              {os.map((o) => (
                <tr key={o.id}>
                  <Td className="w-[18%]"><ShipLink o={o} /></Td>
                  <Td className="w-[24%]">{o.cust}<br /><small className="text-muted">{o.phone}</small></Td>
                  <Td className="w-[18%]">{o.opt}</Td>
                  <Td className="w-[20%]">{STATIONS[o.stn]?.name ?? o.stn}</Td>
                  <Td className="w-[12%]"><StatusBadge st={o.st} /></Td>
                  <Td className="text-right">{!readOnly && <Button small onClick={() => open(o)}>Reschedule</Button>}</Td>
                </tr>
              ))}
            </Table>
          </Card>
        ))
      ) : (
        <Empty>No scheduled deliveries in this scope</Empty>
      )}
      {dlg && (
        <Modal title={`Reschedule ${dlg.awb || dlg.id}`} onClose={() => setDlg(null)} footer={<Button variant="primary" onClick={save}>Save</Button>}>
          <Field label="New slot">
            <select className={inputCls} value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}>{SLOTS.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          <Field label="Day">
            <select className={inputCls} value={f.day} onChange={(e) => setF({ ...f, day: +e.target.value })}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
          </Field>
        </Modal>
      )}
    </>
  )
}
