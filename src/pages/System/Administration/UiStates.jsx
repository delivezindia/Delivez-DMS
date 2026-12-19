import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { fT } from '@/utils/format.js'
import { beep } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Button, Card, Empty, Field, Grid, PageHead, Table, Td, inputCls } from '@/components/ui'
import { ADM_UI, UIS, dK, roleName } from './services/admin.js'
import { useMe } from './components/shared.jsx'

/* ---------- Operational UI states (artifact pf-states) ---------- */
const Box = ({ tone, title, children }) => (
  <div className={`rounded-lg border-l-4 p-3 ${{ r: 'border-accent bg-[#fde8e9]', y: 'border-brand bg-brand-soft', b: 'border-info bg-[#e8eefc]', n: 'border-line bg-panel-2' }[tone]}`}>
    <b>{title}</b>
    {children && <div className="mt-1 text-[14px]">{children}</div>}
  </div>
)
const pick = (k) => { ADM_UI.psd = k; if (k === 'dup') beep(false); bump() }

function Preview({ k, role }) {
  const t = Date.now()
  switch (k) {
    case 'loading': return <div><div className="grid gap-2">{[100, 100, 60].map((w, i) => <div key={i} className="h-3 animate-pulse rounded bg-panel-2" style={{ width: `${w}%` }} />)}</div><p className="mt-2 text-[13.5px] text-muted">Loading 1,240 shipments · step 2 of 3: applying filters</p></div>
    case 'empty': return <div><Empty>No pickups scheduled for today</Empty><div className="mt-2 flex justify-center"><Link to="/pickup-management/pickup-requests"><Button small>Create pickup request</Button></Link></div></div>
    case 'nores': return <div><p>No shipments match “DZ99999”.</p><Button small className="mt-2" onClick={() => pick('')}>Clear filters</Button></div>
    case 'valid': return <div><Field label="Pincode"><input className={`${inputCls} border-accent`} readOnly value="5600" /><small className="text-accent">Pincode must be 6 digits, e.g. 560034</small></Field><Field label="Weight"><input className={`${inputCls} border-accent`} readOnly value="-2" /><small className="text-accent">Weight must be more than 0 kg</small></Field></div>
    case 'server': return <Box tone="r" title="Something went wrong while saving."><p>Error reference <span className="font-mono">ERR-{dK()}-4F2A</span>. Nothing was changed. You can try again safely.</p><Button small className="mt-2" onClick={() => pick('')}>Try again</Button></Box>
    case 'offline': return <Box tone="y" title="You are offline.">You can keep scanning, capturing POD and closing run sheets. Changes sync automatically when you reconnect.</Box>
    case 'gps': return <Box tone="y" title="GPS signal stale">Last known location: Koramangala 5th Block at {fT(t - 14 * 6e4)} (14 minutes ago).</Box>
    case 'perm': return <Box tone="n" title="You cannot approve COD write-offs.">Your role ({roleName(role)}) can view them. A City operations manager or Finance executive can approve.</Box>
    case 'pend': return <Box tone="y" title="Pending approval">Interception of DZ5020001234 is waiting for Ravi Shankar (City operations manager) · requested 12 minutes ago.</Box>
    case 'sync': return <Box tone="b" title="Synchronisation pending">Waiting for Delivez WMS to confirm event <span className="font-mono">shipment.staged</span> · sent {fT(t - 2 * 6e4)}.</Box>
    case 'dup': return <Box tone="r" title="Duplicate scan">Package DZ5020001234-001 was already scanned at 14:02. A warning tone plays.</Box>
    case 'conc': return <Box tone="y" title="This record changed while you were editing.">Meena Pillai updated the delivery slot 1 minute ago.<div className="mt-2 flex flex-wrap gap-2"><Button small onClick={() => pick('')}>Reload latest</Button><Button small onClick={() => pick('')}>Compare and merge</Button></div></Box>
    case 'part': return <div><Box tone="y" title="18 of 20 shipments reassigned." /><Table cols={['Shipment', 'Result']}>{[['DZ5020001201', '✓ Reassigned'], ['DZ5020001202', '✗ Already out for delivery'], ['DZ5020001203', '✗ Blocked by WMS']].map((r) => <tr key={r[0]}><Td className="font-mono">{r[0]}</Td><Td>{r[1]}</Td></tr>)}</Table></div>
    default: return <p className="text-[13.5px] text-muted">Choose a state.</p>
  }
}

export default function UiStates() {
  useNetwork()
  const { role } = useMe()
  const d = ADM_UI.psd
  return (
    <>
      <PageHead title="Operational UI states" sub="How every screen behaves when things are loading, empty, failing or waiting. Select a state to preview it." />
      <Grid cols="g21">
        <Card title="States">
          <Table cols={['UI state', 'Expected experience', '']}>
            {UIS.map(([k, n, x]) => <tr key={k} className={d === k ? 'bg-brand-soft/60' : ''}><Td><b>{n}</b></Td><Td><small>{x}</small></Td><Td><Button small onClick={() => pick(k)}>Preview</Button></Td></tr>)}
          </Table>
        </Card>
        <Card title={d ? UIS.find((x) => x[0] === d)[1] : 'Preview'} sticky>
          <Preview k={d} role={role} />
        </Card>
      </Grid>
    </>
  )
}
