import { useReducer } from 'react'
import { dest } from '@/data/hub.js'
import { Card, Grid, PageHead, Td, inputCls } from '@/components/ui'
import { fmtN } from '@/utils/format.js'
import { CARGOK, TM_UI, VLS, bagOf, lsimCalc } from './services/transport.js'
import { Checks, Frm, HT, Sub, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveLoadSimulator } from './components/LiveTransport.jsx'

// Artifact truckSvg: load blocks fill the body by volume; red when over capacity.
function TruckSvg({ c }) {
  const over = c.wu > 100 || c.vu > 100
  const n = Math.max(0, Math.min(8, Math.round((Math.min(100, c.vu) / 100) * 8)))
  const fill = over ? '#e5484d' : '#FFD633'
  const stroke = over ? '#a1121b' : '#8a7a2a'
  return (
    <svg viewBox="0 0 720 300" className="my-2 w-full" role="img" aria-label={`Vehicle load: ${Math.round(c.wu)}% weight, ${Math.round(c.vu)}% volume`}>
      <rect x="40" y="40" width="480" height="190" rx="14" fill="var(--color-panel-2)" stroke="#777" strokeWidth="5" />
      {Array.from({ length: n }, (_, i) => <rect key={i} x={60 + (i % 4) * 112} y={i < 4 ? 120 : 62} width="100" height={i < 4 ? 100 : 52} rx="6" fill={fill} stroke={stroke} strokeWidth="2.5" />)}
      <path d="M520 100h90l50 60v70H520z" fill="#FFCC00" stroke="#a98d00" strokeWidth="3" />
      <path d="M545 115h55l32 40h-87z" fill="#2f343d" />
      <circle cx="130" cy="240" r="32" fill="#2f343d" stroke="#777" strokeWidth="3" />
      <circle cx="600" cy="240" r="32" fill="#2f343d" stroke="#777" strokeWidth="3" />
    </svg>
  )
}
const Fld = ({ label, children }) => <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>{label}</span>{children}</label>

// api mode: live planned trips (same screen and wording); sample mode: the reference screen as it was
export default function LoadSimulator() {
  return USE_API ? <LiveLoadSimulator /> : <SampleLoadSimulator />
}
const seqRow = (m) => ({ key: m.id, bag: bagOf(m), dest: dest(m.to), wt: m.wt })
function SampleLoadSimulator() {
  const { trips } = useTM()
  const P = trips.filter((t) => t.st === 'Planned').map((t) => ({ id: t.id, label: `${t.id} · ${t.vt} · ${dest(t.to)}` }))
  return <LoadSimView P={P} calc={lsimCalc} row={seqRow} />
}

