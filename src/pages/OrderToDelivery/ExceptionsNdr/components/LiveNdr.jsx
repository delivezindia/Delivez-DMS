// NDR queue and RTO approval on live data (api mode). Same screens and wording as the reference; the rules
// (attempt limit, who may return early, auto RTO) live on the server (Backend src/dms/services/exceptions.js).
import { useCallback, useEffect, useRef, useState } from 'react'
import { exceptionsApi, lastMileApi, trackingApi } from '@/services/dmsApi.js'
import { StatusBadge } from '@/components/ui/Badge.jsx'
import { Badge, Button, Card, Empty, Field, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, fT, inr } from '@/utils/format.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { permOf } from '@/config/permissions.js'
import { HubSel, once, useHubs } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveLastMile.jsx'
import { CHN, OPTS, RE_DAYS, SLOTS_RE, setOpt } from '../services/exceptions.js'

const FILTER = 'dms_ndr_hub'

/* open NDRs of the chosen hub (or every hub in scope) */
function useNdr() {
  const { hubs } = useHubs()
  const [f, setF] = useState(() => sessionStorage.getItem(FILTER) || '')
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const seq = useRef(0)
  const load = useCallback(async () => {
    const my = ++seq.current
    setErr('')
    try {
      const d = await exceptionsApi.ndr(f ? { hubId: f } : {})
      if (my === seq.current) setData(d)
    } catch (e) { if (my === seq.current) setErr(e.message || 'Could not load the NDR queue') }
  }, [f])
  useEffect(() => { load() }, [load])
  const pick = (v) => { sessionStorage.setItem(FILTER, v); setF(v) }
  const sel = hubs && hubs.length > 1 && <HubSel hubs={hubs} k={hubs.some((h) => String(h.id) === f) ? f : ''} onPick={pick} all="All stations" />
  return { data, err, load, sel }
}

/* one decision on an NDR; the server answers with the message to show */
const useAct = (load, toast) => {
  const run = useRef(once()).current
  return (n, body, after, msg) => run(async () => {
    try {
      const r = await exceptionsApi.act(n.id, body)
      const wms = r.wms && !r.wms.toSender ? (r.wms.wmsReturnNo ? ` · WMS return ${r.wms.wmsReturnNo}` : ' · WMS return pending') : ''
      // closed in OMS meanwhile (delivered, cancelled…): nothing was done, the server says what happened
      if (r.action && r.action !== body.action) toast(r.message || `${n.awb || n.orderId} is closed in OMS`)
      else toast(msg ? `${msg}${wms}` : `${body.action === 'rto' ? `${n.awb || n.orderId} return to origin` : body.action === 'station_pickup' ? `${n.awb || n.orderId} moved to counter pickup` : body.action === 'address_change' ? 'Address updated' : `${n.awb || n.orderId} back in the station queue`}${wms}`, body.action === 'rto')
      after?.()
      await load()
    } catch (e) {
      if (after) throw e
      toast(e.message, true)
    }
  })
}

