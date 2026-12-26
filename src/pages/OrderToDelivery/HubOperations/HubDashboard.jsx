import { USE_API } from '@/config/env.js'
import { LiveHubDashboard } from './components/LiveHub.jsx'
import { Link } from 'react-router-dom'
import { BUS6, BRULE, HMASTER, hubCity, hubKind, hubName } from '@/data/hub.js'
import { NETWORK } from '@/data/network.js'
import { STATIONS } from '@/config/scope.js'
import { SJ, SVX } from '@/pages/BusinessServices/SpecializedServices/services/specialized.js'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { fmtN } from '@/utils/format.js'
import { hubBars, hubStats } from './services/hubOps.js'
import { HubSelect, Sub, useHub } from './components/parts.jsx'

// Artifact BUS6: business sub-line and which shipments count for it.
const DESC = { biz: 'B2B and enterprise', exp: 'E-commerce', one: 'D2C courier', now: 'Hyperlocal minutes delivery', ful: 'Stock transfers', spc: 'Specialised services' }
const BF = { biz: (o) => o.ch === 'B2B', exp: (o) => o.ch === 'E-commerce' && !o.hl, one: (o) => o.ch === 'D2C', now: (o) => !!o.hl }

export default function HubDashboard(props) {
  return USE_API ? <LiveHubDashboard {...props} /> : <SampleHubDashboard {...props} />
}

function SampleHubDashboard() {
  const { hub: k, cityOK, drs, MF } = useHub()
  const hm = HMASTER[k]
  const s = hubStats(k, MF)
  const kd = hubKind(k)
  // Artifact bizCount: shipments physically at this hub for the business.
  const at = (o) => (kd === 'fc' ? o.fc === k && ['NEW', 'RTD', 'MAN'].includes(o.st) : kd === 'gw' ? STATIONS[o.stn].city === k && ['LH', 'INB'].includes(o.st) : o.stn === k && ['INB', 'DS', 'OFD', 'HOLD', 'NDR'].includes(o.st))
  const bizCount = (b) => {
    if (BF[b]) return NETWORK.orders.filter((o) => at(o) && BF[b](o)).length
    if (b === 'ful') return NETWORK.transfers.filter((x) => (x.from === k || x.to === k) && !/Received|Closed/.test(x.st || '')).length
    return SJ.filter((j) => !/Closed|Delivered|Completed/.test(j.st || '') && (j.stn === k || j.hub === k || hubCity(k) === (j.city || 'BLR'))).length
  }
  const tiles = [['Inbound', s.in, 'inbound-and-outbound-scanning'], ['Sorting', s.sort, 'sorting'], ['Staged', s.stg, 'staging'], ['Outbound', s.out, 'outbound'], ['Returns', s.ret, 'returns'], ['Discrepancies', s.dis, 'hub-discrepancies', s.dis > 0]]
  const zones = [
    ['Inbound', 'Receiving', s.in, 'inbound-and-outbound-scanning'],
    ['Sorting', 'Zone A–D', s.sort, 'sorting'],
    ['Staging', 'Dispatch ready', s.stg, 'staging'],
    ['Returns', 'Reverse flow', s.ret, 'returns'],
    ['Secure zone', hm.secure ? 'Restricted' : 'Not at this hub', hm.secure ? SJ.filter((j) => /secure|valuable|jewel/i.test(j.svc)).length : '—', '/specialized-services/service-catalogue'],
    ['Cold chain', hm.cold ? 'Controlled' : 'Not at this hub', hm.cold ? SJ.filter((j) => SVX[j.svc]?.caps?.sensor).length : '—', '/specialized-services/service-catalogue', hm.cold],
  ]
  const to = (x) => (x.startsWith('/') ? x : `/hub-operations/${x}`)

  return (
    <>
      <PageHead title={hubName(k)} sub={`${hm.code} · ${hm.cat} · ${hm.hours} · shared facility for every Delivez business, with each business’s own handling rules.`} actions={<HubSelect cityOK={cityOK} value={k} />} />
      <div className="mb-3.5 rounded-[10px] bg-[#111214] p-4 text-[#f1f1ee]">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {tiles.map(([l, v, p, red]) => (
            <Link key={l} to={to(p)} className="grid gap-1 rounded-lg bg-[#222327] px-3 py-2.5">
              <small className="text-[#c9c9c3]">{l}</small>
              <b className={`text-xl ${red ? 'text-[#ff6b6b]' : 'text-brand'}`}>{fmtN(v)}</b>
            </Link>
          ))}
        </div>
        <div className="my-2.5 rounded-lg bg-[#222327] p-3">
          <h3 className="mb-2.5 text-sm font-bold">Facility layout</h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {zones.map(([t, sub, n, p, cold]) => {
              const act = typeof n === 'number' && n > 0
              return (
                <Link key={t} to={to(p)} className={`grid gap-0.5 rounded-lg border-[1.5px] px-2.5 py-3.5 text-center ${cold ? 'border-[#6aa6c8] bg-[#2b3a44] text-[#8ccdf0]' : act ? 'border-[#d4a514] bg-[#3d3620] text-brand' : 'border-[#55565c] bg-[#2a2b30] text-[#9a9a94]'}`}>
                  {/* Artifact .hz: title in the zone colour, sub-line light grey when active, value always off-white. */}
                  <b className="text-lg">{t}</b>
                  <small className={act && !cold ? 'text-[#d8d8d0]' : ''}>{sub}</small>
                  <span className="font-bold text-[#f1f1ee]">{n}</span>
                </Link>
              )
            })}
            <Link to={to('outbound')} className={`col-span-full grid gap-0.5 rounded-lg border-[1.5px] px-2.5 py-3.5 text-center ${s.out ? 'border-[#d4a514] bg-[#3d3620] text-brand' : 'border-[#55565c] bg-[#2a2b30] text-[#9a9a94]'}`}>
              <b className="text-lg">Outbound docks</b>
              <small className={s.out ? 'text-[#d8d8d0]' : ''}>{hm.docks} docks · {s.out} shipments going out</small>
            </Link>
          </div>
        </div>
        <div className="grid gap-2">
          {hubBars(k, s, drs).map(([l, v]) => (
            <div key={l} className="grid grid-cols-[1fr_auto] gap-1 text-[13px]">
              <span>{l}</span><b>{v}%</b>
              <i className="col-span-2 h-1.5 overflow-hidden rounded-[3px] bg-[#2f3036]"><em className="block h-full bg-brand" style={{ width: `${v}%` }} /></i>
            </div>
          ))}
        </div>
      </div>
      <Card title="Businesses served here">
        <Sub>One shared facility: the same docks, crew and scanners handle every business, while sorting, documents and custody follow each business’s own rules. Change the businesses served in Hub master.</Sub>
        <Table cols={['Business', 'Shipments here#', 'Handling rules', 'Status']}>
          {BUS6.map(([b, n]) => {
            const on = hm.biz.includes(b)
            return (
              <tr key={b}>
                <Td><b>{n}</b><br /><small className="text-muted">{DESC[b]}</small></Td>
                <Td num>{on ? bizCount(b) : '—'}</Td>
                <Td><small>{BRULE[b]}</small></Td>
                <Td><Badge tone={on ? 'g' : 'n'}>{on ? 'Served' : 'Not served'}</Badge></Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
