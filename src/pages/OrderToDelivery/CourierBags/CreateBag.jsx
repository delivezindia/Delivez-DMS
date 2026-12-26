import { useNavigate } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { MFS, SEQ, bagOf, isHL, mfDest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Field, Grid, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { HT, KV, Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { BAG_UI, BT, assetOf, bdest, createBag, nextHub } from './services/bags.js'
import { P, useBags } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveCreateBag } from './components/LiveBags.jsx'

function SampleCreateBag({ readOnly }) {
  const { O, cityOK } = useBags()
  const toast = useToast()
  const navigate = useNavigate()
  const H = Object.keys(FCS).filter((k) => cityOK(FCS[k].city))
  const f = (BAG_UI.bgf = BAG_UI.bgf && H.includes(BAG_UI.bgf.fc) ? BAG_UI.bgf : { fc: H[0] || 'BLR-FC1', to: '', bt: 'Small', bc: '' })
  const set = (k, v) => {
    f[k] = v
    if (k === 'fc') f.to = ''
    bump()
  }
  const free = (o) => o.fc === f.fc && o.st === 'RTD' && !o.bagO && !isHL(o)
  const dests = [...new Set(O.filter(free).map(mfDest))]
  const city = FCS[f.fc]?.city
  const allD = [...new Set([...dests, ...Object.keys(STATIONS).filter((k) => STATIONS[k].city === city), ...Object.keys(HUBS).filter((h) => h !== city)])]
  const wait = f.to ? O.filter((o) => free(o) && mfDest(o) === f.to).length : 0
  const c = BT[f.bt]
  const create = () => {
    if (!f.to) return
    const bcv = (f.bc || '').trim().toUpperCase()
    if (bcv && MFS.some((m) => assetOf(m) === bcv && !m.deb && !m.rec && !m.xd && m.ids.length)) return toast(`${bcv} is already in use on another bag`, true)
    const m = createBag(f.fc, f.to, f.bt, bcv)
    BAG_UI.bgf = { fc: f.fc, to: '', bt: f.bt, bc: '' }
    BAG_UI.fill = m.id
    toast(`${bagOf(m)} created for ${bdest(m.to)} · asset ${m.asset}`)
    navigate(`${P}bag-filling`)
  }

  return (
    <>
      <PageHead title="Create bag" sub="Register a reusable bag for a lane: bag barcode, bag type, source hub and destination hub." />
      <Grid>
        <Card title="New bag">
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Field label="Bag barcode"><input className={inputCls} value={f.bc} onChange={(e) => set('bc', e.target.value)} placeholder={`BG${SEQ.mf + 1} (scan the reusable bag tag or leave blank)`} /></Field>
            <Field label="Bag type"><select className={inputCls} value={f.bt} onChange={(e) => set('bt', e.target.value)}>{Object.keys(BT).map((b) => <option key={b}>{b}</option>)}</select></Field>
            <Field label="Source hub"><select className={inputCls} value={f.fc} onChange={(e) => set('fc', e.target.value)}>{H.map((k) => <option key={k} value={k}>{FCS[k].name}</option>)}</select></Field>
            <Field label="Destination hub">
              <select className={inputCls} value={f.to} onChange={(e) => set('to', e.target.value)}>
                <option value="">Select</option>
                {allD.map((k) => <option key={k} value={k}>{bdest(k)}{dests.includes(k) ? ' · shipments waiting' : ''}</option>)}
              </select>
            </Field>
          </div>
          <div className="mb-3">
            <KV rows={[['Capacity', `${c.n} shipments · ${c.wt} kg · ${c.vol} m³`], ['Shipments waiting for this lane', f.to ? wait : '—'], ['Next hub', f.to ? bdest(nextHub({ fc: f.fc, to: f.to }).nh) : '—']]} />
          </div>
          {!readOnly && <Button variant="primary" disabled={!f.to} onClick={create}>Create bag</Button>}
        </Card>
        <Card title="Bag types">
          <Sub>B2B pallets act as master containers that can hold other bags.</Sub>
          <HT cols={['Type', 'Shipments#', 'Weight#', 'Volume#']}>
            {Object.entries(BT).map(([k, v]) => <tr key={k}><Td><b>{k}</b></Td><Td num>{v.n}</Td><Td num>{v.wt} kg</Td><Td num>{v.vol} m³</Td></tr>)}
          </HT>
        </Card>
      </Grid>
    </>
  )
}

// api mode: the same screen on the WMS bags (through the DMS server)
export default function CreateBag(props) {
  return USE_API ? <LiveCreateBag {...props} /> : <SampleCreateBag {...props} />
}