export function LiveFailedDeliveries({ readOnly }) {
  const toast = useToast()
  const { data, err, load, sel } = useNdr()
  const [dlg, setDlg] = useState(null) // { k: 're' | 'addr', o }
  const [f, setF] = useState({})
  const [derr, setDerr] = useState('')
  const act = useAct(load, toast)
  const L = data?.rows || []
  const max = data?.rule?.maxAttempts || 3
  const close = () => { setDlg(null); setDerr('') }
  const go = () => {
    const o = dlg.o
    if (dlg.k === 'addr' && f.addr.trim().length < 10) return setDerr('Enter the full new address')
    const body = dlg.k === 're' ? { action: 'reattempt', day: f.day, slot: f.slot } : { action: 'address_change', address: f.addr.trim(), landmark: f.lm.trim(), day: RE_DAYS[0] }
    act(o, body, close).catch((e) => setDerr(e.message))
  }

  return (
    <>
      <PageHead title={`${L.length} undelivered shipments need a decision`} sub={`Non-delivery reports from riders. Apply the customer's choice: re-attempt in a slot, collect from the station, correct the address, or return to origin. ${['', 'One', 'Two', 'Three', 'Four', 'Five'][max] || max} failed attempt${max === 1 ? '' : 's'} trigger RTO automatically.`} actions={sel} />
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <Card title="NDR queue">
        {!data ? <p className="text-[14.5px] text-muted">Loading…</p> : L.length ? (
          <Table cols={['AWB', 'Consignee', 'Reason', 'Attempts#', 'Customer response', 'Action']}>
            {L.map((o) => (
              <tr key={o.id}>
                <Td><span className="font-mono">{o.awb || o.orderId}</span>{o.awb && <small className="ml-1 font-mono text-muted">{o.orderId}</small>}<br /><small className="text-muted">{o.hub?.name}</small></Td>
                <Td>{o.consignee}<br /><small className="text-muted">{o.phoneMasked}</small></Td>
                <Td>{o.reason}<br /><small className="text-muted">{fT(o.at)}</small></Td>
                <Td className="text-right">{o.attempt} of {max}</Td>
                <Td>{o.customerReply ? o.customerReply : <small className="text-muted">Awaiting reply to SMS/WhatsApp link</small>}</Td>
                <Td>{!readOnly && (
                  <div className="flex flex-wrap gap-1.5">
                    <Button small variant="primary" onClick={() => { setDlg({ k: 're', o }); setF({ day: RE_DAYS[0], slot: SLOTS_RE[0] }) }}>Re-attempt</Button>
                    <Button small onClick={() => act(o, { action: 'station_pickup' })}>Station pickup</Button>
                    <Button small onClick={() => { setDlg({ k: 'addr', o }); setF({ addr: o.street ?? o.address, lm: '' }) }}>Change address</Button>
                    <Button small onClick={() => act(o, { action: 'rto' })}>RTO</Button>
                  </div>
                )}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No open NDRs</Empty>}
      </Card>
      <Card title="Customer delivery options">
        <p className="mb-2.5 text-[13.5px] text-muted">Which options the checkout and NDR link offer for each business. Saved for this browser.</p>
        <Table cols={['Option', 'What the customer gets', 'Fee#', ...CHN]}>
          {OPTS.map((x, i) => (
            <tr key={x.k}>
              <Td><b>{x.k}</b></Td><Td>{x.d}</Td><Td className="text-right">{x.fee ? inr(x.fee) : 'Free'}</Td>
              {CHN.map((ch, j) => <Td key={ch}><input type="checkbox" className="size-4" disabled={readOnly} checked={!!x.c[j]} aria-label={`${x.k} for ${ch}`} onChange={(e) => { setOpt(i, j, e.target.checked); toast('Delivery options saved') }} /></Td>)}
            </tr>
          ))}
        </Table>
      </Card>
      {dlg && (
        <Modal title={dlg.k === 're' ? `Re-attempt ${dlg.o.awb || dlg.o.orderId}` : `Change address · ${dlg.o.awb || dlg.o.orderId}`} onClose={close} footer={<Button variant="primary" onClick={go}>{dlg.k === 're' ? 'Schedule re-attempt' : 'Update and re-attempt'}</Button>}>
          {dlg.k === 're' ? (
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Field label="Date"><select className={inputCls} value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })}>{RE_DAYS.map((x) => <option key={x}>{x}</option>)}</select></Field>
              <Field label="Slot"><select className={inputCls} value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}>{SLOTS_RE.map((x) => <option key={x}>{x}</option>)}</select></Field>
            </div>
          ) : (
            <>
              <Field label="Address"><input className={inputCls} maxLength={300} value={f.addr} onChange={(e) => { setF({ ...f, addr: e.target.value }); setDerr('') }} /></Field>
              <Field label="Landmark"><input className={inputCls} maxLength={120} placeholder="Near…" value={f.lm} onChange={(e) => setF({ ...f, lm: e.target.value })} /></Field>
            </>
          )}
          {derr && <p className="mt-2 text-[14px] font-semibold text-accent">{derr}</p>}
        </Modal>
      )}
    </>
  )
}

