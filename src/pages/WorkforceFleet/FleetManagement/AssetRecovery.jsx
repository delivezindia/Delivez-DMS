import { bump } from '@/data/store.js'
import { Badge, Button, Card, Kpis, PageHead, useToast } from '@/components/ui'
import { recoveries } from './services/fleet.js'
import { useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveAssetRecovery } from './components/LiveFleetAssets.jsx'

/* ---------- Asset recovery ---------- */
function SampleAssetRecovery({ readOnly }) {
  useFleet(false)
  const toast = useToast()
  const R = recoveries().slice().reverse()
  return (
    <>
      <PageHead title="Asset recovery" sub="Getting company assets back when an employee leaves, absconds, or a vehicle leaves the fleet." />
      <Kpis items={[{ v: R.filter((r) => r.st === 'Open').length, l: 'Open cases' }, { v: R.filter((r) => r.st === 'Escalated to HR').length, l: 'Escalated to HR', tone: 'r' }, { v: R.reduce((a, r) => a + r.items.filter((x) => !x[1]).length, 0), l: 'Items outstanding' }]} />
      {R.map((r) => {
        const all = r.items.every((x) => x[1])
        return (
          <Card key={r.id} title={`${r.id} · ${r.who}`}>
            <p className="mb-2 text-[14.5px]"><Badge tone={r.st === 'Closed' ? 'g' : r.st === 'Open' ? 'y' : 'r'}>{r.st}</Badge> {r.why}</p>
            {r.items.map((x) => (
              <label key={x[0]} className="flex items-center gap-2 py-0.5 text-[14.5px]">
                <input type="checkbox" className="size-4" disabled={readOnly || r.st === 'Closed'} checked={!!x[1]} onChange={(e) => { x[1] = e.target.checked ? 1 : 0; bump() }} />
                {x[0]} {x[1] ? <span className="text-ok">recovered</span> : null}
              </label>
            ))}
            {!readOnly && r.st !== 'Closed' && (
              <div className="mt-3 flex gap-2">
                {all && <Button small variant="primary" onClick={() => { r.st = 'Closed'; bump(); toast('No-dues issued') }}>Close · issue no-dues</Button>}
                {r.st === 'Open' && <Button small onClick={() => { r.st = 'Escalated to HR'; bump(); toast('Sent to HRMS for full-and-final settlement') }}>Escalate to HR for recovery</Button>}
              </div>
            )}
          </Card>
        )
      })}
      <p className="text-[13.5px] text-muted">Unrecovered items are sent to HRMS for full-and-final settlement under company policy.</p>
    </>
  )
}

export default function AssetRecovery(props) {
  return USE_API ? <LiveAssetRecovery {...props} /> : <SampleAssetRecovery {...props} />
}
