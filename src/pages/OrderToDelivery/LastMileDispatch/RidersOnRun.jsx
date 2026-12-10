import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { ServiceChips } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { DSP } from './services/dispatch.js'
import { AttemptModal, Bar, StationSel, useDsp } from './components/parts.jsx'

export default function RidersOnRun({ readOnly }) {
  const { orders, stations } = useDsp()
  const toast = useToast()
  const [att, setAtt] = useState(null)
  if (DSP.lmf && !stations.includes(DSP.lmf)) DSP.lmf = ''
  const S = DSP.lmf ? [DSP.lmf] : stations
  const runs = NETWORK.drs.filter((d) => d.st === 'Open' && S.includes(d.stn))
  const del = orders.filter((o) => o.st === 'DEL' && o.pod && S.includes(o.stn)).sort((a, b) => b.pod.t - a.pod.t).slice(0, 15)

  return (
    <>
      <PageHead
        title="Customer delivery"
        sub="Riders on the road with their run sheets. Each attempt captures OTP, payment, open-box and doorstep QC checks, and exchange pickups in the same visit."
        actions={<StationSel stations={stations} k={DSP.lmf} all="All stations" onPick={(v) => (DSP.lmf = v)} />}
      />
      {runs.length ? (
        <div className="mb-4 grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,520px),1fr))] [&>section]:mb-0">
          {runs.map((d) => {
            const os = d.ids.map(fo).filter(Boolean)
            const mine = os.filter((o) => o.drs === d.id)
            const pend = mine.filter((o) => o.st === 'OFD')
            const done = mine.length - pend.length
            const cod = pend.filter((o) => o.pay === 'COD').reduce((a, o) => a + o.cod, 0)
            return (
              <Card key={d.id} title={d.rider}>
                <p className="text-[13.5px] text-muted">{STATIONS[d.stn].name} · <span className="font-mono">{d.id}</span></p>
                <Bar p={(done / Math.max(1, mine.length)) * 100} label={`${done} of ${mine.length} attempted · COD still to collect ${inr(cod)}`} />
                {pend.length ? (
                  <ul className="mt-3 flex flex-col divide-y divide-line">
                    {pend.map((o) => (
                      <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <div className="min-w-0 text-[14px]"><AwbLink o={o} /> · <b>{o.cust}</b><br /><small className="text-muted">{o.addr}</small><div className="mt-0.5"><ServiceChips o={o} /></div></div>
                        {!readOnly && <Button small variant="primary" onClick={() => setAtt(o)}>Attempt</Button>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-[14px] font-semibold text-ok">Run complete. Close the DRS at the station to reconcile cash.</p>}
              </Card>
            )
          })}
        </div>
      ) : <div className="mb-4"><Empty>No riders out. Issue run sheets from the Delivery station screen.</Empty></div>}
      <Card title="Delivered today">
        {del.length ? (
          <Table cols={['AWB', 'Consignee', 'Received by', 'Payment', 'Checks', 'Time']}>
            {del.map((o) => (
              <tr key={o.id}>
                <Td><AwbLink o={o} /></Td><Td>{o.cust}</Td><Td>{o.pod.rcv ?? o.cust}{o.pod.rel ? ` (${o.pod.rel})` : ''}</Td>
                <Td>{o.pay === 'COD' ? `${inr(o.cod)} · ${o.pod.pm}` : o.pay}</Td>
                <Td className="text-[13px]">{['OTP', o.pod.ob, o.pod.qc].filter(Boolean).join(' · ')}</Td>
                <Td className="whitespace-nowrap">{fT(o.pod.t)}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Nothing delivered yet</Empty>}
      </Card>
      {att && <AttemptModal o={att} onClose={() => setAtt(null)} toast={toast} />}
    </>
  )
}
