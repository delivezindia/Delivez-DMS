// Inbound receiving and outbound loading scanner for high-volume docks.
import { USE_API } from '@/config/env.js'
import { LiveScanning } from './components/LiveHub.jsx'
import { useEffect, useRef, useState } from 'react'
import { MFS, SCAN, addDisc, bagOf, crewId, dest, hubName, pkgs, tripOrders } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Empty, PageHead, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { HUB_UI, closeReceiving, hov, hovConfirm, inMfs, inSess, mfPk, outChecks, outSess, outTrips, scanIn, scanOut, startTrip } from './services/hubOps.js'
import { HubSelect, Segment, beep, useHub } from './components/parts.jsx'

const MF = (id) => MFS.find((m) => m.id === id)
const tripOrdersPkgs = (t) => tripOrders(t).flatMap(pkgs)
const resetSess = (id) => {
  delete SCAN[`i${id}`]
  bump()
}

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

export default function Scanning(props) {
  return USE_API ? <LiveScanning {...props} /> : <SampleScanning {...props} />
}

function SampleScanning({ readOnly }) {
  const { hub: k, cityOK, orders, MF: scopedMF } = useHub()
  const toast = useToast()
  const ref = useRef(null)
  const [v, setV] = useState('')
  const S = HUB_UI.scn
  const set = (p) => { Object.assign(S, p); bump() }
  const feedback = (ok, msg) => {
    if (S.snd) beep(ok)
    set({ err: ok ? '' : msg, last: ok ? msg : null })
  }

  const ms = inMfs(k, scopedMF)
  const m = ms.find((x) => x.id === S.mf) ?? ms[0]
  const ts = outTrips(k)
  const t = ts.find((x) => x.id === S.trip) ?? ts[0]

  const doScan = () => {
    if (!v.trim() || readOnly) return
    const [ok, msg] = S.tab === 'in' ? scanIn(k, m, v) : scanOut(t, v, new Set(orders.map((o) => o.id)))
    feedback(ok, msg)
    setV('')
    bump()
    ref.current?.focus()
  }
  const markMissing = () => {
    const x = inSess(m.id)
    const pend = mfPk(m).filter(([p]) => !x.sc.includes(p) && !x.miss.includes(p))
    pend.forEach(([p, o]) => { x.miss.push(p); addDisc('Missing', k, o, `Not scanned on ${m.id}`) })
    bump()
    toast(`${pend.length} marked missing`)
  }
  const close = () => {
    const [ok, msg] = closeReceiving(k, m)
    if (S.snd) beep(ok)
    toast(msg, !ok)
  }
  const depart = () => {
    if (!outChecks(t).every((c) => c[1])) {
      if (S.snd) beep(false)
      return toast('Departure blocked', true)
    }
    const h = hov(t)
    h.sc = tripOrdersPkgs(t)
    h.id = 1
    h.cu = Date.now()
    if (!h.ok && !hovConfirm(t)) {
      if (S.snd) beep(false)
      return toast('Warehouse handover checks failed; see Warehouse handover', true)
    }
    startTrip(t)
    if (S.snd) beep(true)
    set({ trip: '' })
    toast(`${t.id} approved and departed`)
  }

  useEffect(() => {
    const key = (e) => {
      if (readOnly) return
      if (e.key === 'F2' && S.tab === 'in' && m) {
        e.preventDefault()
        const x = inSess(m.id)
        const p = x.sc.at(-1)
        if (p) {
          if (!x.dmg.includes(p)) x.dmg.push(p)
          if (S.snd) beep(false)
          set({ err: '', last: `${p} marked damaged` })
        }
      } else if (e.key === 'F8') {
        e.preventDefault()
        if (S.tab === 'in' && m) close()
        else if (t && !readOnly && outChecks(t).every((c) => c[1])) depart()
        else if (S.snd) beep(false)
      } else if (e.key === 'Escape' && e.target === ref.current) {
        setV('')
        set({ err: '', last: null })
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })

  let body
  if (S.tab === 'in') {
    if (!m) body = <Empty>No bags arriving at this hub. Choose a delivery station or gateway hub.</Empty>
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
          {x.cl ? (
            <p className="font-bold text-[#43d18f]">Receiving closed {fT(x.cl)} · {P.filter(([p]) => x.sc.includes(p)).length} received{x.miss.length ? `, ${x.miss.length} missing` : ''}{x.extra.length ? `, ${x.extra.length} extra` : ''}</p>
          ) : !readOnly && (
            <>
              <input ref={ref} autoFocus className={`${scin} ${S.err ? 'border-[#ff6b6b]' : ''}`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doScan()} placeholder={`Scan or type a package barcode, e.g. ${pend[0]?.[0] ?? P[0][0]}`} aria-label="Package barcode" />
              <Button className="min-h-[46px] w-full !rounded-full text-base" onClick={doScan}>Scan package</Button>
            </>
          )}
          {!x.cl && S.err && <p className="mt-2 rounded-lg bg-[#4a1518] px-3 py-2.5 font-bold text-[#ffd5d5]">{S.err}</p>}
          {!x.cl && !S.err && S.last && <p className="mt-2 font-bold text-[#43d18f]">✓ {S.last}</p>}
          <h4 className="mb-1 mt-4 font-bold">Ready to scan</h4>
          <div className="grid max-h-[360px] gap-0.5 overflow-auto">
            {P.map(([p, o]) => (
              <Row key={p} code={p} sub={`${o.ch} · ${o.opt}`} state={x.dmg.includes(p) ? 'Damaged' : x.sc.includes(p) ? 'Received' : x.miss.includes(p) ? 'Missing' : 'Awaiting scan'} tone={x.dmg.includes(p) ? 'd' : x.sc.includes(p) ? 'g' : x.miss.includes(p) ? 'r' : ''} />
            ))}
            {x.extra.map((p) => <Row key={p} code={p} sub="Not on this manifest" state="Extra" tone="r" />)}
          </div>
          {x.cl ? null : !readOnly && (pend.length ? (
            <>
              <p className="mt-3 border-t border-[#3a3b40] pt-3 text-brand">Receiving closure blocked until all required packages are reconciled</p>
              <div className="mt-2 flex gap-2"><Button small onClick={markMissing}>Mark {pend.length} pending as missing</Button><Button small onClick={() => resetSess(m.id)}>Reset</Button></div>
            </>
          ) : (
            <div className="mt-3 flex gap-2"><Button variant="yellow" onClick={close}>Close receiving (F8)</Button><Button onClick={() => resetSess(m.id)}>Reset</Button></div>
          ))}
          <p className="mt-3 text-[13px] text-[#b9b9b2]"><kbd>Enter</kbd> scan · <kbd>F2</kbd> mark last item damaged · <kbd>F8</kbd> close · <kbd>Esc</kbd> clear field · works with USB and Bluetooth barcode scanners</p>
        </div>
      )
    }
  } else if (!t) body = <Empty>No trips waiting to load at this hub. Choose a fulfilment centre or gateway hub.</Empty>
  else {
    const x = outSess(t.id)
    const bags = (t.mfs || []).map((id) => MF(id)).filter(Boolean)
    const checks = outChecks(t)
    body = (
      <div className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h3 className="font-display text-xl font-bold">Outbound loading</h3><small className="text-[#b9b9b2]">Trip {t.id} · {t.veh} · {t.drv}</small></div>
          <div className="flex items-center gap-3">
            <select aria-label="Trip" className={dark} value={t.id} onChange={(e) => set({ trip: e.target.value, err: '', last: null })}>{ts.map((y) => <option key={y.id} value={y.id}>{y.id} · {dest(y.to)}</option>)}</select>
            <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={S.snd} onChange={(e) => set({ snd: e.target.checked })} />Sound</label>
          </div>
        </div>
        <Counters items={[[bags.length, 'Bags', ''], [bags.filter((b) => x.bags.includes(bagOf(b))).length, 'Scanned', 'text-[#43d18f]'], [bags.filter((b) => x.seals.includes(b.seal)).length, 'Seals checked', 'text-brand']]} />
        {!readOnly && (
          <>
            <input ref={ref} autoFocus className={`${scin} ${S.err ? 'border-[#ff6b6b]' : ''}`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doScan()} placeholder={`Scan bag ID (e.g. ${bags[0] ? bagOf(bags[0]) : 'BG3101'}) or bag seal (e.g. ${bags[0]?.seal ?? ''})`} aria-label="Bag or seal barcode" />
            <Button className="min-h-[46px] w-full !rounded-full text-base" onClick={doScan}>Scan</Button>
          </>
        )}
        {S.err && <p className="mt-2 rounded-lg bg-[#4a1518] px-3 py-2.5 font-bold text-[#ffd5d5]">{S.err}</p>}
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
        <ul className="my-3 grid gap-1 text-sm">
          {checks.map(([l, ok, d]) => <li key={l}><b className={ok ? 'text-[#43d18f]' : 'text-[#ff6b6b]'}>{ok ? '✓' : '✕'} {l}</b> <small className="text-[#b9b9b2]">{d}</small></li>)}
        </ul>
        {checks.every((c) => c[1]) ? !readOnly && <Button variant="yellow" onClick={depart}>Approve departure (F8)</Button> : <p className="text-brand">Departure blocked until every check passes</p>}
        <p className="mt-3 text-[13px] text-[#b9b9b2]"><kbd>Enter</kbd> scan · <kbd>F2</kbd> mark last item damaged · <kbd>F8</kbd> close · <kbd>Esc</kbd> clear field · works with USB and Bluetooth barcode scanners</p>
      </div>
    )
  }

  return (
    <>
      <PageHead title="Inbound and outbound scanning" sub="Large fields, keyboard shortcuts, scanner support, audible confirmation and clear errors for high-volume docks." actions={<HubSelect cityOK={cityOK} value={k} />} />
      <Segment value={S.tab} onChange={(tab) => set({ tab, err: '', last: null })} items={[['in', 'Inbound receiving'], ['out', 'Outbound loading']]} />
      {body}
    </>
  )
}
