import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Card, StatusBadge, Empty, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { CXLOG, CXP, CX_UI, cxSearch, lookup, mskP } from './services/cx.js'
import { usePriv } from './components/shared.jsx'

/* ---------- Customer lookup ---------- */
export default function CustomerLookup() {
  const { orders } = useNetwork()
  const { user } = useAuth()
  const { pvA } = usePriv()
  const pur = CX_UI.pur
  const showAddr = ['Address amendment', 'Delivery support'].includes(pur)
  const showVal = ['Claim processing', 'Complaint investigation'].includes(pur)
  const R = pur && CX_UI.q.trim() ? lookup(orders, CX_UI.q) : null
  const go = (v) => { if (v !== CX_UI.q) cxSearch(v, pur, user?.name ?? 'Unknown') }
  return (
    <>
      <PageHead title="Customer lookup" sub="Find a customer by name, customer ID, AWB or the last digits of their phone. A purpose must be chosen first; it is logged and controls what is shown." />
      <Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-[13px] text-muted">Purpose of access<select className={inputCls} value={pur} onChange={(e) => { CX_UI.pur = e.target.value; CX_UI.q = ''; bump() }}><option value="">Select a purpose</option>{CXP.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="flex flex-col gap-1 text-[13px] text-muted">Search<input className={inputCls} key={pur} disabled={!pur} placeholder="Name, CU-…, AWB or phone digits" defaultValue={CX_UI.q} onKeyDown={(e) => e.key === 'Enter' && go(e.target.value)} onBlur={(e) => go(e.target.value)} /></label>
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Contacts are always masked; full addresses are shown only for address amendment and delivery support.</p>
      </Card>
      {!pur ? <Empty>Choose a purpose to search customers</Empty> : !CX_UI.q.trim() ? <Empty>Search for a customer</Empty> : !R.length ? <Empty>No customer found</Empty> : R.map(([id, L]) => (
        <Card key={id} title={`${L[0].cust} · ${id}`}>
          <dl className="mb-3 grid grid-cols-[170px_1fr] gap-y-1 text-[14.5px]">
            <dt className="text-muted">Masked contact</dt><dd>{mskP(L[0])}</dd>
            <dt className="text-muted">Address</dt><dd>{showAddr ? pvA(L[0]) : <span className="text-muted">Hidden for this purpose</span>}</dd>
            <dt className="text-muted">Shipments</dt><dd>{L.length}</dd>
          </dl>
          <Table cols={['Shipment', 'Created', 'Status', 'Value#']}>{L.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{fT(o.created)}</Td><Td><StatusBadge st={o.st} /></Td><Td num>{showVal ? inr(o.val) : '—'}</Td></tr>)}</Table>
        </Card>
      ))}
      <Card title="Access log">
        {CXLOG.length ? <Table cols={['Time', 'Who', 'Purpose', 'Search']}>{CXLOG.slice(0, 10).map((x, i) => <tr key={i}><Td>{fT(x.t)}</Td><Td>{x.by}</Td><Td>{x.pur}</Td><Td className="font-mono text-[13px]">{x.q}</Td></tr>)}</Table> : <Empty>No lookups yet</Empty>}
      </Card>
    </>
  )
}
