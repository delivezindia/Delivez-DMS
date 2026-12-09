import { ASSETS, astOf, crew, needA } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { gpsOf } from './services/fleet.js'
import { useFleet } from './components/parts.jsx'

/* ---------- Asset inventory ---------- */
export default function AssetInventory() {
  const { V, stations } = useFleet(false)
  const C = crew().filter((c) => stations.includes(c.stn))
  const rows = ASSETS.map(([k, l]) => {
    const need = C.filter((c) => needA(c, k))
    const A = need.map((c) => astOf(c, k))
    const iss = A.filter((a) => a.st === 'Issued').length
    return [l, 'Crew', iss + Math.ceil(need.length * 0.15), iss, Math.ceil(need.length * 0.15), A.filter((a) => a.cond === 'Worn' || a.st === 'Lost').length]
  })
  const hub = [['Handheld scanner', 6], ['Ring scanner', 4], ['Label printer', 2], ['Courier bag (reusable)', 60], ['Roll cage', 8]].map(([l, per], i) => {
    const tot = per * stations.length
    const use = Math.round(tot * 0.7)
    return [l, 'Hubs', tot, use, tot - use, Math.round(tot * (0.02 + i * 0.01))]
  })
  const gps = [['GPS tracker', 'Vehicles', V.length + 3, V.length, 3, V.filter((f) => gpsOf(f).st !== 'Online').length]]
  const all = [...rows, ...hub, ...gps]
  return (
    <>
      <PageHead title="Asset inventory" sub="Devices, scanners, bags, helmets and other assets across crew, hubs and vehicles." />
      <Kpis items={[{ v: all.reduce((a, r) => a + r[2], 0), l: 'Total assets' }, { v: all.reduce((a, r) => a + r[3], 0), l: 'Issued or in use' }, { v: all.reduce((a, r) => a + r[4], 0), l: 'In store' }, { v: all.reduce((a, r) => a + r[5], 0), l: 'Damaged, worn or faulty', tone: 'r' }]} />
      <Card title="By asset">
        <Table cols={['Asset', 'Held by', 'Total#', 'Issued or in use#', 'In store#', 'Damaged or faulty#']}>
          {all.map((r) => <tr key={r[0]}><Td>{r[0]}</Td><Td>{r[1]}</Td><Td num>{r[2]}</Td><Td num>{r[3]}</Td><Td num>{r[4]}</Td><Td num className={r[5] ? 'font-semibold text-accent' : ''}>{r[5]}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
