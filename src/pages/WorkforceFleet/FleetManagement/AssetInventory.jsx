import { ASSETS, astOf, crew } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { HINVT, hubInv } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { gpsOf, h01 } from './services/fleet.js'
import { useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveAssetInventory } from './components/LiveFleetAssets.jsx'

/* ---------- Asset inventory (artifact fl-asset) ---------- */
function SampleAssetInventory() {
  const { V, scopeStns: sts } = useFleet(false)
  const C = crew().filter((c) => sts.includes(c.stn))
  const rows = [
    ...ASSETS.map(([k, l]) => {
      const iss = C.map((c) => astOf(c, k)).filter((a) => a.st === 'Issued')
      const store = Math.round(sts.length * (3 + h01(`${k}st`) * 6))
      return [l, 'Crew asset', iss.length + store, iss.length, store, iss.filter((a) => a.cond === 'Worn').length]
    }),
    ...HINVT.filter(([c]) => ['scan', 'ring', 'prn', 'bag', 'cage'].includes(c)).map(([c, l]) => {
      const I = sts.map((k) => hubInv(k)[c])
      return [l, 'Hub equipment', I.reduce((a, x) => a + x.tot, 0), I.reduce((a, x) => a + x.use, 0), I.reduce((a, x) => a + x.tot - x.use - x.dmg, 0), I.reduce((a, x) => a + x.dmg, 0)]
    }),
    ['GPS devices', 'Vehicle telematics', V.length + 3, V.length, 3, V.filter((f) => gpsOf(f).st !== 'Online').length],
  ]
  const sum = (n) => rows.reduce((a, r) => a + r[n], 0)
  return (
    <>
      <PageHead title="Asset inventory" sub="Devices, scanners, bags, helmets and other assets across crew, hubs and vehicles." />
      <Kpis items={[{ v: sum(2), l: 'Total assets' }, { v: sum(3), l: 'Issued or in use' }, { v: sum(4), l: 'In store' }, { v: sum(5), l: 'Damaged, worn or faulty', tone: 'r' }]} />
      <Card title="By asset">
        <Table cols={['Asset', 'Held by', 'Total#', 'Issued or in use#', 'In store#', 'Damaged or faulty#']} empty>
          {rows.map((r) => <tr key={r[0]}><Td><b>{r[0]}</b></Td><Td>{r[1]}</Td><Td num>{r[2]}</Td><Td num>{r[3]}</Td><Td num>{r[4]}</Td><Td num className={r[5] ? 'font-semibold text-accent' : ''}>{r[5]}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Crew assets per employee are in each Crew profile › Assets; hub stock in Hub Operations › Hub inventory; GPS devices in GPS devices.</p>
      </Card>
    </>
  )
}

export default function AssetInventory(props) {
  return USE_API ? <LiveAssetInventory {...props} /> : <SampleAssetInventory {...props} />
}