// The simulator: P = planned trips [{ id, label }], calc(s) = the checks, row(m) = one bag of the loading order
export function LoadSimView({ P, calc, row }) {
  const [, rerender] = useReducer((x) => x + 1, 0)
  const s = TM_UI.lsim
  if (s.src === 'trip' && !P.some((t) => t.id === s.trip)) s.src = 'type'
  const c = calc(s)
  const okAll = c.checks.every((x) => x[1])
  const setS = (k) => (e) => {
    const v = e.target.value
    s[k] = v
    if (k === 'src' && v === 'trip' && !P.some((t) => t.id === s.trip)) s.trip = P[0] ? P[0].id : ''
    if (k === 'vt') {
      const x = VLS[+v]
      s.wt = Math.round(x[2] * 0.7)
      s.vol = +(x[3] * 0.72).toFixed(1)
      s.len = Math.min(s.len, Math.round(x[4] * 0.6))
      s.ht = Math.min(s.ht, Math.round((x[1] === 'EV scooter' ? 45 : x[4] * 0.55) * 0.8))
    }
    rerender()
  }
  const rng = (k, l, mx, st, val) => (
    <div className="my-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5">
      <label htmlFor={`ls-${k}`} className="text-[14px]">{l}</label><b className="text-right">{val}</b>
      <input id={`ls-${k}`} type="range" min="0" max={mx} step={st} value={s[k]} className="col-span-2 w-full accent-[#FFCC00]"
        disabled={!!c.t && ['wt', 'vol', 'len', 'ht'].includes(k)} onChange={(e) => { s[k] = +e.target.value; rerender() }} />
    </div>
  )
  const within = c.wu <= 100 && c.vu <= 100

  return (
    <>
      <PageHead title="Vehicle load simulator" sub="Try a load against a vehicle before planning a trip, or check a planned trip. Capacities here are illustrative; live limits come from the vehicle master." />
      <Grid>
        <Card title="Vehicle and load">
          <Frm>
            <Fld label="Check">
              <select className={inputCls} value={s.src} onChange={setS('src')}>
                <option value="type">A vehicle type</option>
                <option value="trip" disabled={!P.length}>A planned trip ({P.length})</option>
              </select>
            </Fld>
            {s.src === 'trip' ? (
              <Fld label="Trip"><select className={inputCls} value={s.trip} onChange={setS('trip')}>{P.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></Fld>
            ) : (
              <Fld label="Vehicle"><select className={inputCls} value={s.vt} onChange={setS('vt')}>{VLS.map((v, i) => <option key={v[0]} value={i}>{v[0]}</option>)}</select></Fld>
            )}
          </Frm>
          <TruckSvg c={c} />
          {rng('wt', 'Cargo weight', Math.round(c.v[2] * 1.3), c.v[2] > 100 ? 10 : 1, `${fmtN(Math.round(c.wt))} / ${fmtN(c.v[2])} kg`)}
          {rng('vol', 'Cargo volume', +(c.v[3] * 1.3).toFixed(1), c.v[3] > 10 ? 0.5 : 0.1, `${c.vol} / ${c.v[3]} m³`)}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div><small className="text-muted">Weight utilisation</small><b className={`block font-display text-3xl ${c.wu > 100 ? 'text-accent' : ''}`}>{c.wu.toFixed(1)}%</b></div>
            <div><small className="text-muted">Volume utilisation</small><b className={`block font-display text-3xl ${c.vu > 100 ? 'text-accent' : ''}`}>{c.vu.toFixed(1)}%</b></div>
          </div>
          <p className={`mt-2 ${within ? 'text-ok' : 'text-accent'}`}><b>{within ? 'Within simulated capacity limits' : 'Over simulated capacity'}</b></p>
        </Card>
        <Card title="Production checks">
          <Sub>Axle split, dimensions, stacking, unloading order and incompatible cargo are verified on top of weight and volume.</Sub>
          {rng('pos', 'Load centre (0 = behind cab, 100 = at door)', 100, 5, `${s.pos}%`)}
          {!c.t && (
            <>
              {rng('len', 'Longest item (cm)', Math.round(c.v[4] * 1.3), 5, `${s.len} cm`)}
              {rng('ht', 'Tallest item (cm)', 250, 5, `${s.ht} cm`)}
              {rng('lay', 'Stacking layers', 5, 1, s.lay)}
              <p className="mt-2 text-[13.5px] text-muted">Cargo in this load</p>
              <div className="my-2 flex flex-wrap gap-x-4 gap-y-1">
                {CARGOK.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-1.5 text-[14px]"><input type="checkbox" className="size-5" checked={!!s.ck[k]} onChange={(e) => { s.ck = { ...s.ck, [k]: e.target.checked ? 1 : 0 }; rerender() }} /> {l}</label>
                ))}
              </div>
            </>
          )}
          <Checks rows={c.checks} br />
          <p className={okAll ? 'text-ok' : 'text-accent'}><b>{okAll ? 'Load can be planned' : 'Fix the failed checks before this load is planned'}</b></p>
          {c.seq && (
            <div className="mt-3 rounded-lg border border-line p-3">
              <h2 className="mb-2.5 font-display text-[19px] font-bold">Loading order</h2>
              <HT cols={['Bag', 'Destination', 'Weight#', 'Position']}>
                {c.seq.map(([m, pos], i) => { const r = row(m, i); return <tr key={r.key}><Td className="font-mono">{r.bag}</Td><Td>{r.dest}</Td><Td num>{r.wt} kg</Td><Td>{pos}</Td></tr> })}
              </HT>
            </div>
          )}
        </Card>
      </Grid>
    </>
  )
}
