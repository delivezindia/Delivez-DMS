import { HUBS, NETWORK } from '@/data/network.js'
import { hubName } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { DAP, DSBK, YARD, bookDock, day0, docksOf, seedDocks } from './services/hubOps.js'
import { FacSelect, useHub } from './components/parts.jsx'

// One colour per kind of work, used on the board, the day grid and the legend.
const BLK = { in: 'bg-brand', out: 'bg-[#6edb9c]', cold: 'bg-[#8ab9ea]', ret: 'bg-[#b8b8b8]' }
const SOFT = { in: 'bg-brand-soft', out: 'bg-[#dcf5e6]', cold: 'bg-[#dbe8ff]', ret: 'bg-panel-2' }
const LEGEND = [['in', 'Unloading'], ['out', 'Loading'], ['cold', 'Cold chain'], ['ret', 'Returns']]
const hm = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
const HH = (h) => `${String(h % 24).padStart(2, '0')}:00`

export default function DockManagement({ readOnly }) {
  const { fac: f, cityOK } = useHub()
  const toast = useToast()
  seedDocks(f)
  const D = docksOf(f)
  const gw = !!HUBS[f]
  const mine = DAP.filter((a) => a.f === f)
  const real = mine.filter((a) => !a.sample)
  const need = [
    ...NETWORK.trips.filter((t) => t.st === 'Planned' && (gw ? t.gw === f : t.fc === f && !t.gw)).map((t) => [t, 'Loading', t.etd]),
    ...(gw ? NETWORK.trips.filter((t) => t.to === f && t.kind === 'Line-haul' && t.st === 'Departed').map((t) => [t, 'Unloading', t.eta]) : []),
  ].filter(([t]) => !real.some((a) => a.trip === t.id))
  // Board window: 5 hours starting an hour ago, kept inside 06:00–24:00.
  const h0 = Math.min(Math.max(6, new Date().getHours() - 1), 19)
  const w0 = day0() + h0 * 36e5
  const w1 = w0 + 5 * 36e5
  const pct = (t) => ((Math.min(Math.max(t, w0), w1) - w0) / (w1 - w0)) * 100
  const blocks = mine.filter((a) => a.e > w0 && a.s < w1)
  const now = Date.now()
  const occupied = new Set(mine.filter((a) => a.st !== 'Done' && a.s <= now && a.e > now).map((a) => a.dock)).size
  const waiting = Object.values(YARD).filter((y) => y.f === f && y.in && !y.dock && !y.out).length
  const book = (t, kind) => {
    const a = bookDock(f, t, kind)
    bump()
    toast(a ? `${t.id}: dock ${a.dock} · ${hm(a.s)}` : 'No dock free in the next 24 h', !a)
  }

  return (
    <>
      <PageHead title="Dock management" sub="Loading and unloading appointments per dock, booked in 15-minute steps without overlaps." actions={<FacSelect cityOK={cityOK} value={f} />} />
      <div className="mb-3.5 rounded-[10px] bg-[#111214] p-4 text-[#f1f1ee]">
        <h3 className="font-display text-lg font-bold">Dock scheduling board</h3>
        <small className="text-[#b9b9b2]">{hubName(f)} · today · {HH(h0)}–{HH(h0 + 5)} · {plural(D.length, 'dock')}</small>
        <div className="my-3.5 grid grid-cols-[80px_1fr] items-center gap-2.5">
          <span />
          <div className="relative h-5">{[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className={`absolute text-xs text-[#b9b9b2] ${i === 0 ? '' : i === 5 ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: `${i * 20}%` }}>{HH(h0 + i)}</span>)}</div>
          {D.map((dk) => (
            <div key={dk} className="contents">
              <span className="text-sm">Dock {dk.slice(1).padStart(2, '0')}</span>
              <div className="relative h-10 rounded-lg bg-[#222327]">
                {[1, 2, 3, 4].map((i) => <i key={i} className="absolute -bottom-1.5 -top-1.5 border-l border-[#3a3b40]" style={{ left: `${i * 20}%` }} />)}
                {blocks.filter((b) => b.dock === dk).map((b) => (
                  <span key={b.id} title={`${b.kind}${b.trip ? ` · ${b.trip}` : ''} · ${hm(b.s)}–${hm(b.e)} · ${b.st}`} className={`absolute bottom-[3px] top-[3px] flex items-center justify-center overflow-hidden whitespace-nowrap rounded-[7px] px-1 text-xs text-ink ${BLK[DSBK[b.kind]] ?? 'bg-brand'} ${b.st === 'Done' ? 'opacity-50' : ''}`} style={{ left: `${pct(b.s)}%`, width: `${Math.max(2, pct(b.e) - pct(b.s))}%` }}>{b.trip || b.kind}</span>
                ))}
                {now >= w0 && now <= w1 && <em className="absolute -bottom-2 -top-2 border-l-2 border-[#ff6b6b]" style={{ left: `${pct(now)}%` }} />}
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3">
          <div><small className="block text-[#b9b9b2]">Occupied now</small><b className="text-xl text-brand">{occupied}</b></div>
          <div><small className="block text-[#b9b9b2]">Available now</small><b className="text-xl text-[#6edb9c]">{D.length - occupied}</b></div>
          <div><small className="block text-[#b9b9b2]">Waiting in yard</small><b className="text-xl">{waiting}</b></div>
        </div>
        <p className="mt-2 flex flex-wrap gap-3 text-xs text-[#b9b9b2]">{LEGEND.map(([k, l]) => <span key={k} className="inline-flex items-center gap-1"><i className={`inline-block size-3 rounded-sm ${BLK[k]}`} />{l}</span>)}</p>
      </div>
      <Card title={`Needs an appointment · ${need.length}`}>
        {need.length ? (
          <Table cols={['Trip', 'Type', 'Vehicle', 'Ready / ETA', '']}>
            {need.map(([t, kind, at]) => <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{kind}</Td><Td className="font-mono">{t.veh}</Td><Td>{at ? fT(at) : '—'}</Td><Td>{!readOnly && <Button small variant="primary" onClick={() => book(t, kind)}>Book dock</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>Every trip has a dock appointment</Empty>}
      </Card>
      <Card title="Today">
        <div className="overflow-x-auto">
          <table className="border-collapse text-xs">
            <thead><tr><th className="border border-line p-1" />{Array.from({ length: 18 }, (_, i) => <th key={i} className="min-w-[34px] border border-line p-1">{String(6 + i).padStart(2, '0')}</th>)}</tr></thead>
            <tbody>
              {D.map((d) => (
                <tr key={d}>
                  <td className="border border-line p-1 font-bold">{d}</td>
                  {Array.from({ length: 18 }, (_, i) => {
                    const s = day0() + (6 + i) * 36e5
                    const a = mine.find((x) => x.dock === d && x.s < s + 36e5 && x.e > s)
                    const start = a && a.s >= s && a.s < s + 36e5
                    return <td key={i} title={a ? `${a.kind}${a.trip ? ` · ${a.trip}` : ''} · ${hm(a.s)}–${hm(a.e)}` : ''} className={`border border-line p-1 text-center ${a ? SOFT[DSBK[a.kind]] ?? 'bg-brand-soft' : ''}`}>{start && a.trip && <small>{a.trip}</small>}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 flex flex-wrap gap-3 text-xs">{LEGEND.map(([k, l]) => <span key={k} className="inline-flex items-center gap-1"><i className={`inline-block size-3 rounded-sm border border-line ${SOFT[k]}`} />{l}</span>)}</p>
      </Card>
      <Card title="Appointments booked here">
        {real.length ? (
          <Table cols={['Ref', 'Dock', 'Type', 'Trip', 'Window', 'Status', '']}>
            {real.map((a) => (
              <tr key={a.id}>
                <Td className="font-mono">{a.id}</Td><Td>{a.dock}</Td><Td>{a.kind}</Td><Td className="font-mono">{a.trip}</Td>
                <Td>{hm(a.s)}–{hm(a.e)}{new Date(a.s).toDateString() !== new Date().toDateString() && ` · ${new Date(a.s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}</Td>
                <Td><Badge tone={a.st === 'Done' ? 'g' : a.st === 'Checked in' ? 'b' : 'y'}>{a.st}</Badge></Td>
                <Td>{!readOnly && (a.st === 'Booked' ? <Button small onClick={() => { a.st = 'Checked in'; bump() }}>Check in</Button> : a.st === 'Checked in' ? <Button small onClick={() => { a.st = 'Done'; a.e = Math.max(a.s + 6e4, Date.now()); bump() }}>Done</Button> : null)}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No appointments booked here yet</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">{plural(mine.length - real.length, 'other appointment')} today came from the gate system; they block the dock the same way.</p>
      </Card>
    </>
  )
}
