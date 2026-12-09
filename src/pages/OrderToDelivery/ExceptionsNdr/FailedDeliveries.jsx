import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { CHN, OPTS, SLOTS_RE, ndrAddress, ndrPickup, ndrReattempt, ndrRto } from './services/exceptions.js'

export default function FailedDeliveries({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [dlg, setDlg] = useState(null) // { k: 're' | 'addr', o }
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  const L = orders.filter((o) => o.st === 'NDR')
  const close = () => { setDlg(null); setErr('') }
  const go = () => {
    const o = dlg.o
    if (dlg.k === 're') {
      ndrReattempt(o, f.day, f.slot)
      toast(`${o.awb} back in the station queue`)
    } else {
      const r = ndrAddress(o, f.addr, f.lm)
      if (r.err) return setErr(r.err)
      toast('Address updated')
    }
    close()
  }

  return (
    <>
      <PageHead title={`${L.length} undelivered shipments need a decision`} sub={`Non-delivery reports from riders. Apply the customer's choice: re-attempt in a slot, collect from the station, correct the address, or return to origin. ${RULE.maxAtt} failed attempts trigger RTO automatically.`} />
      <Card title="NDR queue">
        {L.length ? (
          <Table cols={['AWB', 'Consignee', 'Reason', 'Attempts', 'Customer response', '']}>
            {L.map((o) => (
              <tr key={o.id}>
                <Td><AwbLink o={o} /><br /><small className="text-muted">{STATIONS[o.stn].name}</small></Td>
                <Td>{o.cust}<br /><small className="text-muted">{o.phone}</small></Td>
                <Td>{o.ndr?.r}<br /><small className="text-muted">{o.ndr && fT(o.ndr.t)}</small></Td>
                <Td>{o.att} of {RULE.maxAtt}</Td>
                <Td>{o.cpref ? <b>{o.cpref}</b> : <span className="text-muted">Awaiting reply to SMS/WhatsApp link</span>}</Td>
                <Td>{!readOnly && (
                  <div className="flex flex-wrap gap-1.5">
                    <Button small variant="primary" onClick={() => { setDlg({ k: 're', o }); setF({ day: 'Tomorrow', slot: SLOTS_RE[0] }) }}>Re-attempt</Button>
                    <Button small onClick={() => { ndrPickup(o); toast(`${o.awb} moved to counter pickup`) }}>Station pickup</Button>
                    <Button small onClick={() => { setDlg({ k: 'addr', o }); setF({ addr: o.addr, lm: '' }) }}>Change address</Button>
                    <Button small variant="red" onClick={() => { ndrRto(o); toast(`${o.awb} return to origin`, true) }}>RTO</Button>
                  </div>
                )}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No open NDRs</Empty>}
      </Card>
      <Card title="Customer delivery options">
        <p className="mb-2 text-[13.5px] text-muted">Which options the checkout and NDR link offer for each business.</p>
        <Table cols={['Option', 'What the customer gets', 'Fee', ...CHN]}>
          {OPTS.map((x) => (
            <tr key={x.k}>
              <Td><b>{x.k}</b></Td><Td>{x.d}</Td><Td>{x.fee ? inr(x.fee) : 'Free'}</Td>
              {CHN.map((ch, j) => <Td key={ch}><input type="checkbox" className="size-4" disabled={readOnly} checked={!!x.c[j]} aria-label={`${x.k} for ${ch}`} onChange={(e) => { x.c[j] = e.target.checked ? 1 : 0; bump(); toast('Delivery options saved') }} /></Td>)}
            </tr>
          ))}
        </Table>
      </Card>
      {dlg && (
        <Modal title={dlg.k === 're' ? `Re-attempt ${dlg.o.awb}` : `Change address · ${dlg.o.awb}`} onClose={close} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" onClick={go}>{dlg.k === 're' ? 'Schedule re-attempt' : 'Update and re-attempt'}</Button></>}>
          {dlg.k === 're' ? (
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Field label="Date"><select className={inputCls} value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })}>{['Tomorrow', 'Day after'].map((x) => <option key={x}>{x}</option>)}</select></Field>
              <Field label="Slot"><select className={inputCls} value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}>{SLOTS_RE.map((x) => <option key={x}>{x}</option>)}</select></Field>
            </div>
          ) : (
            <>
              <Field label="Address"><input className={inputCls} value={f.addr} onChange={(e) => setF({ ...f, addr: e.target.value })} /></Field>
              <Field label="Landmark"><input className={inputCls} placeholder="Near…" value={f.lm} onChange={(e) => setF({ ...f, lm: e.target.value })} /></Field>
            </>
          )}
          {err && <p className="text-[14px] font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
