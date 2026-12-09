import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Card, Grid, PageHead, Table, Td } from '@/components/ui'
import { CARGOK, TM_UI, VLS, bagOf, lsimCalc } from './services/transport.js'
import { Checks, Sel, useTM } from './components/parts.jsx'

function TruckSvg({ c }) {
  const over = c.wu > 100 || c.vu > 100
  const n = Math.round((Math.min(100, c.vu) / 100) * 8)
  const blocks = Array.from({ length: n }, (_, i) => {
    const top = i >= 4
    const col = i % 4
    return { x: 50 + col * 115, y: top ? 70 : 150, h: top ? 72 : 96 }
  })
  return (
    <svg viewBox="0 0 720 300" className="w-full" role="img" aria-label="Truck load">
      <rect x="40" y="50" width="480" height="210" rx="6" fill="#f6f5f0" stroke="#999" strokeWidth="3" />
      {blocks.map((b, i) => <rect key={i} x={b.x} y={b.y} width="105" height={b.h} rx="4" fill={over ? '#e5484d' : '#FFD633'} stroke={over ? '#a1121b' : '#b08900'} strokeWidth="2" />)}
      <path d="M530 110 h90 l60 70 v80 h-150z" fill="#FFCC00" stroke="#111" strokeWidth="3" />
      <path d="M560 125 h55 l40 50 h-95z" fill="#222" />
      {[150, 600].map((x) => <g key={x}><circle cx={x} cy="268" r="28" fill="#222" /><circle cx={x} cy="268" r="11" fill="#aaa" /></g>)}
    </svg>
  )
}

const Slider = ({ label, value, min = 0, max, step = 1, disabled, onChange }) => (
  <label className="flex flex-col gap-1 text-[13.5px] text-muted">
    <span>{label}: <b className="text-ink">{value}</b></span>
    <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(+e.target.value)} />
  </label>
)

export default function LoadSimulator() {
  const { trips } = useTM()
  const s = TM_UI.lsim
  const P = trips.filter((t) => t.st === 'Planned' && t.mfs?.length)
  if (s.src === 'trip' && !P.some((t) => t.id === s.trip)) Object.assign(s, P.length ? { trip: P[0].id } : { src: 'type' })
  const c = lsimCalc(s)
  const set = (p) => { Object.assign(s, p); bump() }
  const pickV = (i) => {
    const v = VLS[i]
    const bh = v[1] === 'EV scooter' ? 45 : Math.round(v[4] * 0.55)
    set({ vt: i, wt: Math.round(v[2] * 0.7), vol: +(v[3] * 0.72).toFixed(2), len: Math.min(s.len, Math.round(v[4] * 0.6)), ht: Math.min(s.ht, Math.round(bh * 0.8)) })
  }
  const trip = s.src === 'trip'
  const ok = c.checks.every((x) => x[1])

  return (
    <>
      <PageHead title="Vehicle load simulator" sub="Try a load against a vehicle before planning a trip, or check a planned trip. Capacities here are illustrative; live limits come from the vehicle master." />
      <Grid>
        <Card title="Vehicle and load">
          <div className="mb-3 grid gap-2.5 sm:grid-cols-2">
            <Sel label="Check" value={s.src} onChange={(v) => set(v === 'trip' ? { src: v, trip: P[0]?.id ?? '' } : { src: v })}>
              <option value="type">A vehicle type</option>
              <option value="trip" disabled={!P.length}>A planned trip ({P.length})</option>
            </Sel>
            {trip ? (
              <Sel label="Trip" value={s.trip} onChange={(v) => set({ trip: v })}>
                {P.map((t) => <option key={t.id} value={t.id}>{t.id} · {t.vt} · {dest(t.to)}</option>)}
              </Sel>
            ) : (
              <Sel label="Vehicle" value={s.vt} onChange={(v) => pickV(+v)}>
                {VLS.map((v, i) => <option key={v[0]} value={i}>{v[0]}</option>)}
              </Sel>
            )}
          </div>
          <TruckSvg c={c} />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Slider label="Cargo weight (kg)" value={Math.round(c.wt)} max={Math.round(c.v[2] * 1.3)} disabled={trip} onChange={(v) => set({ wt: v })} />
            <Slider label="Cargo volume (m³)" value={c.vol} max={+(c.v[3] * 1.3).toFixed(2)} step={0.01} disabled={trip} onChange={(v) => set({ vol: v })} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div><small className="text-muted">Weight utilisation</small><b className={`block font-display text-3xl ${c.wu > 100 ? 'text-accent' : ''}`}>{Math.round(c.wu)}%</b></div>
            <div><small className="text-muted">Volume utilisation</small><b className={`block font-display text-3xl ${c.vu > 100 ? 'text-accent' : ''}`}>{Math.round(c.vu)}%</b></div>
          </div>
          <p className={`mt-2 font-semibold ${c.wu > 100 || c.vu > 100 ? 'text-accent' : 'text-ok'}`}>{c.wu > 100 || c.vu > 100 ? 'Over simulated capacity' : 'Within simulated capacity limits'}</p>
        </Card>
        <Card title="Production checks">
          <Slider label="Load centre (0 = behind cab, 100 = at door)" value={s.pos} max={100} onChange={(v) => set({ pos: v })} />
          {!trip && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Slider label="Longest item (cm)" value={s.len} max={250} onChange={(v) => set({ len: v })} />
              <Slider label="Tallest item (cm)" value={s.ht} max={250} onChange={(v) => set({ ht: v })} />
              <Slider label="Stacking layers" value={s.lay} max={5} onChange={(v) => set({ lay: v })} />
            </div>
          )}
          {!trip && (
            <fieldset className="mt-3">
              <legend className="mb-1 text-[13.5px] text-muted">Cargo in this load</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {CARGOK.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-1.5 text-[14px]"><input type="checkbox" checked={!!s.ck[k]} onChange={(e) => set({ ck: { ...s.ck, [k]: e.target.checked ? 1 : 0 } })} />{l}</label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="mt-4"><Checks rows={c.checks} /></div>
          <p className={`mt-3 font-semibold ${ok ? 'text-ok' : 'text-accent'}`}>{ok ? 'Load can be planned' : 'Fix the failed checks before this load is planned'}</p>
          {trip && c.seq && (
            <div className="mt-3 rounded-xl border border-line p-3">
              <h3 className="mb-2 font-display text-lg font-bold">Loading order</h3>
              <Table cols={['Bag', 'Destination', 'Weight#', 'Position']}>
                {c.seq.map(([m, pos]) => <tr key={m.id}><Td className="font-mono">{bagOf(m)}</Td><Td>{dest(m.to)}</Td><Td num>{m.wt} kg</Td><Td>{pos}</Td></tr>)}
              </Table>
            </div>
          )}
          <p className="mt-2 text-[13.5px] text-muted">Axle split, dimensions, stacking, unloading order and incompatible cargo are verified on top of weight and volume.</p>
        </Card>
      </Grid>
    </>
  )
}
