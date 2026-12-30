// Fleet management on live data (api mode): asset inventory and asset recovery. Same screens and wording as the
// reference. Rules live on the server (Backend src/dms/services/fleetRecovery.js): crew kit counts from Asset
// allocation; a recovery case opens when a rider or a vehicle is made inactive; recovering an item returns the kit
// or closes the vehicle's custody. Hub equipment and GPS devices read "—" until their screens are live.
import { useCallback } from 'react'
import { fleetApi } from '@/services/dmsApi.js'
import { useLive, useStep, Waiting } from '@/pages/OrderToDelivery/TransportManagement/components/LiveTransport.jsx'
import { Badge, Button, Card, Kpis, PageHead, Table, Td } from '@/components/ui'

const NA = '—'
const wait = (L, title, sub) => (!L.d ? <Waiting title={title} sub={sub} err={L.err} load={L.load} /> : null)
const n = (v) => (v == null ? NA : v)

/* ---------- Asset inventory ---------- */
export function LiveAssetInventory() {
  const fn = useCallback(() => fleetApi.assets(), [])
  const L = useLive(fn)
  const w = wait(L, 'Asset inventory', 'Devices, scanners, bags, helmets and other assets across crew, hubs and vehicles.')
  if (w) return w
  const rows = L.d.rows
  const sum = (k) => rows.reduce((a, r) => a + (r[k] ?? 0), 0)
  return (
    <>
      <PageHead title="Asset inventory" sub="Devices, scanners, bags, helmets and other assets across crew, hubs and vehicles." />
      <Kpis items={[{ v: sum('total'), l: 'Total assets' }, { v: sum('issued'), l: 'Issued or in use' }, { v: sum('store'), l: 'In store' }, { v: sum('bad'), l: 'Damaged, worn or faulty', tone: 'r' }]} />
      <Card title="By asset">
        <Table cols={['Asset', 'Held by', 'Total#', 'Issued or in use#', 'In store#', 'Damaged or faulty#']} empty>
          {rows.map((r) => <tr key={r.asset}><Td><b>{r.asset}</b></Td><Td>{r.held}</Td><Td num>{n(r.total)}</Td><Td num>{n(r.issued)}</Td><Td num>{n(r.store)}</Td><Td num className={r.bad ? 'font-semibold text-accent' : ''}>{n(r.bad)}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Crew assets per employee are in each Crew profile › Assets; hub stock in Hub Operations › Hub inventory; GPS devices in GPS devices.</p>
      </Card>
    </>
  )
}

/* ---------- Asset recovery ---------- */
export function LiveAssetRecovery({ readOnly }) {
  const fn = useCallback(() => fleetApi.recoveries(), [])
  const L = useLive(fn)
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Asset recovery', 'Getting company assets back when an employee leaves, absconds, or a vehicle leaves the fleet.')
  if (w) return w
  const R = L.d.cases
  return (
    <>
      <PageHead title="Asset recovery" sub="Getting company assets back when an employee leaves, absconds, or a vehicle leaves the fleet." />
      <Kpis items={[{ v: R.filter((r) => r.st === 'Open').length, l: 'Open cases' }, { v: R.filter((r) => r.st === 'Escalated to HR').length, l: 'Escalated to HR', tone: 'r' }, { v: R.reduce((a, r) => a + r.items.filter((x) => !x.done).length, 0), l: 'Items outstanding' }]} />
      {R.map((r) => {
        const all = r.items.every((x) => x.done)
        return (
          <Card key={r.id} title={`${r.id} · ${r.who}`}>
            <p className="mb-2 text-[14.5px]"><Badge tone={r.st === 'Closed' ? 'g' : r.st === 'Open' ? 'y' : 'r'}>{r.st}</Badge> {r.why}</p>
            {r.items.map((x) => (
              <label key={x.key} className="flex items-center gap-2 py-0.5 text-[14.5px]">
                <input type="checkbox" className="size-4" disabled={readOnly || r.st === 'Closed' || x.done || busy} checked={x.done} onChange={(e) => e.target.checked && go(() => fleetApi.recoverItem(r.id, x.key))} />
                {x.label} {x.done ? <span className="text-ok">recovered</span> : null}
              </label>
            ))}
            {!readOnly && r.st !== 'Closed' && (
              <div className="mt-3 flex gap-2">
                {all && <Button small variant="primary" disabled={busy} onClick={() => go(() => fleetApi.closeRecovery(r.id), (y) => y?.msg || '')}>Close · issue no-dues</Button>}
                {r.st === 'Open' && <Button small disabled={busy} onClick={() => go(() => fleetApi.escalateRecovery(r.id), (y) => y?.msg || '')}>Escalate to HR for recovery</Button>}
              </div>
            )}
          </Card>
        )
      })}
      <p className="text-[13.5px] text-muted">Unrecovered items are sent to HRMS for full-and-final settlement under company policy.</p>
    </>
  )
}
