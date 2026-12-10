// Inbound receiving and outbound loading scanner for high-volume docks.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { bagOf, crewId, dest, gm, hubName } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Button, PageHead, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { OBX, VALID_DOCS, newVehicleNo, obReady } from '@/pages/OrderToDelivery/OutboundDispatch/services/outbound.js'
import { HUB_UI, closeReceiving, inMfs, inSess, markMissing, mfPk, outSess, outTrips, resetIn, scanIn, scanOut, startTrip } from './services/hubOps.js'
import { HubSelect, Segment, beep, useHub } from './components/parts.jsx'

const panel = 'rounded-[10px] bg-[#16171a] p-4 text-[#f1f1ee]'
const scin = 'mb-2 w-full rounded-full border-2 border-[#4a4b52] bg-[#0f1012] px-[18px] py-3.5 text-xl text-white outline-none focus:border-brand'
const dark = 'min-h-10 rounded-lg border border-[#3a3b40] bg-[#222327] px-2.5 text-white'

function Counters({ items }) {
  return (
    <div className="my-3.5 grid grid-cols-3 gap-2.5">
      {items.map(([v, l, c]) => <div key={l}><b className={`block text-[28px] ${c}`}>{v}</b><small className="text-[#b9b9b2]">{l}</small></div>)}
    </div>
  )
}
function Row({ code, sub, state, tone }) {
  const c = { g: ['bg-[#43d18f]', 'text-[#43d18f]'], d: ['bg-brand', 'text-brand'], r: ['bg-[#ff6b6b]', 'text-[#ff6b6b]'] }[tone] ?? ['bg-[#777]', 'text-[#b9b9b2]']
  return (
    <div className="grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-2.5 py-1.5">
      <i className={`row-span-2 size-3 rounded-full ${c[0]}`} />
      <span className="font-mono text-[15px]">{code}</span>
      <em className={`row-span-2 text-[13px] not-italic ${c[1]}`}>{state}</em>
      <small className="text-[#b9b9b2]">{sub}</small>
    </div>
  )
}

