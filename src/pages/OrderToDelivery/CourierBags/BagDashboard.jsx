import { Link } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { MFS, bagOf } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Grid, Kpis, PageHead, Td } from '@/components/ui'
import { HT, Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { BAG_UI, BT, assetOf, bagAge, bagCust, bagS2, bdest, btOf, caseSync, emptyBags } from './services/bags.js'
import { BagSvg, P, useBags } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBagDashboard } from './components/LiveBags.jsx'

const TONE = { Active: 'y', Sealed: 'b', 'In transit': 'b', Arrived: 'g' }

function SampleBagDashboard() {
  const { cityOK, scopeStns } = useBags()
  caseSync()
  const M = MFS.filter((m) => (cityOK(FCS[m.fc].city) || scopeStns.includes(m.to)) && (m.ids.length || m.st === 'Open'))
  const c = (s) => M.filter((m) => bagS2(m) === s).length
  const over = (m) => !!bagAge(m)
  const act = M.filter((m) => bagS2(m) !== 'Received')
  const m = act.find((x) => x.id === BAG_UI.sel) ?? act.find((x) => bagS2(x) === 'Sealed') ?? act[0]
  if (m) BAG_UI.sel = m.id
  const bc = m && BT[btOf(m)]

  return (
    <>
      <PageHead title="Bag dashboard" sub="Every courier bag by state, with the active bag, its seal, load and current custodian." actions={<Link to={`${P}create-bag`} className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Create bag</Link>} />
      <Kpis items={[
        { v: emptyBags(cityOK), l: 'Available empty bags', to: `${P}bag-inventory` },
        { v: c('Active'), l: 'Active (filling)', to: `${P}bag-filling` },
        { v: c('Sealed'), l: 'Sealed, waiting', to: `${P}bag-manifest` },
        { v: c('In transit'), l: 'In transit', to: `${P}bag-transfer` },
        { v: M.filter(over).length, l: 'Overdue', tone: M.some(over) ? 'r' : '', to: `${P}bag-ageing` },
      ]} />
      <Grid>
        {m ? (
          <div className="mb-4 rounded-[10px] bg-[#111214] p-4 text-[#f1f1ee]">
            <small className="block text-[#b9b9b2]">BAG MANAGEMENT / ACTIVE BAG</small>
            <h2 className="mb-3 mt-0.5 font-mono text-2xl font-bold text-white">{bagOf(m)}</h2>
            <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
              {[['Origin hub', FCS[m.fc].name], ['Destination hub', bdest(m.to)], ['Bag status', bagS2(m), 'y'], ['Seal number', m.seal || 'Not sealed', 'mono']].map(([l, v, k]) => <div key={l}><small className="block text-[#b9b9b2]">{l}</small><b className={k === 'y' ? 'text-brand' : k === 'mono' ? 'font-mono text-white' : 'text-white'}>{v}</b></div>)}
            </div>
            <div className="rounded-lg bg-[#222327] p-2.5 text-center">
              <BagSvg m={m} sealed={bagS2(m) !== 'Active'} />
              <small className="text-[#b9b9b2]">{btOf(m)} bag · reusable asset {assetOf(m)}{m.trip ? ` · trip ${m.trip}` : ''}</small>
            </div>
            <div className="my-3 grid grid-cols-[1fr_auto] gap-1">
              <span>Package capacity</span><b>{m.ids.length} / {bc.n}</b>
              <i className="col-span-2 h-2 overflow-hidden rounded bg-[#2f3036]"><em className="block h-full bg-brand" style={{ width: `${Math.min(100, (m.ids.length / bc.n) * 100)}%` }} /></i>
            </div>
            <div className="mb-3 grid grid-cols-2 gap-x-4">
              <div><small className="block text-[#b9b9b2]">Bag weight</small><b>{m.wt} kg of {bc.wt}</b></div>
              <div><small className="block text-[#b9b9b2]">Custodian</small><b>{bagCust(m)}</b></div>
            </div>
            <label className="mt-2.5 flex flex-col gap-1 text-sm text-[#b9b9b2]"><span>Show bag</span>
              <select className="min-h-10 rounded-lg bg-[#222327] px-2 text-white" value={m.id} onChange={(e) => { BAG_UI.sel = e.target.value; bump() }}>
                {act.slice(-40).reverse().map((x) => <option key={x.id} value={x.id}>{bagOf(x)} · {bagS2(x)} · {bdest(x.to)}</option>)}
              </select>
            </label>
          </div>
        ) : <Empty>No active bags</Empty>}
        <Card title="Bags">
          <Sub>Nested bags and master containers are managed in Nested bags.</Sub>
          <HT cols={['Bag', 'Route', 'Shipments#', 'Status', '']}>
            {act.slice(-20).reverse().map((x) => (
              <tr key={x.id} className={x === m ? '[&>td]:bg-brand-soft' : ''}>
                <Td className="font-mono">{bagOf(x)}<br /><small className="font-sans text-muted">{btOf(x)}</small></Td>
                <Td><small>{FCS[x.fc].name} → {bdest(x.to)}</small></Td>
                <Td num>{x.ids.length}</Td>
                <Td><Badge tone={TONE[bagS2(x)] ?? 'n'}>{bagS2(x)}</Badge>{over(x) && <> <Badge tone="r">Overdue</Badge></>}</Td>
                <Td><Button small onClick={() => { BAG_UI.sel = x.id; bump() }}>View</Button></Td>
              </tr>
            ))}
          </HT>
        </Card>
      </Grid>
    </>
  )
}

// api mode: the same screen on the WMS bags (through the DMS server)
export default function BagDashboard(props) {
  return USE_API ? <LiveBagDashboard {...props} /> : <SampleBagDashboard {...props} />
}
