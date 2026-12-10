import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { BUS6, BRULE, HMASTER, hubKind, hubName } from '@/data/hub.js'
import { CH_TO_BIZ } from '@/data/network.js'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { hubBars, hubStats } from './services/hubOps.js'
import { HubSelect, useHub } from './components/parts.jsx'

const DESC = { biz: 'B2B and enterprise freight', exp: 'E-commerce and consumer courier', one: 'D2C personal courier', now: 'Hyperlocal in minutes', ful: 'Warehouse stock transfers', spc: 'Cold chain, high value and special handling' }

export default function HubDashboard() {
  const { hub: k, cityOK, orders, returns } = useHub()
  const hm = HMASTER[k]
  const s = hubStats(k, orders, returns)
  const kd = hubKind(k)
  const at = (o) => (kd === 'fc' ? o.fc === k : kd === 'gw' ? STATIONS[o.stn]?.city === k : o.stn === k)
  // Only B2B, e-commerce and D2C shipments carry a business on the sample orders; the rest have no count yet.
  const tracked = new Set(Object.values(CH_TO_BIZ))
  const bizCount = (b) => (tracked.has(b) ? orders.filter((o) => at(o) && CH_TO_BIZ[o.ch] === b && !['DEL', 'RTO', 'CXL'].includes(o.st)).length : null)
  const tiles = [['Inbound', s.in, 'inbound-and-outbound-scanning'], ['Sorting', s.sort, 'sorting'], ['Staged', s.stg, 'staging'], ['Outbound', s.out, 'outbound'], ['Returns', s.ret, 'returns'], ['Discrepancies', s.dis, 'hub-discrepancies', s.dis > 0]]
  const zones = [
    ['Inbound', 'Receiving', s.in, 'inbound-and-outbound-scanning'],
    ['Sorting', 'Zone A–D', s.sort, 'sorting'],
    ['Staging', 'Dispatch ready', s.stg, 'staging'],
    ['Returns', 'Reverse flow', s.ret, 'returns'],
    ['Secure zone', hm.secure ? 'Restricted access' : 'Not at this hub', hm.secure ? 'Open' : '—', '/specialized-services'],
    ['Cold chain', hm.cold ? 'Temperature controlled' : 'Not at this hub', hm.cold ? 'Open' : '—', '/specialized-services', hm.cold],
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
              <b className={`text-xl ${red ? 'text-[#ff6b6b]' : 'text-brand'}`}>{v}</b>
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
                  <span className="font-bold text-[#f1f1ee]">{t}</span>
                  <small>{sub}</small>
                  <b className="text-lg">{n}</b>
                </Link>
              )
            })}
            <Link to={to('outbound')} className={`col-span-full grid gap-0.5 rounded-lg border-[1.5px] px-2.5 py-3.5 text-center ${s.out ? 'border-[#d4a514] bg-[#3d3620] text-brand' : 'border-[#55565c] bg-[#2a2b30] text-[#9a9a94]'}`}>
              <span className="font-bold text-[#f1f1ee]">Outbound docks</span>
              <small>{hm.docks} docks · {s.out} shipments going out</small>
            </Link>
          </div>
        </div>
        <div className="grid gap-2">
          {hubBars(k, s).map(([l, v]) => (
            <div key={l} className="grid grid-cols-[1fr_auto] gap-1 text-[13px]">
              <span>{l}</span><b>{v}%</b>
              <i className="col-span-2 h-1.5 overflow-hidden rounded-[3px] bg-[#2f3036]"><em className="block h-full bg-brand" style={{ width: `${v}%` }} /></i>
            </div>
          ))}
        </div>
      </div>
      <Card title="Businesses served here">
        <Table cols={['Business', 'Shipments here#', 'Handling rules', 'Status']}>
          {BUS6.map(([b, n]) => {
            const on = hm.biz.includes(b)
            return (
              <tr key={b}>
                <Td><b>{n}</b><br /><small className="text-muted">{DESC[b]}</small></Td>
                <Td num>{on ? bizCount(b) ?? <small className="text-muted">not tracked</small> : '—'}</Td>
                <Td><small>{BRULE[b]}</small></Td>
                <Td><Badge tone={on ? 'g' : 'n'}>{on ? 'Served' : 'Not served'}</Badge></Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">One shared facility: the same docks, crew and scanners handle every business, while sorting, documents and custody follow each business’s own rules. Change the businesses served in Hub master.</p>
      </Card>
    </>
  )
}