export default function Scanning({ readOnly }) {
  const { hub: k, cityOK } = useHub()
  const { user } = useAuth()
  const toast = useToast()
  const ref = useRef(null)
  const [v, setV] = useState('')
  const S = HUB_UI.scn
  const set = (p) => { Object.assign(S, p); bump() }
  const feedback = (ok, msg, tone) => {
    if (S.snd) beep(tone === 'warn' ? 'warn' : ok)
    set({ err: ok ? '' : msg, warn: tone === 'warn', last: ok ? msg : S.last })
  }

  const ms = inMfs(k)
  const m = ms.find((x) => x.id === S.mf) ?? ms[0]
  const ts = outTrips(k)
  const t = ts.find((x) => x.id === S.trip) ?? ts[0]

  const doScan = () => {
    if (!v.trim() || readOnly) return
    if (S.tab === 'in' && !m) return
    if (S.tab === 'out' && !t) return
    const [ok, msg, tone] = S.tab === 'in' ? scanIn(k, m, v) : scanOut(t, v)
    feedback(ok, msg, tone)
    setV('')
    bump()
    ref.current?.focus()
  }
  const missing = () => toast(`${markMissing(k, m)} marked missing`)
  const close = () => {
    const [ok, msg] = closeReceiving(k, m)
    toast(msg, !ok)
  }
  const ready = t ? obReady(t) : []
  const depart = () => {
    const bad = ready.find((c) => !c[1])
    if (bad) return toast(`Departure blocked: ${bad[0]} · ${bad[2]}`, true)
    if (!startTrip(t)) return toast('Warehouse handover not complete; see Warehouse handover', true)
    set({ trip: '', err: '', last: null })
    toast(`${t.id} approved and departed`)
  }
  const sealVehicle = () => {
    const open = ready.slice(0, -1).find((c) => !c[1])
    if (open) return toast(`Seal the vehicle after the other checks: ${open[0]} is open`, true)
    OBX(t.id).vs = { by: user?.roleLabel ?? 'Loading supervisor', t: Date.now() }
    bump()
    toast(`Seal ${t.seal} applied`)
  }

  useEffect(() => {
    if (readOnly) return undefined
    const key = (e) => {
      if (e.key === 'F2' && S.tab === 'in' && m) {
        e.preventDefault()
        const x = inSess(m.id)
        const p = x.sc.at(-1)
        if (x.cl) set({ err: 'Receiving is closed; record damage in Hub discrepancies', warn: false })
        else if (p && !x.dmg.includes(p)) {
          x.dmg.push(p)
          if (S.snd) beep('warn')
          set({ err: `${p} marked damaged`, warn: true })
        }
      } else if (e.key === 'F8') {
        e.preventDefault()
        if (S.tab === 'in') {
          if (m && !inSess(m.id).cl) close()
        } else if (t) depart()
      } else if (e.key === 'Escape') setV('')
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })

  const msgBox = S.err && <p className={`mt-2 rounded-lg px-3 py-2.5 font-bold ${S.warn ? 'bg-[#4a3d10] text-brand' : 'bg-[#4a1518] text-[#ffd5d5]'}`}>{S.err}</p>
  let body
  if (S.tab === 'in') {
    if (!m) body = <p className="text-muted">No arrived bags to receive at {hubName(k)}. Bags appear here once their vehicle has arrived with the seal verified (Inbound receiving). Fulfilment centres receive stock through Stock transfers.</p>
    else {
      const x = inSess(m.id)
      const P = mfPk(m)
      const pend = P.filter(([p]) => !x.sc.includes(p) && !x.miss.includes(p))
      body = (
        <div className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h3 className="font-display text-xl font-bold">Inbound receiving</h3><small className="text-[#b9b9b2]">Manifest {m.id} · {bagOf(m)} · {hubName(k)}</small></div>
            <div className="flex items-center gap-3">
              <select aria-label="Manifest" className={dark} value={m.id} onChange={(e) => set({ mf: e.target.value, err: '', last: null })}>{ms.map((y) => <option key={y.id} value={y.id}>{y.id} · {bagOf(y)}{inSess(y.id).cl ? ' · closed' : ''}</option>)}</select>
              <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={S.snd} onChange={(e) => set({ snd: e.target.checked })} />Sound</label>
            </div>
          </div>
          <Counters items={[[P.length, 'Expected', ''], [x.sc.length, 'Scanned', 'text-[#43d18f]'], [pend.length, 'Pending', 'text-brand']]} />
          <div className="mb-3 h-2 overflow-hidden rounded bg-[#3a3b40]"><i className="block h-full bg-[#43d18f]" style={{ width: `${(x.sc.length / Math.max(1, P.length)) * 100}%` }} /></div>
          {!x.cl && !readOnly && (
            <>
              <input ref={ref} autoFocus className={`${scin} ${S.err ? (S.warn ? 'border-brand' : 'border-[#ff6b6b]') : ''}`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doScan()} placeholder={`Scan or type a package barcode${pend[0]?.[0] ?? P[0]?.[0] ? `, e.g. ${pend[0]?.[0] ?? P[0][0]}` : ''}`} aria-label="Package barcode" />
              <Button variant="yellow" className="w-full !rounded-full" onClick={doScan}>Scan package</Button>
            </>
          )}
          {msgBox}
          {!S.err && S.last && <p className="mt-2 font-bold text-[#43d18f]">✓ {S.last}</p>}
          <h4 className="mb-1 mt-4 font-bold">Packages</h4>
          <div className="grid max-h-[360px] gap-0.5 overflow-auto">
            {P.map(([p, o]) => (
              <Row key={p} code={p} sub={`${o.ch} · ${o.opt}`} state={x.dmg.includes(p) ? 'Damaged' : x.sc.includes(p) ? 'Received' : x.miss.includes(p) ? 'Missing' : 'Awaiting scan'} tone={x.dmg.includes(p) ? 'd' : x.sc.includes(p) ? 'g' : x.miss.includes(p) ? 'r' : ''} />
            ))}
            {x.extra.map((p) => <Row key={p} code={p} sub="Not on this manifest" state="Extra" tone="r" />)}
          </div>
          {x.cl ? (
            <p className="mt-3 font-bold text-[#43d18f]">Receiving closed {new Date(x.cl).toLocaleTimeString('en-IN', { hour12: false })} · {x.sc.length} received{x.miss.length ? `, ${x.miss.length} missing` : ''}{x.extra.length ? `, ${x.extra.length} extra` : ''}{x.dmg.length ? `, ${x.dmg.length} damaged` : ''}</p>
          ) : !readOnly && (pend.length ? (
            <>
              <p className="mt-3 border-t border-[#3a3b40] pt-3 text-brand">Receiving closure blocked until all required packages are reconciled</p>
              <div className="mt-2 flex gap-2"><Button small onClick={missing}>Mark {pend.length} pending as missing</Button><Button small onClick={() => resetIn(m)}>Reset</Button></div>
            </>
          ) : (
            <div className="mt-3 flex gap-2"><Button variant="yellow" onClick={close}>Close receiving (F8)</Button><Button onClick={() => resetIn(m)}>Reset</Button></div>
          ))}
        </div>
      )
    }
  } else if (!t) body = <p className="text-muted">No trips waiting to load at {hubName(k)}. Choose a fulfilment centre or gateway hub.</p>
  else {
    const x = outSess(t.id)
    const bags = (t.mfs || []).map(gm).filter(Boolean)
    const others = ready.slice(0, -1).filter((c) => !c[1])
    body = (
      <div className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h3 className="font-display text-xl font-bold">Outbound loading</h3><small className="text-[#b9b9b2]">Trip {t.id} · {t.veh} · {t.drv}</small></div>
          <div className="flex items-center gap-3">
            <select aria-label="Trip" className={dark} value={t.id} onChange={(e) => set({ trip: e.target.value, err: '', last: null })}>{ts.map((y) => <option key={y.id} value={y.id}>{y.id} · {dest(y.to)}</option>)}</select>
            <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={S.snd} onChange={(e) => set({ snd: e.target.checked })} />Sound</label>
          </div>
        </div>
        <Counters items={[[bags.length, 'Bags', ''], [x.bags.length, 'Scanned', 'text-[#43d18f]'], [x.seals.length, 'Seals checked', 'text-brand']]} />
        {!readOnly && (
          <>
            <input ref={ref} autoFocus className={`${scin} ${S.err ? (S.warn ? 'border-brand' : 'border-[#ff6b6b]') : ''}`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doScan()} placeholder={bags[0] ? `Scan bag ID (e.g. ${bagOf(bags[0])}) or bag seal (e.g. ${bags[0].seal})` : 'Scan bag ID or bag seal'} aria-label="Bag or seal" />
            <Button variant="yellow" className="w-full !rounded-full" onClick={doScan}>Scan</Button>
          </>
        )}
        {msgBox}
        {!S.err && S.last && <p className="mt-2 font-bold text-[#43d18f]">✓ {S.last}</p>}
        <div className="mt-3 grid gap-0.5">
          {bags.map((b) => {
            const bs = x.bags.includes(bagOf(b))
            const ss = x.seals.includes(b.seal)
            return <Row key={b.id} code={bagOf(b)} sub={`${dest(b.to)} · ${b.wt} kg · seal ${b.seal}`} state={bs && ss ? 'Loaded and sealed' : bs ? 'Seal not checked' : ss ? 'Bag not scanned' : 'Awaiting scan'} tone={bs && ss ? 'g' : bs || ss ? 'd' : ''} />
          })}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm text-[#b9b9b2]">Driver crew ID<input className={dark} disabled={readOnly} placeholder={`e.g. ${crewId(t)}`} value={x.drv} onChange={(e) => { x.drv = e.target.value; bump() }} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={readOnly} checked={!!x.cu} onChange={(e) => { x.cu = e.target.checked ? Date.now() : 0; bump() }} />Driver accepts custody of the sealed load</label>
        </div>
        <h4 className="mb-1 mt-4 font-bold">Dispatch readiness</h4>
        <ul className="mb-3 grid gap-1 text-sm">
          {ready.map(([l, ok, d]) => <li key={l}><b className={ok ? 'text-[#43d18f]' : 'text-[#ff6b6b]'}>{ok ? '✓' : '✕'} {l}</b> <small className="text-[#b9b9b2]">{d}</small></li>)}
        </ul>
        {!readOnly && ready.find((c) => c[0] === 'Vehicle documents' && !c[1]) && <Button small className="mr-2" onClick={() => { const old = t.veh; t.veh = newVehicleNo(t); VALID_DOCS[t.veh] = 1; bump(); toast(`${old} replaced by ${t.veh}; documents verified`) }}>Replace vehicle</Button>}
        {!readOnly && !OBX(t.id).vs && <Button small className="mr-2" disabled={others.length > 0} title={others.length ? `${others[0][0]} is open` : ''} onClick={sealVehicle}>Apply vehicle seal {t.seal}</Button>}
        {ready.every((c) => c[1]) ? !readOnly && <Button variant="yellow" onClick={depart}>Approve departure (F8)</Button> : (
          <p className="mt-2 text-brand">Departure blocked until every check passes. Warehouse handover, vehicle documents and e-way bills are fixed in <Link to="/hub-operations/warehouse-handover" className="underline">Warehouse handover</Link> and <Link to="/outbound-dispatch/dispatch-readiness" className="underline">Dispatch readiness</Link>.</p>
        )}
      </div>
    )
  }

  return (
    <>
      <PageHead title="Inbound and outbound scanning" sub="Large fields, keyboard shortcuts, scanner support, audible confirmation and clear errors for high-volume docks." actions={<HubSelect cityOK={cityOK} value={k} />} />
      <Segment value={S.tab} onChange={(tab) => set({ tab, err: '', last: null })} items={[['in', 'Inbound receiving'], ['out', 'Outbound loading']]} />
      <p className="mb-3 text-[13.5px] text-muted">Enter scan · F2 mark last item damaged · F8 close receiving or approve departure · Esc clear field · one high tone = scanned, two mid tones = duplicate, two low tones = error</p>
      {body}
      {S.tab === 'in' && m && <p className="mt-2 text-[13px] text-muted">{plural(ms.length, 'bag')} arrived at this hub.</p>}
    </>
  )
}
