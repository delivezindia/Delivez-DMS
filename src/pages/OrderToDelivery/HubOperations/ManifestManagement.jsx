import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { MFS, bagOf, bagSt, crewId, dest, fo, gm, tripOrders, tripWt } from '@/data/hub.js'
import { VCAP } from '@/data/network.js'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { Bar, Segment, useHub } from './components/parts.jsx'

export default function ManifestManagement() {
  const { trips, cityOK } = useHub()
  const [mode, setMode] = useState('ship')
  const seg = <Segment value={mode} onChange={setMode} items={[['ship', 'Shipment manifests'], ['bag', 'Bag manifests'], ['veh', 'Vehicle manifests']]} />
  const mfs = MFS.filter((m) => cityOK(m.fc.split('-')[0])).slice().reverse()
  const T = trips.filter((t) => t.mfs?.length).slice(-40).reverse()
  const print = (to) => <Link to={to} className="font-semibold text-info">Print</Link>

  if (mode === 'ship')
    return (
      <>
        <PageHead title="Manifests" sub="Handover manifests with their trip and receipt status. Open one to print it." />
        {seg}
        <Card title={`${mfs.length} manifests`}>
          <Table cols={['Manifest', 'Created', 'From', 'To', 'Shipments#', 'COD#', 'Trip', 'Status', '']}>
            {mfs.map((m) => (
              <tr key={m.id}>
                <Td className="font-mono">{m.id}</Td><Td className="whitespace-nowrap">{fT(m.t)}</Td><Td>{m.fc}</Td><Td>{dest(m.to)}</Td><Td num>{m.ids.length}</Td>
                <Td num>{inr(m.ids.map(fo).reduce((a, o) => a + (o?.cod || 0), 0))}</Td><Td className="font-mono">{m.trip || 'not planned'}</Td>
                <Td><Badge tone={m.st === 'Received' ? 'g' : 'y'}>{bagSt(m)}</Badge></Td>
                <Td>{print('/hub-operations/trip-manifest')}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      </>
    )
  if (mode === 'bag')
    return (
      <>
        <PageHead title="Bag manifests" sub="Each trip lists the bags it carries, with seals and weights." />
        {seg}
        <Card title={`${T.length} trips`}>
          <Table cols={['Trip', 'Lane', 'Bags', 'Shipments#', 'Weight#', 'Status', '']}>
            {T.map((t) => (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}</Td><Td>{t.from} → {STATIONS[t.to]?.name ?? t.to}</Td>
                <Td>{t.mfs.map(gm).filter(Boolean).map((m) => <div key={m.id} className="font-mono text-[13px]">{bagOf(m)} ({m.seal})</div>)}</Td>
                <Td num>{tripOrders(t).length}</Td><Td num>{tripWt(t)} kg</Td><Td>{t.st}</Td><Td>{print('/hub-operations/trip-manifest')}</Td>
              </tr>
            ))}
          </Table>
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
        <Table cols={['Vehicle', 'Type', 'Driver · crew ID', 'Trips', 'Bags#', 'Load', '']}>
          {Object.entries(byVeh).map(([v, L]) => (
            <tr key={v}>
              <Td className="font-mono">{v}</Td><Td>{L[0].vt}</Td><Td>{L[0].drv} · {crewId(L[0])}</Td>
              <Td>{L.map((t) => <div key={t.id} className="text-[13px]">{t.id} · seal {t.seal} · {t.st}</div>)}</Td>
              <Td num>{L.reduce((a, t) => a + t.mfs.length, 0)}</Td>
              <Td className="min-w-[110px]"><Bar pct={(tripWt(L[0]) / (VCAP[L[0].vt] || 5000)) * 100} /></Td>
              <Td>{print('/hub-operations/trip-manifest')}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
