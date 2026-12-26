import { Link } from 'react-router-dom'
import { USE_API } from '@/config/env.js'
import { LiveManifests } from './components/LiveHub.jsx'
import { bagOf, crewId, dest, fo, gm, hubName, tripOrders, tripWt } from '@/data/hub.js'
import { VCAP } from '@/data/network.js'
import { Badge, Card, PageHead, Td } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { HT, Segment, UBar, useHub } from './components/parts.jsx'
import { HUB_UI } from './services/hubOps.js'
import { bump } from '@/data/store.js'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function ManifestManagement(props) {
  return USE_API ? <LiveManifests {...props} /> : <SampleManifestManagement {...props} />
}

function SampleManifestManagement() {
  const { MF, TR } = useHub()
  const mode = HUB_UI.mfSeg ?? 'ship'
  const setMode = (m) => { HUB_UI.mfSeg = m; bump() }
  const seg = <Segment value={mode} onChange={setMode} items={[['ship', 'Shipment manifests'], ['bag', 'Bag manifests'], ['veh', 'Vehicle manifests']]} />
  const mfs = MF.slice().reverse()
  const T = TR.slice(-40).reverse()
  const print = (doc, id) => <Link to={`/delivery-management/labels-and-documents?doc=${doc}&id=${id}`} className="font-semibold text-info">Print</Link>

  if (mode === 'ship')
    return (
      <>
        <PageHead title="Manifests" sub="Handover manifests with their trip and receipt status. Open one to print it." />
        {seg}
        <Card title={`${mfs.length} manifests`}>
          <HT cols={['Manifest', 'Created', 'From', 'To', 'Shipments#', 'COD#', 'Trip', 'Status', '']}>
            {mfs.map((m) => (
              <tr key={m.id}>
                <Td className="font-mono">{m.id}</Td><Td className="whitespace-nowrap">{fT(m.t)}</Td><Td>{m.fc}</Td><Td>{dest(m.to)}</Td><Td num>{m.ids.length}</Td>
                <Td num>{inr(m.ids.map(fo).reduce((a, o) => a + (o?.cod || 0), 0))}</Td><Td className="font-mono">{m.trip || '—'}</Td>
                <Td><Badge tone={m.st === 'Received' ? 'g' : 'y'}>{m.st}</Badge></Td>
                <Td>{print('mf', m.id)}</Td>
              </tr>
            ))}
          </HT>
        </Card>
      </>
    )
  if (mode === 'bag')
    return (
      <>
        <PageHead title="Bag manifests" sub="Each trip lists the bags it carries, with seals and weights." />
        {seg}
        <Card title={`${T.length} trips`}>
          <HT cols={['Trip', 'Lane', 'Bags', 'Shipments#', 'Weight#', 'Status', '']}>
            {T.map((t) => (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}</Td><Td>{hubName(t.from)} → {dest(t.to)}</Td>
                <Td>{(t.mfs || []).map(gm).filter(Boolean).map((m) => <div key={m.id} className="font-mono text-[13px]">{bagOf(m)} ({m.seal})</div>)}</Td>
                <Td num>{tripOrders(t).length}</Td><Td num>{(t.mfs || []).reduce((a, i) => a + (gm(i)?.wt || 0), 0).toFixed(1)} kg</Td><Td>{t.st}</Td><Td>{print('trip', t.id)}</Td>
              </tr>
            ))}
          </HT>
        </Card>
      </>
    )
  const byVeh = {}
  T.forEach((t) => (byVeh[t.veh] ??= []).push(t))
  return (
    <>
      <PageHead title="Vehicle manifests" sub="Each vehicle with its driver, crew ID, trip seals and what it carried." />
      {seg}
      <Card title={`${Object.keys(byVeh).length} vehicles`}>
        <HT cols={['Vehicle', 'Type', 'Driver · crew ID', 'Trips', 'Bags#', 'Load', '']}>
          {Object.entries(byVeh).map(([v, L]) => (
            <tr key={v}>
              <Td className="font-mono font-bold">{v}</Td><Td>{L[0].vt}</Td><Td>{L[0].drv}<br /><small className="font-mono text-muted">{crewId(L[0])}</small></Td>
              <Td>{L.map((t) => <div key={t.id} className="font-mono text-[13px]">{t.id} · seal {t.seal} · {t.st}</div>)}</Td>
              <Td num>{L.reduce((a, t) => a + (t.mfs || []).length, 0)}</Td>
              <Td className="min-w-[120px]"><UBar u={Math.round((tripWt(L[0]) / (VCAP[L[0].vt] || 5000)) * 100)} /></Td>
              <Td>{print('trip', L[0].id)}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}
