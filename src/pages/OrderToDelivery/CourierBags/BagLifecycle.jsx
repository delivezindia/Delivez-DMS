import { Link } from 'react-router-dom'
import { MFS, bagOf } from '@/data/hub.js'
import { Badge, Card, PageHead, Td } from '@/components/ui'
import { HT } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { CASES, assetOf, bagSt, bdest, btOf, caseSync } from './services/bags.js'
import { DocLink, P, useBags } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBagLifecycle } from './components/LiveBags.jsx'

const BOX = { y: 'border-[#c9a227] bg-brand', g: 'border-[#2a9d4b] bg-[#e3f4e8]', r: 'border-[#d64545] bg-[#fbe7e7]', '': 'border-[#c9a227] bg-[#fbf6dd]' }
const Box = ({ n, t, s, to, c = '' }) => (
  <Link to={`${P}${to}`} className={`block w-full max-w-[380px] rounded-lg border-2 px-4 py-2.5 text-center text-ink ${BOX[c]}`}>
    <b className="block font-display text-[26px] font-extrabold leading-none">{n}</b><span className="block font-bold">{t}</span>{s && <small className="text-[#444]">{s}</small>}
  </Link>
)
const Arrow = () => <i className="h-[18px] w-[3px] bg-[#b8962e]" />

function SampleBagLifecycle() {
  useBags()
  caseSync()
  const M = MFS.filter((m) => m.ids.length || m.st === 'Open')
  const c = {
    open: M.filter((m) => ['Open', 'Ready to seal'].includes(m.st)).length,
    seal: M.filter((m) => m.st === 'Closed' && !m.trip).length,
    tr: M.filter((m) => ['Loaded', 'In transit'].includes(m.st) || (m.st === 'Closed' && m.trip)).length,
    rcv: M.filter((m) => m.st === 'Received' && !m.deb && !m.xd).length,
    done: M.filter((m) => m.deb || m.rec || m.xd).length,
    disc: CASES.filter((x) => x.st !== 'Closed').length,
  }
  return (
    <>
      <PageHead title="Courier bag lifecycle" sub="Every bag from creation to de-bagging, with the checks at each step and discrepancies sent for investigation." />
      <div className="mb-[18px] flex flex-col items-center">
        <Box n={c.open} t="Create courier bag" s="Open or waiting to seal" to="build-board" c="y" /><Arrow />
        <Box n={c.open} t="Scan and consolidate shipments" s="Destination and capacity checked on every scan" to="build-board" /><Arrow />
        <Box n={c.seal} t="Close, seal and manifest" s="Sealed, waiting for a vehicle" to="dynamic-routing" /><Arrow />
        <Box n={c.tr} t="Hub transfer" s="On a trip" to="custody-trail" c="y" /><Arrow />
        <div className="grid w-full max-w-[760px] grid-cols-2 gap-4 border-t-[3px] border-[#b8962e] pt-[18px]">
          <div className="flex justify-center"><Box n={c.rcv} t="Receive and de-bag" s={`${c.done} completed`} to="de-bagging" c="g" /></div>
          <div className="flex justify-center"><Box n={c.disc} t="Discrepancy investigation" s="Open cases" to="bag-investigation" c="r" /></div>
        </div>
      </div>
      <Card title="Bag register">
        <HT cols={['Bag', 'Type', 'Seal', 'From → to', 'Shipments#', 'Weight#', 'Trip', 'Status', '']}>
          {M.slice(-30).reverse().map((m) => {
            const bad = m.rec && !m.rec.ok
            const s = bagSt(m)
            return (
              <tr key={m.id}>
                <Td className="font-mono">{bagOf(m)}<br /><small>{assetOf(m)}</small></Td><Td>{btOf(m)}</Td><Td className="font-mono">{m.seal || '—'}</Td>
                <Td>{m.fc} → {bdest(m.to)}</Td><Td num>{m.ids.length}</Td><Td num>{m.wt} kg</Td><Td className="font-mono">{m.trip || '—'}</Td>
                <Td><Badge tone={bad ? 'r' : s === 'Reconciled' ? 'g' : 'y'}>{bad ? 'Discrepancy' : m.deb ? 'De-bagged' : s}</Badge></Td>
                <Td><DocLink t="mf" id={m.id}>Tag</DocLink></Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}

// api mode: the same screen on the WMS bags (through the DMS server)
export default function BagLifecycle(props) {
  return USE_API ? <LiveBagLifecycle {...props} /> : <SampleBagLifecycle {...props} />
}
