import { Link, useNavigate } from 'react-router-dom'
import { ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { EXC, excSync } from '@/pages/OrderToDelivery/ExceptionsNdr/services/exceptions.js'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, StatusBadge, Empty, Grid, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { CX_UI, etaOf, mskP } from './services/cx.js'
import { fo } from '@/data/hub.js'
import { hm } from './components/shared.jsx'

/* ---------- Shipment support ---------- */
export default function ShipmentSupport() {
  useNetwork()
  const open = useShipmentDrawer()
  const navigate = useNavigate()
  const o = CX_UI.s ? fo(CX_UI.s.trim().toUpperCase()) ?? fo(CX_UI.s.trim()) : null
  const eta = o && etaOf(o)
  excSync()
  const X = o ? EXC.filter((c) => c.o === o.id) : []
  return (
    <>
      <PageHead title="Shipment support" sub="Everything a support executive needs for one shipment: latest status, ETA, proof of delivery and exceptions." />
      <Card>
        <label className="flex max-w-md flex-col gap-1 text-[13px] text-muted">AWB or order<input className={`${inputCls} font-mono`} defaultValue={CX_UI.s} onKeyDown={(e) => { if (e.key === 'Enter') { CX_UI.s = e.target.value; bump() } }} onBlur={(e) => { if (e.target.value !== CX_UI.s) { CX_UI.s = e.target.value; bump() } }} /></label>
      </Card>
      {!CX_UI.s ? <Empty>Enter an AWB</Empty> : !o ? <Empty>Not found</Empty> : (
        <>
          <Grid>
            <Card title={`${o.awb || o.id} · ${o.cust}`}>
              <dl className="grid grid-cols-[150px_1fr] gap-y-1.5 text-[14.5px]">
                <dt className="text-muted">Latest status</dt><dd><StatusBadge st={o.st} /> {o.ev.at(-1).note}</dd>
                <dt className="text-muted">Updated</dt><dd>{fT(o.ev.at(-1).t)}</dd>
                <dt className="text-muted">ETA</dt><dd>{eta ? `${hm(eta.lo)}–${hm(eta.hi)}` : o.st === 'DEL' ? 'Delivered' : `by ${fT(o.sla)}`}</dd>
                <dt className="text-muted">POD</dt><dd>{o.pod ? `${o.pod.rcv ?? o.cust} · ${fT(o.pod.t)}` : '—'}</dd>
                <dt className="text-muted">Masked contact</dt><dd>{mskP(o)}</dd>
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to="/customer-experience/rescheduling" className="inline-flex min-h-[34px] items-center rounded-lg border-[1.5px] border-line px-2.5 text-sm font-semibold hover:border-ink">Reschedule</Link>
                <Link to="/customer-experience/address-amendment" className="inline-flex min-h-[34px] items-center rounded-lg border-[1.5px] border-line px-2.5 text-sm font-semibold hover:border-ink">Amend address</Link>
                <Button small onClick={() => open(o.id)}>Full details</Button>
              </div>
            </Card>
            <Card title="Exceptions">
              {X.length ? <Table cols={['Case', 'Type', 'Status']}>{X.map((c) => <tr key={c.id}><Td><button className="font-mono font-semibold text-info hover:underline" onClick={() => navigate(`/exceptions-ndr/exception-cases/${c.id}`)}>{c.id}</button></Td><Td>{c.type}</Td><Td>{c.st}</Td></tr>)}</Table> : <Empty>No exceptions</Empty>}
            </Card>
          </Grid>
          <Card title="Timeline">
            <ul className="flex flex-col gap-2 border-l-2 border-line pl-4">{o.ev.slice(-10).reverse().map((e, i) => <li key={i} className="text-[14px]"><b>{ST[e.s]?.[0] ?? e.s}</b> · <small className="text-muted">{fT(e.t)}</small><br />{e.note}</li>)}</ul>
          </Card>
        </>
      )}
    </>
  )
}
