import { useState } from 'react'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { NETWORK } from '@/data/network.js'
import { lcAgo } from '@/pages/OrderToDelivery/CourierBags/components/parts.jsx'
import { BD, BD_ISSUES, bd, fv } from './services/fleet.js'
import { say, useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBreakdownDashboard } from './components/LiveFleetOps.jsx'

/* ---------- Breakdown dashboard ---------- */
function SampleBreakdownDashboard({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const [f, setF] = useState({ v: '', iss: BD_ISSUES[0], loc: 'Hosur Road, near Bommanahalli' })
  const B = BD().slice().reverse()
  const vSel = V.some((x) => x.id === f.v) ? f.v : V[0]?.id ?? ''
  return (
    <>
      <PageHead title="Breakdown management" sub="Roadside assistance and replacement vehicles so a breakdown doesn't strand shipments." />
      <Kpis items={[{ v: B.filter((b) => b.st !== 'Resolved').length, l: 'Open breakdowns', tone: 'r' }, { v: B.filter((b) => b.rep).length, l: 'Replacements sent' }, { v: B.filter((b) => b.st === 'Resolved').length, l: 'Resolved' }]} />
      <Card title="Breakdowns">
          <Table empty cols={['Ref', 'Vehicle', 'Where', 'Issue', 'Reported', 'Assistance', 'Replacement', 'Status', '']}>
            {B.map((b) => {
              const v = fv(b.veh)
              const t = NETWORK.trips.find((x) => x.veh === b.veh && x.st !== 'Arrived')
              return (
                <tr key={b.id} className={b.st !== 'Resolved' ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td className="font-mono">{b.id}</Td><Td className="font-mono text-[13px]">{b.veh}<br /><small className="font-sans text-muted">{v?.t ?? ''}{t ? ` · ${t.id}` : ''}</small></Td>
                  <Td>{b.loc}</Td><Td>{b.iss}</Td><Td>{lcAgo(b.t)} ago</Td><Td>{b.rsa || '—'}</Td><Td className="font-mono text-[13px]">{b.rep || '—'}</Td>
                  <Td><Badge tone={b.st === 'Resolved' ? 'g' : b.st === 'Reported' ? 'r' : 'y'}>{b.st}</Badge></Td>
                  <Td className="whitespace-nowrap">{!readOnly && b.st !== 'Resolved' && <div className="flex gap-1">
                    {!b.rsa && <Button small variant="red" onClick={() => say(toast, bd.rsa(b))}>Send roadside help</Button>}
                    {!b.rep && <Button small onClick={() => say(toast, bd.replace(b))}>Send replacement</Button>}
                    {b.rsa && <Button small onClick={() => bd.resolve(b)}>Resolve</Button>}
                  </div>}</Td>
                </tr>
              )
            })}
          </Table>
      </Card>
      {!readOnly && (
        <Card title="Report a breakdown">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Vehicle<select className={inputCls} value={vSel} onChange={(e) => setF({ ...f, v: e.target.value })}>{V.slice(0, 80).map((x) => <option key={x.id} value={x.id}>{x.id}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Issue<select className={inputCls} value={f.iss} onChange={(e) => setF({ ...f, iss: e.target.value })}>{BD_ISSUES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-[13px] text-muted">Location<input className={inputCls} value={f.loc} onChange={(e) => setF({ ...f, loc: e.target.value })} /></label>
            <Button variant="primary" onClick={() => say(toast, bd.report(vSel, f.iss, f.loc))}>Report</Button>
          </div>
        </Card>
      )}
    </>
  )
}

// api mode: the live screen (components/LiveFleetOps.jsx); otherwise the reference sample
export default function BreakdownDashboard(props) {
  return USE_API ? <LiveBreakdownDashboard {...props} /> : <SampleBreakdownDashboard {...props} />
}
