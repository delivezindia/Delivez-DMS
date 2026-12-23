import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { fo } from '@/data/hub.js'
import { ServiceChips } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { DSP } from './services/dispatch.js'
import { USE_API } from '@/config/env.js'
import { LiveRidersOnRun } from './components/LiveLastMile.jsx'
import { AttemptModal, Bar, StationSel, useDsp } from './components/parts.jsx'

// api mode: live run sheets and POD (same screen and wording); sample mode: the reference screen as it was
export default function RidersOnRun(props) {
  return USE_API ? <LiveRidersOnRun {...props} /> : <SampleRidersOnRun {...props} />
}

function SampleRidersOnRun({ readOnly }) {
  const { orders, stations, drs } = useDsp()
  const toast = useToast()
  const [att, setAtt] = useState(null)
  if (DSP.lmf && !stations.includes(DSP.lmf)) DSP.lmf = ''
  const runs = drs.filter((d) => d.st === 'Open' && (!DSP.lmf || d.stn === DSP.lmf))
  const del = orders.filter((o) => o.st === 'DEL' && o.pod && (!DSP.lmf || o.stn === DSP.lmf)).slice(-15).reverse()

  return (
    <>
      <PageHead
        title="Customer delivery"
        sub="Riders on the road with their run sheets. Each attempt captures OTP, payment, open-box and doorstep QC checks, and exchange pickups in the same visit."
        actions={<StationSel bare label="Filter station" stations={stations} k={DSP.lmf} all="All stations" onPick={(v) => (DSP.lmf = v)} />}
      />
      {runs.length ? (
        <div className="mb-4 grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,520px),1fr))] [&>section]:mb-0">
          {runs.map((d) => {
            const os = d.ids.map(fo).filter(Boolean)
            const pend = os.filter((o) => o.st === 'OFD' && o.drs === d.id)
            const done = os.filter((o) => o.drs === d.id && o.st !== 'OFD').length
            const cod = os.filter((o) => o.st === 'OFD' && o.pay === 'COD').reduce((a, o) => a + o.cod, 0)
            return (
              <Card key={d.id} title={d.rider}>
                <p className="text-[13.5px] text-muted">{STATIONS[d.stn].name} · <span className="font-mono">{d.id}</span></p>
                <Bar p={(done / Math.max(1, os.length)) * 100} />
                <p className="my-1.5 text-[13.5px] text-muted">{`${done} of ${os.length} attempted · COD still to collect ${inr(cod)}`}</p>
                {pend.length ? (
                  <ul className="mt-3 flex flex-col divide-y divide-line">
                    {pend.map((o) => (
                      <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <div className="min-w-0 text-[14px]"><AwbLink o={o} /> {o.cust}<br /><small className="text-muted">{o.addr}</small><div className="mt-0.5"><ServiceChips o={o} /></div></div>
                        {!readOnly && <Button small variant="primary" onClick={() => setAtt(o)}>Attempt</Button>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-[13.5px] text-muted">Run complete. Close the DRS at the station to reconcile cash.</p>}
              </Card>
            )
          })}
        </div>
      ) : <div className="mb-4"><Empty>No riders out. Issue run sheets from the Delivery station screen.</Empty></div>}
      <Card title="Delivered today">
        <Table cols={['AWB', 'Consignee', 'Received by', 'Payment', 'Checks', 'Time', '']}>
            {del.map((o) => (
              <tr key={o.id}>
                <Td><AwbLink o={o} /></Td><Td>{o.cust}</Td><Td>{o.pod.rcv ?? o.cust}{o.pod.rel ? ` (${o.pod.rel})` : ''}</Td>
                <Td>{o.pay === 'COD' ? `${inr(o.cod)} · ${o.pod.pm}` : o.pay}</Td>
                <Td>{[o.pod.ob, o.pod.qc, 'OTP'].filter(Boolean).join(' · ')}</Td>
                <Td className="whitespace-nowrap">{fT(o.pod.t)}</Td>
                <Td><Link to={`/delivery-management/labels-and-documents?doc=pod&id=${o.id}`} className="font-semibold text-info">POD</Link></Td>
              </tr>
            ))}
        </Table>
      </Card>
      {att && <AttemptModal o={att} onClose={() => setAtt(null)} toast={toast} />}
    </>
  )
}
