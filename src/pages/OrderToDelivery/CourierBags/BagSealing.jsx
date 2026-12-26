import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { MFS, bagOf, fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, Grid, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { HT } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { fT, plural } from '@/utils/format.js'
import { BAG_UI, bdest, openBags, sealApproved } from './services/bags.js'
import { useBags } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBagSealing } from './components/LiveBags.jsx'

const SEAL = /^[A-Z]{2}\d{6}$/

function SampleBagSealing({ readOnly }) {
  const net = useBags()
  const toast = useToast()
  const R = openBags(net).filter((m) => m.st === 'Ready to seal')
  const m = R.find((x) => x.id === BAG_UI.seal) ?? R[0]
  if (!m) return <><PageHead title="Bag sealing" sub="Seal number, photograph and supervisor approval before a bag is manifested." /><Empty>No bags waiting to be sealed. Close a bag in Bag filling first.</Empty></>
  BAG_UI.seal = m.id
  const f = (BAG_UI.sealF = BAG_UI.sealF?.m === m.id ? BAG_UI.sealF : { m: m.id, seal: '', ph: 0, sup: '', ok: 0 })
  const sups = crew().filter((c) => c.r === 'Supervisor' && STATIONS[c.stn]?.city === FCS[m.fc].city).map((c) => c.n)
  const set = (k, v) => {
    f[k] = k === 'seal' ? v.trim().toUpperCase() : v
    if (k === 'sup') f.ok = 0
    bump()
  }
  const chk = [
    ['Seal number', SEAL.test(f.seal), f.seal ? (SEAL.test(f.seal) ? f.seal : 'Format is two letters and six digits, e.g. BS512340') : 'Scan the tamper seal'],
    ['Photograph', !!f.ph, f.ph ? `Captured ${fT(f.ph)}` : 'Take a photo of the sealed bag and tag'],
    ['Supervisor approval', !!f.ok, f.ok ? `Approved by ${f.sup}` : 'Supervisor checks contents count and seal'],
  ]
  const go = () => {
    if (!f.ok || !f.ph || !SEAL.test(f.seal)) return
    if (MFS.some((x) => x.seal === f.seal)) return toast(`Seal ${f.seal} has already been used`, true)
    sealApproved(m, f)
    BAG_UI.sealF = null
    toast(`${bagOf(m)} sealed with ${m.seal} and manifested`)
  }

  return (
    <>
      <PageHead title="Bag sealing" sub="Seal number, photograph and supervisor approval before a bag is manifested. Once sealed, nothing can be added without an approved reopen." />
      <Card>
        <Field label="Bag">
          <select className={inputCls} value={m.id} onChange={(e) => { BAG_UI.seal = e.target.value; bump() }}>
            {R.map((x) => <option key={x.id} value={x.id}>{bagOf(x)} · {x.ids.length} shipments · {bdest(x.to)}</option>)}
          </select>
        </Field>
      </Card>
      <Grid>
        <Card title={`${bagOf(m)} · ${plural(m.ids.length, 'shipment')} · ${m.wt} kg`}>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Field label="Seal number"><input className={inputCls} placeholder="e.g. BS512340" value={f.seal} onChange={(e) => set('seal', e.target.value)} /></Field>
            <Field label="Supervisor">
              <select className={inputCls} value={f.sup} onChange={(e) => set('sup', e.target.value)}>
                <option value="">Select</option>
                {(sups.length ? sups : ['Hub supervisor']).map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          {!readOnly && (
            <div className="my-2 flex flex-wrap gap-2">
              <Button small onClick={() => { f.ph = Date.now(); bump() }}>{f.ph ? 'Retake photo' : 'Take photo'}</Button>
              <Button small disabled={!(f.sup && f.ph && !f.ok)} onClick={() => { if (!f.sup || !f.ph) return; f.ok = Date.now(); bump(); toast(`Approved by ${f.sup}`) }}>Supervisor approves</Button>
            </div>
          )}
          {!!f.ph && <div className="my-2 rounded-lg bg-[#1b1b1b] p-3 font-mono text-sm text-white">📷 {bagOf(m)} · seal {f.seal || '—'} · {fT(f.ph)}</div>}
          <ul className="my-2">
            {chk.map(([l, ok, d]) => <li key={l} className="border-b border-line py-1.5 text-sm"><b className={ok ? 'text-ok' : 'text-accent'}>{ok ? '✓' : '✕'} {l}</b> <small className="text-muted">{d}</small></li>)}
          </ul>
          {!readOnly && <Button variant="yellow" disabled={!chk.every((c) => c[1])} onClick={go}>Seal and manifest</Button>}
        </Card>
        <Card title="Contents">
          <HT cols={['Shipment', 'Destination', 'Weight#']}>
            {m.ids.map(fo).filter(Boolean).map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{STATIONS[o.stn].name}</Td><Td num>{o.wt} kg</Td></tr>)}
          </HT>
        </Card>
      </Grid>
    </>
  )
}

// api mode: the same screen on the WMS bags (through the DMS server)
export default function BagSealing(props) {
  return USE_API ? <LiveBagSealing {...props} /> : <SampleBagSealing {...props} />
}
