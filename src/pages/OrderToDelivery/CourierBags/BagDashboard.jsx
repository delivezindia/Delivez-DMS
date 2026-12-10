import { Link } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { bagOf, dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Grid, Kpis, PageHead, Table, Td } from '@/components/ui'
import { BAG_UI, BT, assetOf, bagAge, bagCust, bagS2, btOf, emptyBags } from './services/bags.js'
import { BagSvg, useBags } from './components/parts.jsx'

const TONE = { Active: 'y', Sealed: 'b', 'In transit': 'b', Arrived: 'g', Received: 'g' }

export default function BagDashboard() {
  const { bags } = useBags()
  const recent = bags.slice(-40).reverse()
  const m = bags.find((x) => x.id === BAG_UI.sel) ?? bags.find((x) => bagS2(x) === 'Sealed') ?? bags.find((x) => bagS2(x) === 'Active') ?? recent[0]
  const cnt = (s) => bags.filter((x) => bagS2(x) === s).length

  return (
    <>
      <PageHead title="Bag dashboard" sub="Every courier bag by state, with the active bag, its seal, load and current custodian." actions={<Link to="/courier-bags/create-bag" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Create bag</Link>} />
      <Kpis items={[
        { v: emptyBags(), l: 'Available empty bags', to: '/courier-bags/bag-inventory' }, { v: cnt('Active'), l: 'Active (filling)', to: '/courier-bags/bag-filling' },
        { v: cnt('Sealed'), l: 'Sealed, waiting', to: '/courier-bags/bag-manifest' }, { v: cnt('In transit'), l: 'In transit', to: '/courier-bags/bag-transfer' },
        { v: bags.filter(bagAge).length, l: 'Overdue', tone: bags.some(bagAge) ? 'r' : '', to: '/courier-bags/bag-ageing' },
      ]} />
      <Grid>
        {m ? (
          <div className="rounded-[10px] bg-[#111214] p-4 text-[#f1f1ee]">
            <small className="block text-[#b9b9b2]">BAG MANAGEMENT / ACTIVE BAG</small>
            <h2 className="mb-3 mt-0.5 font-display text-2xl font-bold text-white">{bagOf(m)}</h2>
            <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
              {[['Origin hub', FCS[m.fc].name], ['Destination hub', dest(m.to)], ['Bag status', bagS2(m), true], ['Seal number', m.seal || 'Not sealed']].map(([l, v, y]) => <div key={l}><small className="block text-[#b9b9b2]">{l}</small><b className={y ? 'text-brand' : 'text-white'}>{v}</b></div>)}
            </div>
            <div className="rounded-lg bg-[#222327] p-2.5 text-center">
              <BagSvg id={bagOf(m)} sealed={!!m.seal} />
              <small className="text-[#b9b9b2]">{btOf(m)} bag · reusable asset {assetOf(m)}{m.trip ? ` · trip ${m.trip}` : ''}</small>
            </div>
            <div className="my-3 grid grid-cols-[1fr_auto] gap-1">
              <span>Package capacity</span><b>{m.ids.length} / {BT[btOf(m)].n}</b>
              <i className="col-span-2 h-2 overflow-hidden rounded bg-[#2f3036]"><em className="block h-full bg-brand" style={{ width: `${(m.ids.length / BT[btOf(m)].n) * 100}%` }} /></i>
            </div>
            <div className="mb-3 grid grid-cols-2 gap-x-4">
              <div><small className="block text-[#b9b9b2]">Bag weight</small><b>{m.wt} kg of {BT[btOf(m)].wt}</b></div>
              <div><small className="block text-[#b9b9b2]">Custodian</small><b>{bagCust(m)}</b></div>
            </div>
            <label className="flex flex-col gap-1 text-sm text-[#b9b9b2]">Show bag
              <select className="min-h-10 rounded-lg bg-[#222327] px-2 text-white" value={m.id} onChange={(e) => { BAG_UI.sel = e.target.value; bump() }}>
                {recent.map((x) => <option key={x.id} value={x.id}>{bagOf(x)} · {bagS2(x)} · {dest(x.to)}</option>)}
              </select>
            </label>
          </div>
        ) : <Empty>No active bags</Empty>}
        <Card title="Bags">
          <Table cols={['Bag', 'Route', 'Shipments#', 'Status', '']}>
            {recent.map((x) => (
              <tr key={x.id}>
                <Td className="font-mono">{bagOf(x)}<br /><small className="font-sans text-muted">{btOf(x)}</small></Td>
                <Td>{x.fc} → {dest(x.to)}</Td>
                <Td num>{x.ids.length}</Td>
                <Td><Badge tone={TONE[bagS2(x)]}>{bagS2(x)}</Badge> {bagAge(x) && <Badge tone="r">Overdue</Badge>}</Td>
                <Td><Button small onClick={() => { BAG_UI.sel = x.id; bump(); window.scrollTo?.(0, 0) }}>View</Button></Td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Nested bags and master containers are managed in <Link to="/courier-bags/nested-bags-and-master-containers" className="font-semibold text-info">Nested bags</Link>.</p>
        </Card>
      </Grid>
    </>
  )
}
