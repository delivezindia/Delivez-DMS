import { useNavigate } from 'react-router-dom'
import { NETWORK } from '@/data/network.js'
import { bagOf, gm, hubName } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Card, Empty, Kpis, LinkBtn, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { BAG_UI, caseOpen } from './services/bags.js'
import { useBags } from './components/parts.jsx'
import { hubList } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'

export default function BagReceiving({ readOnly }) {
  const { cityOK } = useBags()
  const toast = useToast()
  const navigate = useNavigate()
  const hubs = hubList(cityOK)
  if (!hubs.includes(BAG_UI.rcvHub)) BAG_UI.rcvHub = hubs.find((k) => k.includes('-') && !k.includes('FC')) ?? hubs[0]
  const k = BAG_UI.rcvHub
  const T = NETWORK.trips.filter((t) => t.to === k && ['Departed', 'Arrived'].includes(t.st) && t.mfs?.length).slice(-10)
  const rows = T.flatMap((t) => t.mfs.map(gm).filter(Boolean).map((m) => [m, t]))
  const recv = (m, v, demo) => {
    m.bscan = Date.now()
    m.bsealR = demo ? m.seal : v.trim().toUpperCase()
    m.bseal = m.bsealR === m.seal
    if (!m.bseal) caseOpen(m, 'Tamper', `Seal read ${m.bsealR} at receiving, expected ${m.seal}`)
    bump()
    toast(m.bseal ? `${bagOf(m)} received · seal verified` : `Seal mismatch on ${bagOf(m)} · investigation opened`, !m.bseal)
  }

  return (
    <>
      <PageHead
        title="Bag receiving"
        sub="Expected bags against bags received at the hub, with the seal read and verified on every bag."
        actions={<select aria-label="Hub" className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5" value={k} onChange={(e) => { BAG_UI.rcvHub = e.target.value; bump() }}>{hubs.map((h) => <option key={h} value={h}>{hubName(h)}</option>)}</select>}
      />
      <Kpis items={[{ v: rows.length, l: 'Expected' }, { v: rows.filter(([m]) => m.bscan).length, l: 'Received' }, { v: rows.filter(([m, t]) => t.st === 'Arrived' && !m.bscan).length, l: 'Arrived, not scanned' }, { v: rows.filter(([m]) => m.bseal === false).length, l: 'Seal mismatch', tone: rows.some(([m]) => m.bseal === false) ? 'r' : '' }]} />
      <Card title="Expected bags">
        {rows.length ? (
          <Table cols={['Bag', 'Trip', 'Vehicle status', 'Expected seal', 'Seal read', '']}>
            {rows.map(([m, t]) => (
              <tr key={m.id}>
                <Td className="font-mono">{bagOf(m)}<br /><small className="font-sans text-muted">{m.ids.length} shipments</small></Td>
                <Td className="font-mono">{t.id}</Td>
                <Td>{t.st === 'Arrived' ? `Arrived ${fT(t.arr)}` : `ETA ${fT(t.eta)}`}</Td>
                <Td className="font-mono">{m.seal}</Td>
                <Td>
                  {m.bscan ? (m.bseal === false ? <b className="text-accent">Mismatch: {m.bsealR}</b> : <b className="text-ok">Verified</b>) : t.st === 'Arrived' ? (
                    !readOnly && <span className="flex flex-col gap-1"><input className="min-h-9 w-36 rounded-md border border-line px-2 font-mono" placeholder="Scan seal" onKeyDown={(e) => e.key === 'Enter' && recv(m, e.currentTarget.value)} onBlur={(e) => e.target.value && recv(m, e.target.value)} /><LinkBtn className="text-xs" onClick={() => recv(m, '', true)}>use manifest seal (demo)</LinkBtn></span>
                  ) : <small className="text-muted">In transit</small>}
                </Td>
                <Td>{m.bscan && !m.deb && <LinkBtn onClick={() => { BAG_UI.dbg = m.id; navigate('/courier-bags/de-bagging') }}>De-bag</LinkBtn>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No bags expected at this hub. Choose a delivery station or gateway hub.</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">A seal that does not match the manifest opens a tamper investigation automatically.</p>
      </Card>
    </>
  )
}
