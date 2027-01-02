import { USE_API } from '@/config/env.js'
import { LiveDockManagement } from './components/LiveYard.jsx'
import { NETWORK } from '@/data/network.js'
import { HMASTER, hubCity, hubName } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, PageHead, Td, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import { DAP, DSBK, hubDocks, YARD, bookDock, day0, dockBoard, h01, yardList } from './services/hubOps.js'
import { FacSelect, HT, useHub } from './components/parts.jsx'

const BLK = { in: 'bg-brand', out: 'bg-[#6edb9c]', cold: 'bg-[#8ab9ea]', ret: 'bg-[#b8b8b8]' }
const hm = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })

export default function DockManagement(props) {
  return USE_API ? <LiveDockManagement {...props} /> : <SampleDockManagement {...props} />
}

function SampleDockManagement({ readOnly }) {
  const { dfac: f, cityOK } = useHub()
  const toast = useToast()
  const city = hubCity(f)
  const mine = DAP.filter((a) => a.f === f && a.e > day0())
  const need = [
    ...NETWORK.trips.filter((t) => t.fc === f && t.st === 'Planned').map((t) => [t, 'Loading', t.etd]),
    ...NETWORK.trips.filter((t) => t.to === city && t.kind === 'Line-haul' && t.st === 'Departed').map((t) => [t, 'Unloading', t.eta]),
  ].filter(([t, k]) => !DAP.some((a) => a.trip === t.id && a.kind === k))
  // Board window: 5 hours from max(6, now - 1)
  const h0 = Math.max(6, new Date().getHours() - 1)
  const w0 = day0() + h0 * 36e5
  const h1 = h0 + 5
  const w1 = w0 + 5 * 36e5
  const hh = (h) => `${String(h % 24).padStart(2, '0')}:00`
  const pct = (t) => ((Math.min(Math.max(t, w0), w1) - w0) / (w1 - w0)) * 100
  const sample = dockBoard(f)
  const docks = hubDocks(HMASTER[f]?.docks)
  const real = mine.map((a) => ({ dock: Math.max(0, docks.indexOf(a.dock)), s: a.s, e: a.e, k: a.kind === 'Loading' ? 'Loading' : 'Receiving', label: a.trip }))
  const blocks = [...sample.filter((b) => !real.some((r) => r.dock === b.dock && r.s < b.e && r.e > b.s)), ...real].filter((b) => b.e > w0 && b.s < w1)
  const nd = Math.min(5, HMASTER[f]?.docks ?? 5)
  const nowX = pct(Date.now())
  const occupied = Array.from({ length: nd }, (_, d) => d).filter((d) => blocks.some((b) => b.dock === d && b.s <= Date.now() && b.e > Date.now())).length
  const waiting = yardList(f).filter(([t]) => YARD[t.id]?.in && !YARD[t.id].dock).length + Math.floor(h01(f + Math.floor(Date.now() / 36e5)) * 3)
  const book = (t, kind) => {
    const a = bookDock(f, t, kind)
    bump()
    toast(a ? `${a.id}: dock ${a.dock} · ${fT(a.s)}` : 'No dock free in the next 24 h', !a)
  }

  return (
    <>
      <PageHead title="Dock management" sub="Loading and unloading appointments per dock, booked in 15-minute steps without overlaps." />
      <FacSelect cityOK={cityOK} value={f} field="dfac" />
      <div className="mb-3.5 rounded-[10px] bg-[#111214] p-4 text-[#f1f1ee]">
        <h3 className="font-display text-lg font-bold">Dock scheduling board</h3>
        <small className="text-[#b9b9b2]">{hubName(f)} · {h1 > 24 ? 'today and tomorrow' : 'today'} · {hh(h0)}–{hh(h1)}</small>
        <div className="my-3.5 grid grid-cols-[80px_1fr] items-center gap-2.5">
          <span />
          <div className="relative h-5">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="absolute text-xs text-[#b9b9b2]" style={{ left: `${i * 20}%` }}>{hh(h0 + i)}</span>)}</div>
          {Array.from({ length: nd }, (_, d) => (
            <div key={d} className="contents">
              <b className="text-sm">Dock {String(d + 1).padStart(2, '0')}</b>
              <div className="relative h-10 rounded-lg bg-[#222327]">
                {[0, 1, 2, 3, 4].map((i) => <i key={i} className="absolute -bottom-1.5 -top-1.5 border-l border-[#3a3b40]" style={{ left: `${i * 20}%` }} />)}
                {blocks.filter((b) => b.dock === d).map((b, i) => (
                  <span key={i} title={`${b.k} ${hm(b.s)}–${hm(b.e)}${b.label ? ` · ${b.label}` : ''}`} className={`absolute bottom-[3px] top-[3px] flex items-center justify-center overflow-hidden whitespace-nowrap rounded-[7px] px-1 text-xs text-ink ${BLK[DSBK[b.k]] ?? 'bg-brand'}`} style={{ left: `${pct(b.s)}%`, width: `${Math.max(2, pct(b.e) - pct(b.s))}%` }}>{b.label ?? b.k}</span>
                ))}
                {nowX > 0 && nowX < 100 && <em className="absolute -bottom-2 -top-2 border-l-2 border-[#ff6b6b]" style={{ left: `${nowX}%` }} />}
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3">
          <div><small className="block text-[#b9b9b2]">Occupied</small><b className="text-xl text-brand">{occupied}</b></div>
          <div><small className="block text-[#b9b9b2]">Available</small><b className="text-xl text-[#6edb9c]">{nd - occupied}</b></div>
          <div><small className="block text-[#b9b9b2]">Waiting</small><b className="text-xl">{waiting}</b></div>
        </div>
      </div>
      <Card title={`Needs an appointment · ${need.length}`}>
          <HT cols={['Trip', 'Type', 'Vehicle', 'Ready / ETA', '']}>
            {need.map(([t, kind, at]) => <tr key={t.id + kind}><Td className="font-mono">{t.id}</Td><Td>{kind}</Td><Td>{t.veh} · {t.vt}</Td><Td>{at ? fT(at) : '—'}</Td><Td>{!readOnly && <Button small variant="primary" onClick={() => book(t, kind)}>Book dock</Button>}</Td></tr>)}
          </HT>
      </Card>
      <Card title="Today">
        <div className="overflow-x-auto">
          <table className="border-collapse text-xs">
            <thead><tr><th className="border border-line p-1">Dock</th>{Array.from({ length: 17 }, (_, i) => <th key={i} className="min-w-[34px] border border-line p-1">{String(6 + i).padStart(2, '0')}</th>)}</tr></thead>
            <tbody>
              {docks.map((d) => (
                <tr key={d}>
                  <td className="border border-line p-1 font-bold">{d}</td>
                  {Array.from({ length: 17 }, (_, i) => {
                    const s = day0() + (6 + i) * 36e5
                    const a = mine.find((x) => x.dock === d && x.s < s + 36e5 && x.e > s)
                    const start = a && a.s >= s && a.s < s + 36e5
                    return <td key={i} title={a ? `${a.kind} ${a.trip}` : ''} className={`border border-line p-1 text-center ${a ? (a.kind === 'Loading' ? 'bg-brand-soft' : 'bg-[#dbe8ff]') : ''}`}>{start && <small className="font-mono">{a.trip}</small>}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[13.5px]"><span className="rounded-md border border-line bg-brand-soft px-1.5 text-xs font-semibold">Loading</span> <span className="rounded-md border border-line bg-[#dbe8ff] px-1.5 text-xs font-semibold">Unloading</span></p>
      </Card>
      <Card title="Appointments">
          <HT cols={['Ref', 'Dock', 'Type', 'Trip', 'Window', 'Status', '']}>
            {mine.slice().sort((a, b) => a.s - b.s).map((a) => (
              <tr key={a.id}>
                <Td className="font-mono">{a.id}</Td><Td><b>{a.dock}</b></Td><Td>{a.kind}</Td><Td className="font-mono">{a.trip}</Td>
                <Td>{hm(a.s)}–{hm(a.e)}{new Date(a.s).toDateString() !== new Date().toDateString() && ` · ${fD(a.s)}`}</Td>
                <Td><Badge tone={a.st === 'Done' ? 'g' : a.st === 'Checked in' ? 'b' : 'y'}>{a.st}</Badge></Td>
                <Td>{!readOnly && (a.st === 'Booked' ? <Button small onClick={() => { a.st = 'Checked in'; bump() }}>Check in</Button> : a.st === 'Checked in' ? <Button small onClick={() => { a.st = 'Done'; a.e = Math.max(a.s + 6e4, Math.min(a.e, Date.now())); bump() }}>Done</Button> : null)}</Td>
              </tr>
            ))}
          </HT>
      </Card>
    </>
  )
}
