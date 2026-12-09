import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { crewId, dest } from '@/data/hub.js'
import { Badge, Modal, Table, Td } from '@/components/ui'
import { fT, fmtN } from '@/utils/format.js'
import { CHAIN, bagOf, bagsOf, hubLabel, tripOs, tripWt } from '../services/transport.js'

// Network in scope plus the trips that touch it.
export function useTM() {
  return useNetwork()
}

export const selCls = 'min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink'
export const Sel = ({ label, value, onChange, children, className = '' }) => (
  <label className={`flex flex-col gap-1 text-[13.5px] text-muted ${className}`}>
    {label}
    <select className={selCls} value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
  </label>
)

export const KV = ({ rows, w = 150 }) => (
  <dl className="grid gap-x-2.5 gap-y-1.5 text-[14.5px]" style={{ gridTemplateColumns: `${w}px minmax(0,1fr)` }}>
    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0">{v}</dd></div>)}
  </dl>
)

export const Bar = ({ p, label, warn }) => (
  <div className="min-w-[110px]">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2">
      <i className="block h-full" style={{ width: `${Math.min(100, Math.max(0, p))}%`, background: p > 100 || warn ? '#D40511' : '#FFCC00' }} />
    </div>
    {label != null && <small>{label}</small>}
  </div>
)

export const Checks = ({ rows }) => (
  <ul className="flex flex-col gap-1.5">
    {rows.map(([l, ok, d, extra]) => (
      <li key={l} className="flex items-start gap-2 text-[14.5px]">
        <b className={`grid size-5 shrink-0 place-items-center rounded-full text-xs text-white ${ok ? 'bg-ok' : 'bg-accent'}`}>{ok ? '✓' : '✕'}</b>
        <span><b>{l}</b> <small className="text-muted">{d}</small>{extra}</span>
      </li>
    ))}
  </ul>
)

export const TripSt = ({ t }) => <Badge tone={t.st === 'Arrived' ? 'g' : t.st === 'Departed' ? 'b' : 'y'}>{t.st}</Badge>
export const route = (t) => `${hubLabel(t.fc || t.from)} → ${(t.stops || [t.to]).map(dest).join(' → ')}`

// Movement chain: cells = [{ v, sub, cls: 'done' | 'cur' | 'todo' | 'skip' }]
export function Chain({ cells, note }) {
  const tone = { done: 'border-ok bg-[#e1f4ea]', cur: 'border-ink bg-brand', todo: 'border-line bg-panel-2 opacity-70', skip: 'border-dashed border-line bg-white opacity-60' }
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
        {CHAIN.map(([l, d, to], i) => {
          const c = cells[i] || {}
          return (
            <Link key={l} to={to} className={`flex flex-col gap-0.5 rounded-xl border p-3 hover:border-ink ${tone[c.cls] ?? 'border-line bg-panel-2'}`}>
              <span className="font-mono text-xs text-muted">{String(i + 1).padStart(2, '0')}</span>
              <b className="text-[15px]">{l}</b>
              <small className="text-[12.5px] text-muted">{c.sub || d}</small>
              {c.v !== undefined && <span className="mt-1 font-display text-2xl font-extrabold">{c.v}</span>}
            </Link>
          )
        })}
      </div>
      {note && <p className="mt-2 text-[13.5px] text-muted">{note}</p>}
    </>
  )
}

// Trip sheet: details, bags and shipments.
export function TripSheet({ t, onClose }) {
  const bags = bagsOf(t)
  const os = tripOs(t)
  return (
    <Modal title={`Trip sheet · ${t.id}`} onClose={onClose}>
      <KV rows={[
        ['Route', route(t)],
        ['Kind', `${t.kind}${t.type ? ` · ${t.type}` : ''}`],
        ['Vehicle', `${t.veh} · ${t.vt}`],
        ['Driver', `${t.drv} (${crewId(t)})${t.drv2 ? ` + ${t.drv2}` : ''}`],
        ['Planned departure', t.etd ? fT(t.etd) : '—'],
        ['Departed', t.dep ? fT(t.dep) : 'Not departed'],
        ['ETA', t.eta ? fT(t.eta) : '—'],
        ['Seal', `${t.seal ?? '—'}${t.sealOk === false ? ' · exception on arrival' : t.sealOk ? ' · intact' : ''}`],
        ['Load', `${bags.length || t.bags || 0} bags · ${os.length || t.shp || 0} shipments · ${fmtN(tripWt(t) || t.wt)} kg`],
        ['Origin', FCS[t.fc]?.name ?? hubLabel(t.from)],
      ]} />
      {bags.length > 0 && (
        <div className="mt-3">
          <Table cols={['Bag', 'Seal', 'Destination', 'Shipments#', 'Weight#']}>
            {bags.map((m) => (
              <tr key={m.id}><Td className="font-mono">{bagOf(m)}</Td><Td className="font-mono">{m.seal}</Td><Td>{dest(m.to)}</Td><Td num>{m.ids.length}</Td><Td num>{m.wt} kg</Td></tr>
            ))}
          </Table>
        </div>
      )}
    </Modal>
  )
}
