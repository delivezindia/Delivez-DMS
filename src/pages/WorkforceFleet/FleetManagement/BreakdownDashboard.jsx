import { useState } from 'react'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { BD, BD_ISSUES, bd, fInfo, fv } from './services/fleet.js'
import { say, useFleet } from './components/parts.jsx'

/* ---------- Breakdown dashboard ---------- */
export default function BreakdownDashboard({ readOnly }) {
  const { V } = useFleet(false)
  const toast = useToast()
  const [f, setF] = useState({ v: '', iss: BD_ISSUES[0], loc: 'Hosur Road, near Bommanahalli' })
  const ids = new Set(V.map((x) => x.id))
  const B = BD().filter((b) => ids.has(b.veh)).slice().reverse()
  return (
    <>
      <PageHead title="Breakdown management" sub="Roadside assistance and replacement vehicles so a breakdown doesn't strand shipments." />
      <Kpis items={[{ v: B.filter((b) => b.st !== 'Resolved').length, l: 'Open breakdowns', tone: 'r' }, { v: B.filter((b) => b.rep).length, l: 'Replacements sent' }, { v: B.filter((b) => b.st === 'Resolved').length, l: 'Resolved' }]} />
      <Card title="Breakdowns">
        {B.length ? (
          <Table cols={['Ref', 'Vehicle', 'Where', 'Issue', 'Reported', 'Assistance', 'Replacement', 'Status', '']}>
            {B.map((b) => {
              const v = fv(b.veh)
              const i = v && fInfo(v)
              return (
                <tr key={b.id} className={b.st === 'Reported' ? '[&>td]:bg-[#fdeff0]' : ''}>
                  <Td className="font-mono">{b.id}</Td><Td className="font-mono text-[13px]">{b.veh}<br /><small className="font-sans text-muted">{v?.t}{i?.cur ? ` · ${i.cur.id}` : ''}</small></Td>
                  <Td>{b.loc}</Td><Td>{b.iss}</Td><Td>{fT(b.t)}</Td><Td>{b.rsa || '—'}</Td><Td className="font-mono text-[13px]">{b.rep || '—'}</Td>
                  <Td><Badge tone={b.st === 'Resolved' ? 'g' : b.st === 'Reported' ? 'r' : 'y'}>{b.st}</Badge></Td>
                  <Td>{!readOnly && b.st !== 'Resolved' && <div className="flex flex-col items-start gap-1">
                    {!b.rsa && <Button small variant="red" onClick={() => say(toast, bd.rsa(b))}>Send roadside help</Button>}
                    {!b.rep && <Button small onClick={() => say(toast, bd.replace(b))}>Send replacement</Button>}
                    {b.rsa && <Button small variant="primary" onClick={() => bd.resolve(b)}>Resolve</Button>}
                  </div>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No breakdowns</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">A replacement takes over the vehicle's open trip; the broken vehicle goes to the workshop.</p>
      </Card>
      {!readOnly && (
        <Card title="Report a breakdown">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Vehicle<select className={inputCls} value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })}><option value="">Select</option>{scopeVOpts(V)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Issue<select className={inputCls} value={f.iss} onChange={(e) => setF({ ...f, iss: e.target.value })}>{BD_ISSUES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-[13px] text-muted">Location<input className={inputCls} value={f.loc} onChange={(e) => setF({ ...f, loc: e.target.value })} /></label>
            <Button variant="red" onClick={() => say(toast, bd.report(f.v, f.iss, f.loc))}>Report</Button>
          </div>
        </Card>
      )}
    </>
  )
}

const scopeVOpts = (V) => V.slice(0, 80).map((f) => <option key={f.id} value={f.id}>{f.id} · {f.t}</option>)
