import { USE_API } from '@/config/env.js'
import { LiveBagReceiving } from './components/LiveBagsHub.jsx'
import { useNavigate } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK } from '@/data/network.js'
import { bagOf, gm, hubCity, hubName } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Card, Empty, Kpis, LinkBtn, PageHead, Td, useToast } from '@/components/ui'
import { HT, Sub, beep } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { fT, plural } from '@/utils/format.js'
import { BAG_UI, caseOpen, hubOf } from './services/bags.js'
import { P, useBags } from './components/parts.jsx'

export default function BagReceiving(props) {
  return USE_API ? <LiveBagReceiving {...props} /> : <SampleBagReceiving {...props} />
}

function SampleBagReceiving({ readOnly }) {
  const { cityOK } = useBags()
  const toast = useToast()
  const navigate = useNavigate()
  const H = [...Object.keys(FCS), ...Object.keys(HUBS), ...Object.keys(STATIONS)].filter((k) => cityOK(hubCity(k)))
  const k = H.includes(BAG_UI.rcvHub) ? BAG_UI.rcvHub : H.find((x) => STATIONS[x]) || H[0]
  BAG_UI.rcvHub = k
  const T = NETWORK.trips.filter((t) => (t.to === k || (HUBS[k] && hubOf(t.to) === k && t.kind === 'Line-haul')) && ['Departed', 'Arrived'].includes(t.st)).slice(-10).reverse()
  const B = T.flatMap((t) => (t.mfs || []).map(gm).filter(Boolean).map((m) => [t, m]))
  const read = (m, raw) => {
    const v = raw.trim().toUpperCase()
    if (!v || m.bscan) return
    if (readOnly) return toast('Not allowed for this role', true)
    m.bscan = Date.now()
    m.bsealR = v
    m.bseal = v === m.seal
    if (!m.bseal) caseOpen(m, 'Tamper', `Seal read ${v} at receiving, expected ${m.seal}`)
    beep(m.bseal)
    bump()
    toast(m.bseal ? `${bagOf(m)} received · seal verified` : `Seal mismatch on ${bagOf(m)} · investigation opened`, !m.bseal)
  }
  const demo = (m) => {
    Object.assign(m, { bscan: Date.now(), bseal: true, bsealR: m.seal })
    bump()
    toast(`${bagOf(m)} received · seal verified`)
  }

  return (
    <>
      <PageHead
        title="Bag receiving"
        sub="Expected bags against bags received at the hub, with the seal read and verified on every bag."
        actions={<select aria-label="Hub" className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5" value={k ?? ''} onChange={(e) => { BAG_UI.rcvHub = e.target.value; bump() }}>{H.map((x) => <option key={x} value={x}>{hubName(x)}</option>)}</select>}
      />
      <Kpis items={[
        { v: B.length, l: 'Expected' },
        { v: B.filter(([, m]) => m.bscan).length, l: 'Received' },
        { v: B.filter(([t, m]) => t.st === 'Arrived' && !m.bscan).length, l: 'Arrived, not scanned' },
        { v: B.filter(([, m]) => m.bseal === false).length, l: 'Seal mismatch', tone: 'r' },
      ]} />
      <Card title="Expected bags">
        <Sub>A seal that does not match the manifest opens a tamper investigation automatically.</Sub>
        {B.length ? (
          <HT cols={['Bag', 'Trip', 'Vehicle status', 'Expected seal', 'Seal read', '']}>
            {B.map(([t, m]) => (
              <tr key={t.id + m.id} className={m.bseal === false ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{bagOf(m)}<br /><small className="font-sans">{plural(m.ids.length, 'shipment')}</small></Td>
                <Td className="font-mono">{t.id}</Td>
                <Td>{t.st === 'Arrived' ? `Arrived ${fT(t.arr)}` : `ETA ${fT(t.eta)}`}</Td>
                <Td className="font-mono">{m.seal}</Td>
                <Td>
                  {m.bscan ? (m.bseal === false ? <span className="font-semibold text-accent">Mismatch: {m.bsealR}</span> : <span className="font-semibold text-ok">Verified</span>)
                    : t.st === 'Arrived' ? readOnly ? <small>Awaiting seal scan</small> : (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <input aria-label={`Seal for ${bagOf(m)}`} placeholder="Scan seal" className="min-h-9 w-[150px] rounded-md border-[1.5px] border-line px-2" onBlur={(e) => read(m, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && read(m, e.currentTarget.value)} />
                        <LinkBtn onClick={() => demo(m)}>use manifest seal (demo)</LinkBtn>
                      </span>
                    ) : <small>In transit</small>}
                </Td>
                <Td>{m.bscan && !readOnly && <LinkBtn onClick={() => { Object.assign(BAG_UI, { dbg: m.id, dbs: new Set(), dbx: [], dbseal: '' }); navigate(`${P}de-bagging`) }}>De-bag</LinkBtn>}</Td>
              </tr>
            ))}
          </HT>
        ) : <Empty>No bags expected at this hub. Choose a delivery station or gateway hub.</Empty>}
      </Card>
    </>
  )
}
