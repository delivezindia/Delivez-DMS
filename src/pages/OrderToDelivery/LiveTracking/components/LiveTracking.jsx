// Shipment tracking and chain of custody on live data (api mode). Same screens and wording as the reference; the
// journey is built on the server from the OMS order, its WMS leg and every DMS event (Backend src/dms/services/tracking.js).
import { useCallback, useEffect, useRef, useState } from 'react'
import { ST } from '@/data/network.js'
import { trackingApi } from '@/services/dmsApi.js'
import { StatusBadge } from '@/components/ui/Badge.jsx'
import { Badge, Button, Card, Empty, LinkBtn, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { STEPS } from '../services/tracking.js'

const KEY = 'dms_track_q'

/* the shipment typed in (kept for the session, shared by tracking and custody) */
export function useTrack() {
  const [q, setQ] = useState(() => sessionStorage.getItem(KEY) || '')
  const [o, setO] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [recent, setRecent] = useState([])
  const seq = useRef(0)
  const look = useCallback(async (v) => {
    const code = String(v || '').trim()
    sessionStorage.setItem(KEY, code)
    setQ(code)
    setErr('')
    if (!code) return setO(null)
    const my = ++seq.current
    setBusy(true)
    try {
      const d = await trackingApi.track(code)
      if (my === seq.current) setO(d)
    } catch (e) {
      if (my === seq.current) { setO(null); setErr(e.status === 404 || /not found/i.test(e.message) ? `No shipment found for ${code}` : e.message) }
    } finally { if (my === seq.current) setBusy(false) }
  }, [])
  useEffect(() => {
    if (q) look(q)
    trackingApi.recent().then((d) => setRecent(d.rows), () => {})
    // first load only
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return { q, o, err, busy, look, recent }
}

export function LiveShipmentTracking() {
  const { q: q0, o, err, busy, look, recent } = useTrack()
  const [q, setQ] = useState(q0)
  const si = o ? (o.st === 'RTO' ? -1 : STEPS.findIndex(([, L]) => L.includes(o.st))) : -1

  return (
    <>
      <PageHead title="Shipment tracking" sub="Look up any shipment by AWB or order number for the full journey and current position." />
      <Card>
        <div className="flex flex-wrap gap-2">
          <input className={`${inputCls} max-w-md font-mono`} placeholder="AWB or order number" maxLength={80} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && look(q)} />
          <Button variant="primary" onClick={() => look(q)}>Track</Button>
        </div>
        {!q0 && recent.length > 0 && (
          <p className="mt-2 text-[14px] text-muted">Try {recent.map((x, i) => <span key={x.orderId}>{i > 0 && ', '}<LinkBtn className="font-mono" onClick={() => { setQ(x.awb || x.orderId); look(x.awb || x.orderId) }}>{x.awb || x.orderId}</LinkBtn></span>)}</p>
        )}
      </Card>
      {busy && !o && <Card><p className="text-[14.5px] text-muted">Loading…</p></Card>}
      {err && <Empty>{err}</Empty>}
      {o && (
        <Card>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-mono text-2xl font-bold">{o.awb || o.orderId}</h2>
              <p className="text-[14px] text-muted">{o.customer} · {o.city} {o.pincode}{o.awb ? <> · <span className="font-mono">{o.orderId}</span></> : ''}</p>
            </div>
            <StatusBadge st={o.st} />
          </div>
          <ol className="mb-4 grid grid-cols-5 gap-1">
            {STEPS.map(([l], i) => (
              <li key={l} className={`rounded-lg border-t-4 px-2 py-1.5 text-center text-[13px] font-semibold ${i < si ? 'border-ok text-ok' : i === si ? 'border-ink bg-brand' : 'border-line text-muted'}`}>{l}</li>
            ))}
          </ol>
          {o.st === 'RTO' && <p className="mb-3 font-semibold text-accent">Returning to origin</p>}
          <dl className="mb-4 grid grid-cols-[150px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
            <dt className="text-muted">Expected by</dt><dd>{o.slaDue ? fT(o.slaDue) : o.expected || '—'} {o.late && <Badge tone="r">Late</Badge>}</dd>
            <dt className="text-muted">Current location</dt><dd>{o.location}</dd>
            {o.st === 'OFD' && <><dt className="text-muted">Rider</dt><dd>{o.rider}</dd></>}
            <dt className="text-muted">Tracking link</dt><dd className="font-mono">delivez.com/track/{o.awb || o.orderId}</dd>
          </dl>
          <ul className="flex flex-col gap-3 border-l-2 border-line pl-4">
            {o.events.slice().reverse().map((e, i) => (
              <li key={i} className="text-[14px]"><b>{ST[e.s]?.[0] ?? e.s}</b> · <small className="text-muted">{fT(e.t)}</small><br />{e.note}<br /><small className="text-muted">{e.loc}</small></li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}

export function LiveChainOfCustody() {
  const { q: q0, o, err, look, recent } = useTrack()
  const [q, setQ] = useState(q0)
  useEffect(() => { if (!q0 && recent[0]) { const v = recent[0].awb || recent[0].orderId; setQ(v); look(v) } }, [q0, recent, look])
  const box = (
    <input aria-label="AWB" className={`${inputCls} w-[220px] font-mono`} placeholder="AWB or order number" maxLength={80} value={q}
      onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && look(q)} onBlur={() => q.trim() && q.trim() !== q0 && look(q)} />
  )
  if (!o) return <><PageHead title="Chain of custody" actions={box} />{err ? <Empty>{err}</Empty> : <Empty>{q0 ? 'Loading…' : 'No shipments in scope'}</Empty>}</>
  return (
    <>
      <PageHead
        title={`Chain of custody · ${o.awb || o.orderId}`}
        sub="Every handover from fulfilment centre to customer, with who held the shipment and the seal or scan that proves it. Gaps over 12 hours are flagged."
        actions={box}
      />
      <Card title={`${o.customer} · ${ST[o.st]?.[0] ?? o.st}`}>
        <Table cols={['#', 'Custodian', 'Event', 'Proof', 'When', 'Gap']} empty>
          {o.custody.map((e, i) => (
            <tr key={i} className={e.gapH > 12 ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td>{i + 1}</Td><Td><b>{e.holder}</b></Td><Td>{ST[e.s]?.[0] ?? e.s}</Td><Td><small className="text-[13.5px]">{e.note}</small></Td>
              <Td className="whitespace-nowrap">{fT(e.t)}</Td>
              <Td className={e.gapH > 12 ? 'font-semibold text-accent' : ''}>{i ? `${e.gapH.toFixed(1)} h` : ''}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
