import { useState } from 'react'
import { Link } from 'react-router-dom'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { REPLIES, waRead } from './services/exceptions.js'

export default function CustomerResponses({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [rep, setRep] = useState(REPLIES[0])
  const L = orders.filter((o) => o.st === 'NDR')
  const resp = L.filter((o) => o.cpref)
  const save = () => {
    dlg.cpref = rep
    bump()
    toast('Reply recorded; act on it in Failed deliveries')
    setDlg(null)
  }

  return (
    <>
      <PageHead title={`${resp.length} of ${L.length} customers replied`} sub="Replies to the SMS, WhatsApp and IVR link sent after a failed delivery." />
      <Kpis items={[
        { v: `${L.length ? Math.round((resp.length / L.length) * 100) : 0}%`, l: 'Response rate' },
        { v: L.length - resp.length, l: 'Awaiting reply' },
        { v: `${RULE.respHrs} h`, l: 'Reply window before RTO review' },
      ]} />
      <Card title="Responses">
        {L.length ? (
          <Table cols={['Shipment', 'Failure', 'Outreach', 'Reply', '']}>
            {L.map((o) => (
              <tr key={o.id}>
                <Td><AwbLink o={o} /><br /><small className="text-muted">{o.cust}</small></Td>
                <Td>{o.ndr?.r}<br /><small className="text-muted">{o.ndr && fT(o.ndr.t)}</small></Td>
                <Td className="text-[13.5px]">SMS delivered · WhatsApp {waRead(o)}{o.remind ? ` · reminder ${o.remind}` : ''}</Td>
                <Td>{o.cpref ? <b>{o.cpref}</b> : <span className="text-muted">No reply yet</span>}</Td>
                <Td className="whitespace-nowrap">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!readOnly && !o.cpref && <Button small onClick={() => { o.remind = fT(Date.now()); bump(); toast('Reminder sent by SMS and WhatsApp') }}>Send reminder</Button>}
                    {!readOnly && <Button small onClick={() => { setDlg(o); setRep(o.cpref || REPLIES[0]) }}>Record reply</Button>}
                    <Link to="/exceptions-ndr/failed-deliveries" className="font-semibold text-info">Act</Link>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No failed deliveries waiting for a reply</Empty>}
      </Card>
      {dlg && (
        <Modal title={`Customer reply · ${dlg.awb}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
          <Field label="Reply"><select className={inputCls} value={rep} onChange={(e) => setRep(e.target.value)}>{REPLIES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        </Modal>
      )}
    </>
  )
}
