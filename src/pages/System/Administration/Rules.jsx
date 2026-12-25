import { useEffect, useState } from 'react'
import { USE_API } from '@/config/env.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { SLA_H } from '@/data/network.js'
import { inr } from '@/utils/format.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { CHN, OPTS, setOpt } from '@/pages/OrderToDelivery/ExceptionsNdr/services/exceptions.js'
import { Card, Field, Grid, LinkBtn, PageHead, Table, Td, useToast } from '@/components/ui'
import { setRule, setSlaH } from './services/admin.js'
import { loadRules, saveNdrRule, saveSlaHours } from './services/adminRemote.js'
import { OPS, saveOpsRule } from './services/opsRules.js'
import { ChgInput, Frm, say } from './components/shared.jsx'

/* ---------- Rules (artifact ad-rules) ---------- */
// [key, label, input attributes]
const G = {
  Exceptions: [['maxAtt', 'Attempts before RTO', { min: 1, max: 5 }], ['respHrs', 'Customer reply window (h)', { min: 1 }]],
  Dispatch: [['maxDrops', 'Max drops per rider per day', { min: 1 }], ['codCap', 'COD cash cap per rider (₹)', { min: 0, step: 5000 }], ['gpsTol', 'POD GPS tolerance (km)', { min: 0.1, step: 0.1 }]],
  'Proof of delivery': [['photoCod', 'Photo needed for COD from (₹)', { min: 0, step: 500 }], ['sigVal', 'Signature needed from value (₹)', { min: 0, step: 1000 }]],
}
const CK = { Exceptions: ['autoRto', 'Move to RTO automatically after the last attempt'], 'Proof of delivery': ['otpAll', 'OTP required on every delivery'] }
// api mode: every rule here is the server's: "ndr.rules", "sla.delivery" and "ops.rules" (the other 7)
const NDR = new Set(['maxAtt', 'autoRto'])
const SRV = new Set([...NDR, ...OPS])

export default function Rules({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const [srv, setSrv] = useState(null) // { maxAtt, autoRto, hours } from the server
  const [busy, setBusy] = useState(false)
  const [lerr, setLerr] = useState('')
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!USE_API) return
    let live = true
    setLerr('')
    loadRules().then((r) => live && setSrv(r), (e) => live && setLerr(e.message || 'Could not load the rules'))
    return () => { live = false }
  }, [tick])
  const lock = USE_API && (!srv || busy) // nothing to change until the server's values are known, one save at a time
  const run = async (p, apply) => {
    setBusy(true)
    const r = await p
    setBusy(false)
    if (!r.err) setSrv((s) => apply(s, r))
    say(toast, r)
  }
  const srvVal = (k) => {
    const v = NDR.has(k) ? srv[k] : srv.ops[k]
    return typeof v === 'boolean' ? (v ? 1 : 0) : v
  }
  const ruleVal = (k) => (USE_API && SRV.has(k) ? (srv ? srvVal(k) : '') : RULE[k])
  const setR = (k, v) => {
    if (!USE_API || !SRV.has(k)) return say(toast, setRule(k, v))
    return NDR.has(k) ? run(saveNdrRule(k, v), (s, r) => ({ ...s, ...r.rule })) : run(saveOpsRule(k, v), (s, r) => ({ ...s, ops: r.ops }))
  }
  const slaVal = (k) => (USE_API ? (srv ? srv.hours[k] : '') : SLA_H[k])
  const setH = (k, v) => (USE_API ? run(saveSlaHours(k, v), (s, r) => ({ ...s, hours: r.hours })) : say(toast, setSlaH(k, v)))
  const off = (k) => readOnly || (USE_API && SRV.has(k) && lock)
  return (
    <>
      <PageHead title="Rules" sub="Business rules used across dispatch, exceptions and proof of delivery." />
      {lerr && <Card><p className="text-[14.5px] text-muted">{lerr} <LinkBtn onClick={() => setTick((t) => t + 1)}>Try again</LinkBtn></p></Card>}
      <Grid>
        {Object.entries(G).map(([g, L]) => (
          <Card key={g} title={g}>
            <Frm>
              {L.map(([k, l, x]) => <Field key={k} label={l}><ChgInput type="number" {...x} disabled={off(k)} value={ruleVal(k)} onCommit={(v) => setR(k, v)} /></Field>)}
            </Frm>
            {CK[g] && <label className="flex items-center gap-2 text-[14.5px]"><input type="checkbox" className="size-4" disabled={off(CK[g][0])} checked={!!ruleVal(CK[g][0])} onChange={(e) => setR(CK[g][0], e.target.checked)} /> <span>{CK[g][1]}</span></label>}
          </Card>
        ))}
        <Card title="Delivery SLAs (hours)">
          <Frm>
            {Object.keys(SLA_H).map((k) => <Field key={k} label={k}><ChgInput type="number" min={1} max={720} disabled={readOnly || lock} value={slaVal(k)} onCommit={(v) => setH(k, v)} /></Field>)}
          </Frm>
          <p className="text-[13.5px] text-muted">Applies to new orders.</p>
        </Card>
      </Grid>
      <Card title="Customer delivery options">
        <p className="mb-2.5 text-[13.5px] text-muted">Which options checkout and the failed-delivery link offer per business.</p>
        <Table cols={['Option', 'What the customer gets', 'Fee#', ...CHN]}>
          {OPTS.map((x, i) => (
            <tr key={x.k}>
              <Td><b>{x.k}</b></Td><Td>{x.d}</Td><Td num>{x.fee ? inr(x.fee) : 'Free'}</Td>
              {CHN.map((c, j) => <Td key={c}><input type="checkbox" className="size-4" disabled={readOnly} checked={!!x.c[j]} aria-label={`${x.k} for ${c}`} onChange={(e) => { setOpt(i, j, e.target.checked); toast('Delivery options saved') }} /></Td>)}
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
