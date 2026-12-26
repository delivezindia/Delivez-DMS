import { useCallback, useEffect, useRef, useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Field, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { useAuth } from '@/context/AuthContext.jsx'
import { USE_API } from '@/config/env.js'
import { lastMileApi } from '@/services/dmsApi.js'
import { saveOpsRule } from '@/pages/System/Administration/services/opsRules.js'
import { inr } from '@/utils/format.js'
import { RULE, autoPlan, dpRun } from './services/dispatch.js'
import { useDsp } from './components/parts.jsx'
import { once } from './components/LiveLastMile.jsx'

// api mode: the plan and the run come from the server (same screen and wording); sample mode: the reference screen as it was
export default function AutoDispatch(props) {
  return USE_API ? <LiveAutoDispatch {...props} /> : <SampleAutoDispatch {...props} />
}

function Rules({ readOnly, onSaved }) {
  const toast = useToast()
  const setRule = async (k, v, el) => {
    if (readOnly) return toast('Not permitted', true)
    // api mode: saved on the server (Administration › Rules shares it); a refused value goes back to the saved one
    if (USE_API) {
      const r = await saveOpsRule(k, v)
      if (r.err && el) el.value = RULE[k]
      toast(r.err || r.msg, !!r.err)
      if (!r.err) onSaved?.()
      return
    }
    RULE[k] = +v
    bump()
    toast('Rule saved')
  }
  return (
    <Card title="Rules">
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Field label="Max drops per rider"><input type="number" min="1" className={inputCls} key={RULE.maxDrops} defaultValue={RULE.maxDrops} disabled={readOnly} onBlur={(e) => +e.target.value !== RULE.maxDrops && setRule('maxDrops', e.target.value, e.target)} /></Field>
        <Field label="COD cash cap per rider (₹)"><input type="number" step="5000" min="0" className={inputCls} key={RULE.codCap} defaultValue={RULE.codCap} disabled={readOnly} onBlur={(e) => +e.target.value !== RULE.codCap && setRule('codCap', e.target.value, e.target)} /></Field>
      </div>
      <p className="text-[13.5px] text-muted">Shipments are grouped by PIN code so each rider stays in one area; scheduled slots go first. Rules are shared with Administration › Rules.</p>
    </Card>
  )
}

const HEAD = { title: 'Auto-dispatch', sub: 'Distributes waiting shipments to riders by PIN code, capped by drops and COD cash per rider. Review the plan, then run it.' }
const COLS = ['Station', 'Rider', 'Already out#', 'Will get#', 'COD to carry#', 'PIN codes']

function SampleAutoDispatch({ readOnly }) {
  const { orders, stations } = useDsp()
  const { user } = useAuth()
  const toast = useToast()
  const plan = autoPlan(stations, orders)
  const waiting = orders.filter((o) => o.st === 'DS' && stations.includes(o.stn)).length
  const assigned = plan.reduce((a, p) => a + p.ids.length, 0)
  const run = () => {
    const r = dpRun(plan, user?.name ?? 'Dispatcher')
    toast(`${r.n} shipments dispatched${r.a ? ` · ${r.a} sent for approval` : ''}`)
  }

  return (
    <>
      <PageHead {...HEAD} />
      <Rules readOnly={readOnly} />
      <Card title="Plan">
        <p className="mb-2 text-[13.5px] text-muted">{assigned} of {waiting} waiting shipments can be assigned</p>
        <Table empty cols={COLS}>
          {plan.map((p) => (
            <tr key={p.stn + p.r}>
              <Td>{STATIONS[p.stn].name}</Td><Td>{p.r}</Td><Td num>{p.cur}</Td><Td num><b>{p.ids.length}</b></Td><Td num>{inr(p.cod)}</Td>
              <Td>{[...new Set(p.ids.map((id) => fo(id).pin))].join(', ')}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {!readOnly && <Button variant="primary" disabled={!plan.length} onClick={run}>Run auto-dispatch</Button>}
    </>
  )
}

function LiveAutoDispatch({ readOnly }) {
  const toast = useToast()
  const once1 = useRef(once()).current
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const seq = useRef(0)
  const load = useCallback(async () => {
    const my = ++seq.current
    setErr('')
    try {
      const d = await lastMileApi.autoPlan()
      if (my === seq.current) setData(d)
    } catch (e) {
      if (my === seq.current) setErr(e.message || 'Could not load')
    }
  }, [])
  useEffect(() => { load() }, [load])
  const plan = data?.rows || []
  const assigned = plan.reduce((a, p) => a + p.will, 0)
  const run = () => once1(async () => {
    try {
      const r = await lastMileApi.autoRun({})
      if (!r.dispatched && !r.sentForApproval && r.failed?.length) toast(r.failed[0].message, true)
      else toast(`${r.dispatched} shipments dispatched${r.sentForApproval ? ` · ${r.sentForApproval} sent for approval` : ''}`)
    } catch (e) { toast(e.message, true) }
    await load()
  })

  return (
    <>
      <PageHead {...HEAD} />
      <Rules readOnly={readOnly} onSaved={load} />
      <Card title="Plan">
        {!data ? <p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p> : (
          <>
            <p className="mb-2 text-[13.5px] text-muted">{assigned} of {data.waiting} waiting shipments can be assigned</p>
            <Table empty cols={COLS}>
              {plan.map((p) => (
                <tr key={`${p.hub.id}-${p.rider.code}`}>
                  <Td>{p.hub.name}</Td><Td>{p.rider.name}</Td><Td num>{p.out}</Td><Td num><b>{p.will}</b></Td><Td num>{inr(p.cod)}</Td>
                  <Td>{p.pincodes.join(', ')}</Td>
                </tr>
              ))}
            </Table>
          </>
        )}
      </Card>
      {!readOnly && <Button variant="primary" disabled={!plan.length} onClick={run}>Run auto-dispatch</Button>}
    </>
  )
}
