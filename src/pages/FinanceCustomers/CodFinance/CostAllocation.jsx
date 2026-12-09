import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { DRV, SHARED, allocM, drvW, setAlloc } from './services/finance.js'
import { sel, useFin } from './components/parts.jsx'

/* ---------- Internal cost allocation ---------- */
export default function CostAllocation({ readOnly }) {
  const { stations } = useFin()
  const all = Object.keys(STATIONS)
  const share = (pool, k) => {
    const d = allocM(pool)
    const tot = all.reduce((a, s) => a + drvW(s, d), 0)
    return tot ? drvW(k, d) / tot : 0
  }
  const totPool = SHARED.reduce((a, p) => a + p[1], 0)
  return (
    <>
      <PageHead title="Internal cost allocation" sub="Shared infrastructure costs spread across stations by a driver you choose, so station and business profitability carry their fair share." />
      <Card title="Shared costs this month">
        <Table cols={['Cost pool', 'Monthly#', 'Allocate by']}>
          {SHARED.map(([p, m]) => <tr key={p}><Td>{p}</Td><Td num>{inr(m)}</Td><Td><select className={sel} disabled={readOnly} value={allocM(p)} onChange={(e) => setAlloc(p, e.target.value)} aria-label={`Driver for ${p}`}>{Object.entries(DRV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Td></tr>)}
        </Table>
      </Card>
      <Card title="Allocated to stations">
        <Table cols={['Station', ...SHARED.map((p) => `${p[0]}#`), 'Total#', 'Per shipment#']}>
          {stations.map((k) => {
            const v = SHARED.map(([p, m]) => m * share(p, k))
            const tot = v.reduce((a, b) => a + b, 0)
            const n = NETWORK.orders.filter((o) => o.stn === k).length * 4
            return <tr key={k}><Td>{STATIONS[k].name}</Td>{v.map((x, i) => <Td key={SHARED[i][0]} num>{inr(x)}</Td>)}<Td num><b>{inr(tot)}</b></Td><Td num>{n ? inr(tot / n) : '—'}</Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Total pool {inr(totPool)} a month across all {all.length} stations; per shipment uses about four weeks of the station's current volume. Floor area is per station; shipment volume and headcount come from live data.</p>
      </Card>
    </>
  )
}
