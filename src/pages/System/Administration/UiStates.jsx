import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { OFFLINE } from '@/data/security.js'
import { bump } from '@/data/store.js'
import { fT } from '@/utils/format.js'
import { permOf } from '@/config/permissions.js'
import { Button, Card, Empty, Field, Grid, PageHead, Table, Td, inputCls } from '@/components/ui'
import { MCQ } from '@/pages/InsightsGovernance/SecurityRisk/services/security.js'
import { dlq } from '@/pages/System/Integrations/services/integrations.js'
import { ADM_UI, UIS, roleName } from './services/admin.js'
import { useMe } from './components/shared.jsx'

/* ---------- UI states ---------- */
const Box = ({ tone, title, children }) => (
  <div className={`rounded-lg border-l-4 p-3 ${{ r: 'border-accent bg-[#fde8e9]', y: 'border-brand bg-brand-soft', b: 'border-info bg-[#e8eefc]', n: 'border-line bg-panel-2' }[tone]}`}>
    <b>{title}</b>
    <div className="mt-1 text-[14px]">{children}</div>
  </div>
)

function Preview({ k, role, orders }) {
  const t = Date.now()
  const pend = MCQ.find((q) => q.st === 'Pending')
  const sync = dlq().find((d) => d.st === 'Failed')
  const o = orders.find((x) => x.awb) ?? { awb: 'DZ5020001234' }
  switch (k) {
    case 'loading': return <div><div className="grid gap-2">{[100, 100, 60].map((w, i) => <div key={i} className="h-3 animate-pulse rounded bg-panel-2" style={{ width: `${w}%` }} />)}</div><p className="mt-2 text-[13.5px] text-muted">Loading {orders.length} shipments · step 2 of 3: applying filters</p></div>
    case 'empty': return <div className="text-center"><Empty>No pickups scheduled for today</Empty><Link to="/pickup-management/pickup-requests"><Button small className="mt-2">Create pickup request</Button></Link></div>
    case 'nores': return <div><p>No shipments match “DZ99999”.</p><Button small>Clear filters</Button></div>
    case 'valid': return <div className="grid gap-2"><Field label="Pincode"><input className={`${inputCls} border-accent`} readOnly value="5600" /><small className="text-accent">Pincode must be 6 digits, e.g. 560034</small></Field><Field label="Weight"><input className={`${inputCls} border-accent`} readOnly value="-2" /><small className="text-accent">Weight must be more than 0 kg</small></Field></div>
    case 'server': return <Box tone="r" title="Something went wrong while saving.">Error reference <span className="font-mono">ERR-{new Date(t).toISOString().slice(0, 10).replace(/-/g, '')}-4F2A</span>. Nothing was changed. You can try again safely.</Box>
    case 'offline': return <Box tone="y" title={OFFLINE.on ? 'DMS is offline now.' : 'You are offline.'}>You can keep scanning, capturing POD and closing run sheets. Changes sync automatically when you reconnect. <Link className="font-semibold underline" to="/offline-continuity/offline-operations">Offline operations</Link></Box>
    case 'gps': return <Box tone="y" title="GPS signal stale">Last known location: Koramangala 5th Block at {fT(t - 14 * 6e4)} (14 minutes ago).</Box>
    case 'perm': return <Box tone="n" title={permOf(role, 'cod-finance') === 'edit' ? 'Your role can approve COD write-offs.' : 'You cannot approve COD write-offs.'}>Your role ({roleName(role)}) has {permOf(role, 'cod-finance')} access to COD & Finance. A city operations manager or finance executive can approve.</Box>
    case 'pend': return pend ? <Box tone="y" title="Pending approval">{pend.ty}: {pend.d} · requested by {pend.by} at {fT(pend.t)} · <Link className="font-semibold underline" to="/security-risk/maker-checker">{pend.id}</Link></Box> : <Box tone="y" title="Pending approval">Nothing is waiting for a checker right now; this is how a waiting request appears.</Box>
    case 'sync': return sync ? <Box tone="b" title="Synchronisation pending">Waiting for {sync.sys.toUpperCase()} to accept <span className="font-mono">{sync.ev}</span> · {sync.err}. <Link className="font-semibold underline" to="/integrations/failed-transactions">Failed transactions</Link></Box> : <Box tone="b" title="Synchronisation pending">Nothing is waiting to sync right now.</Box>
    case 'dup': return <Box tone="r" title="Duplicate scan">Package {o.awb}-001 was already scanned at {fT(t - 9 * 6e4)}. A warning tone plays.</Box>
    case 'conc': return <Box tone="y" title="This record changed while you were editing.">Another user updated the delivery slot 1 minute ago.<div className="mt-2 flex gap-2"><Button small>Reload latest</Button><Button small>Compare and merge</Button></div></Box>
    case 'part': return <div><Box tone="y" title="18 of 20 shipments reassigned." /><Table cols={['Shipment', 'Result']}>{[['DZ5020001201', '✓ Reassigned'], ['DZ5020001202', '✗ Already out for delivery'], ['DZ5020001203', '✗ Blocked by WMS']].map((r) => <tr key={r[0]}><Td className="font-mono">{r[0]}</Td><Td>{r[1]}</Td></tr>)}</Table></div>
    default: return <p className="text-[13.5px] text-muted">Choose a state.</p>
  }
}

export default function UiStates() {
  const { orders } = useNetwork()
  const { role } = useMe()
  const d = ADM_UI.psd
  return (
    <>
      <PageHead title="Operational UI states" sub="How every screen behaves when things are loading, empty, failing or waiting. Pending approval, synchronisation, offline and permission previews use the live state." />
      <Grid cols="g21">
        <Card title="States">
          <Table cols={['UI state', 'Expected experience', '']}>
            {UIS.map(([k, n, x]) => <tr key={k} className={d === k ? 'bg-brand-soft/60' : ''}><Td><b>{n}</b></Td><Td className="text-[13.5px]">{x}</Td><Td><Button small onClick={() => { ADM_UI.psd = k; bump() }}>Preview</Button></Td></tr>)}
          </Table>
        </Card>
        <Card title={d ? UIS.find((x) => x[0] === d)[1] : 'Preview'} sticky>
          <Preview k={d} role={role} orders={orders} />
        </Card>
      </Grid>
    </>
  )
}
