import { STATIONS } from '@/config/scope.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Button, Card, Empty, Field, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { RULE, autoPlan, dpRun } from './services/dispatch.js'
import { useDsp } from './components/parts.jsx'

export default function AutoDispatch({ readOnly }) {
  const { orders, stations } = useDsp()
  const { user } = useAuth()
  const toast = useToast()
  const plan = autoPlan(stations, orders)
  const waiting = orders.filter((o) => o.st === 'DS' && !o.hold && !o.dapp).length
  const assigned = plan.reduce((a, p) => a + p.ids.length, 0)
  const setRule = (k, v) => {
    if (readOnly) return toast('Not permitted', true)
    RULE[k] = Math.max(k === 'maxDrops' ? 1 : 0, +v || 0)
    bump()
    toast('Rule saved')
  }
  const run = () => {
    const r = dpRun(plan, user?.name ?? 'Dispatcher')
    toast(`${r.n} shipments dispatched${r.a ? ` · ${r.a} sent for approval` : ''}`)
  }

  return (
    <>
      <PageHead title="Auto-dispatch" sub="Distributes waiting shipments to riders by PIN code, capped by drops and COD cash per rider. Review the plan, then run it." />
      <Grid cols="g21">
        <Card title="Plan">
          {plan.length ? (
            <Table cols={['Station', 'Rider', 'Already out#', 'Will get#', 'COD to carry#', 'PIN codes']}>
              {plan.map((p) => (
                <tr key={p.stn + p.r}>
                  <Td>{STATIONS[p.stn].name}</Td><Td>{p.r}</Td><Td num>{p.cur}</Td><Td num><b>{p.ids.length}</b></Td><Td num>{inr(p.cod)}</Td>
                  <Td className="font-mono text-[13px]">{[...new Set(p.ids.map((id) => fo(id).pin))].join(', ')}</Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>Nothing to dispatch</Empty>}
          <p className="mt-2 text-[13.5px] text-muted">{assigned} of {waiting} waiting shipments can be assigned</p>
          {!readOnly && <Button variant="primary" className="mt-3" disabled={!plan.length} onClick={run}>Run auto-dispatch</Button>}
        </Card>
        <Card title="Rules">
          <Field label="Max drops per rider"><input type="number" min="1" className={inputCls} defaultValue={RULE.maxDrops} disabled={readOnly} onBlur={(e) => +e.target.value !== RULE.maxDrops && setRule('maxDrops', e.target.value)} /></Field>
          <Field label="COD cash cap per rider (₹)"><input type="number" step="5000" min="0" className={inputCls} defaultValue={RULE.codCap} disabled={readOnly} onBlur={(e) => +e.target.value !== RULE.codCap && setRule('codCap', e.target.value)} /></Field>
          <p className="text-[13.5px] text-muted">Shipments are grouped by PIN code so each rider stays in one area; scheduled slots go first. Rules are shared with Administration › Rules.</p>
        </Card>
      </Grid>
    </>
  )
}
