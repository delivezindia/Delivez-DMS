import { useNavigate } from 'react-router-dom'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, Grid, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { EXC, EXT, EX_UI, excDue, excSync } from './services/exceptions.js'
import { USE_API } from '@/config/env.js'
import { LiveWorkflowSimulator } from './components/LiveExceptions.jsx'

export default function WorkflowSimulator(props) {
  return USE_API ? <LiveWorkflowSimulator {...props} /> : <SampleWorkflowSimulator {...props} />
}

function SampleWorkflowSimulator() {
  const navigate = useNavigate()
  const { user } = useAuth()
  // Build the case list here too, so a direct open or refresh shows the open cases.
  excSync(user?.name)
  const ty = EXT[EX_UI.sim] ? EX_UI.sim : 'Customer unavailable'
  const e = EXT[ty]
  const open = EXC.filter((c) => c.type === ty && c.st !== 'Closed')

  return (
    <>
      <PageHead title="Exception workflow simulator" sub="Each exception type has its own resolution path, evidence, approvals and deadline." />
      <Card>
        <label className="flex max-w-sm flex-col gap-1 text-[13.5px] text-muted">
          <span>Exception</span>
          <select className={inputCls} value={ty} onChange={(ev) => { EX_UI.sim = ev.target.value; bump() }}>{Object.keys(EXT).map((k) => <option key={k}>{k}</option>)}</select>
        </label>
      </Card>
      <Grid>
        <Card title="Workflow">
          <ol className="flex flex-col gap-2">
            {e.steps.map((s, i) => (
              <li key={s} className={`flex items-center gap-3 rounded-lg border p-3 ${i === 0 ? 'border-ink bg-brand/10' : 'border-line'}`}>
                <b>{i + 1}. {s}</b>
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Rules">
          <dl className="grid grid-cols-[170px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
            {[
              ['Reason code', e.code], ['Category', e.cat], ['Severity', e.sev], ['Resolve within', `${e.sla} h`],
              ['Evidence', e.ev.join(', ')], ['Allowed resolutions', e.res.map((r) => (e.ap[r] ? `${r} (${e.ap[r].toLowerCase()} approval)` : r)).join(', ')],
              ['Investigation', e.inv ? 'Root cause, corrective action and accountability required' : 'Not required'], ['Owning department', e.dept],
            ].map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </Card>
      </Grid>
      <Card title={`Open ${ty.toLowerCase()} cases`}>
        {open.length ? (
          <Table cols={['Case', 'Shipment', 'Due', '']}>
            {open.map((c) => (
              <tr key={c.id}>
                <Td className="font-mono">{c.id}</Td><Td>{fo(c.o) && <AwbLink o={fo(c.o)} />}</Td><Td className="whitespace-nowrap">{fT(excDue(c))}</Td>
                <Td><Button small onClick={() => navigate(`/exceptions-ndr/exception-cases/${c.id}`)}>Open</Button></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>None open</Empty>}
      </Card>
    </>
  )
}