export function LiveRtoApproval({ readOnly }) {
  const toast = useToast()
  const { data, err, load, sel } = useNdr()
  const act = useAct(load, toast)
  const L = data?.rows || []
  const max = data?.rule?.maxAttempts || 3
  return (
    <>
      <PageHead title="RTO approval" sub="Delivery attempts, customer refusal and the reason before a shipment is returned to origin." actions={sel} />
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <Card title="Candidates">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Returns to origin before the attempt limit need supervisor approval.</p>
        {!data ? <p className="text-[14.5px] text-muted">Loading…</p> : L.length ? (
          <Table cols={['Shipment', 'Attempts#', 'Last reason', 'Refused', '', '']}>
            {L.map((o) => (
              <tr key={o.id}>
                <Td><span className="font-mono">{o.awb || o.orderId}</span>{o.awb && <small className="ml-1 font-mono text-muted">{o.orderId}</small>}<br /><small className="text-muted">{o.consignee}</small></Td>
                <Td num>{o.attempt} of {max}</Td>
                <Td>{o.reason}</Td>
                <Td>{o.refused ? <Badge tone="r">Yes</Badge> : 'No'}</Td>
                <Td>{!readOnly && <Button small onClick={() => act(o, { action: 'reattempt', day: RE_DAYS[0] }, undefined, 'Back in the dispatch queue')}>Reattempt</Button>}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => act(o, { action: 'rto' })}>Approve RTO</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No shipments waiting for an RTO decision</Empty>}
      </Card>
    </>
  )
}

/* Re-attempts: shipments that failed once and are back in the queue; "Add to" puts one on the least-loaded rider's sheet */
export function LiveReattempts({ readOnly }) {
  const toast = useToast()
  const { user } = useAuth()
  // putting a shipment on a rider's sheet is a dispatch action (the server asks for Last-mile dispatch edit)
  const canDispatch = !readOnly && permOf(user?.role, 'lastmile-dispatch') === 'edit'
  const [d, setD] = useState(null)
  const [riders, setRiders] = useState({}) // hubId → riders
  const [err, setErr] = useState('')
  const run = useRef(once()).current
  const load = useCallback(async () => {
    setErr('')
    try {
      const x = await trackingApi.reattempts()
      const hubs = [...new Set(x.rows.filter((r) => r.st === 'DS').map((r) => r.hub.id))]
      const rs = await Promise.all(hubs.map((h) => lastMileApi.riders({ hubId: h, status: 'active' }).then((y) => [h, y.rows], () => [h, []])))
      setRiders(Object.fromEntries(rs))
      setD(x)
    } catch (e) { setErr(e.message || 'Could not load re-attempts') }
  }, [])
  useEffect(() => { load() }, [load])
  const L = d?.rows || []
  const max = d?.rule?.maxAttempts || 3
  const sug = (o) => (riders[o.hub.id] || []).filter((r) => r.code !== o.triedOnOpenSheetOf).sort((a, b) => a.onRun - b.onRun)[0]
  const add = (o, r) => run(async () => {
    try {
      const x = await lastMileApi.dispatch({ hubId: o.hub.id, riderCode: r.code, orderIds: [o.orderId] })
      toast(`${o.awb || o.orderId} → ${r.name} (${x.runNo})`)
      await load()
    } catch (e) { toast(e.message, true) }
  })
  return (
    <>
      <PageHead title={`${L.length} re-attempts`} sub="Shipments that failed once and are back in the queue, with the customer’s new slot where given." />
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <Card title="Re-attempts">
        <Table empty cols={['Shipment', 'Attempt', 'Last failure', 'New slot', 'Station', 'Status', '']}>
          {L.map((o) => {
            const r = sug(o)
            return (
              <tr key={o.orderId}>
                <Td><span className="font-mono">{o.awb || o.orderId}</span>{o.awb && <small className="ml-1 font-mono text-muted">{o.orderId}</small>}<br /><small className="text-muted">{o.consignee}</small></Td>
                <Td>{Math.min(o.attempts + 1, max)} of {max}</Td><Td>{o.lastFail}</Td><Td>{o.slot ? `${o.reattemptOn ? `${fD(`${o.reattemptOn}T00:00`)} · ` : ''}${o.slot}` : 'Next run'}</Td><Td>{o.hub?.name}</Td>
                <Td><StatusBadge st={o.st} /></Td>
                <Td>{o.st === 'DS' && canDispatch && (r ? <Button small variant="primary" onClick={() => add(o, r)}>Add to {r.name}</Button> : <small className="text-muted">{o.triedOnOpenSheetOf ? 'Close the current run sheet first' : 'No rider at this station'}</small>)}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
