import { Link } from 'react-router-dom'
import { Chip } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { LC, lcStage } from '../services/lifecycle.js'

export const DETAIL = (o) => `/delivery-management/all-deliveries/${o.id}`

export const ShipLink = ({ o, sub }) => (
  <>
    <Link to={DETAIL(o)} className="whitespace-nowrap font-mono text-[.88em] font-semibold text-info hover:underline">
      {o.awb || o.id}
    </Link>
    {sub && (
      <>
        <br />
        <small className="text-muted">{sub}</small>
      </>
    )}
  </>
)

const SVC = { 'Same day': 'SAME DAY', Express: 'EXPRESS', Standard: 'STANDARD', 'Scheduled slot': 'SLOT', 'Pickup point': 'PICKUP PT', 'Open box': 'OPEN BOX', Appointment: 'B2B APPT', 'Dock delivery': 'B2B DOCK' }

export function ServiceChips({ o }) {
  const red = 'border-accent text-accent'
  return (
    <span className="inline-flex flex-wrap gap-0.5">
      {o.hold && <span className={`rounded-md border px-1.5 text-xs font-semibold ${red}`} title={String(o.hold)}>On hold</span>}
      {o.par && <Chip>{o.par}</Chip>}
      {o.cons && <Chip>Consolidated</Chip>}
      {o.blk && <span className={`rounded-md border px-1.5 text-xs font-semibold ${red}`} title={o.blk}>Blocked · WMS</span>}
      {o.icp && <span className={`rounded-md border px-1.5 text-xs font-semibold ${red}`}>Intercept</span>}
      <Chip dark>{o.kind && o.kind !== 'Forward' ? o.kind.toUpperCase() : SVC[o.opt] ?? o.opt.toUpperCase()}</Chip>
      {o.slot && <Chip>{o.slot}</Chip>}
      {o.ob && o.opt !== 'Open box' && <Chip>Open box</Chip>}
      {o.qc && <Chip>Doorstep QC</Chip>}
      {o.pay === 'COD' && <span className={`rounded-md border px-1.5 text-xs font-semibold ${red}`}>COD {inr(o.cod)}</span>}
      {o.pcs > 1 && <Chip>{o.pcs} pcs</Chip>}
    </span>
  )
}

// Dark bar above a table for bulk actions.
export const BulkBar = ({ children }) => (
  <div className="sticky top-[var(--hdr-h,62px)] z-[5] mb-2.5 flex flex-wrap items-center gap-2 rounded-lg bg-ink px-3 py-2 text-white [&_button]:border-[#444] [&_button]:bg-[#222] [&_button]:text-white">
    {children}
  </div>
)

export const Check = ({ checked, onChange, label }) => (
  <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} className="size-[18px] accent-ink" />
)

// ✓ / ✕ / – / ○ checklist. items = [[label, ok, note]] where ok: true | false | null | 'auto'
export function CheckList({ items }) {
  const mark = (ok) => (ok === true ? ['✓', 'text-ok'] : ok === false ? ['✕', 'text-accent'] : ok === null ? ['–', 'text-muted'] : ['○', 'text-muted'])
  return (
    <ul className="mt-1.5 text-[13.5px]">
      {items.map(([l, ok, note]) => {
        const [m, c] = mark(ok)
        return (
          <li key={l} className={`flex gap-[7px] py-[3px] ${ok === null ? 'text-muted' : ''}`}>
            <b className={`w-3.5 shrink-0 ${c}`}>{m}</b>
            <span>
              <b className="font-semibold">{l}</b>
              {note && <span className="text-muted"> · {note}</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

// 9-segment progress for one shipment.
export function StageBar({ o, children, checks }) {
  const s = lcStage(o)
  return (
    <div className="mt-3 rounded-lg border-[1.5px] border-line bg-panel p-3">
      <div className="grid grid-cols-9 gap-[3px]">
        {LC.map((x, i) => (
          <i key={i} title={`${i + 1}. ${x[0]}`} className={`h-[7px] rounded ${i < s ? 'bg-ink' : i === s ? 'bg-brand outline-[1.5px] outline-ink' : 'bg-panel-2'}`} />
        ))}
      </div>
      <p className="mt-1.5">
        <b>{s > 8 ? ({ CXL: 'Cancelled', CON: 'Consolidated into another shipment', SPL: 'Split into child shipments' }[o.st] ?? 'Closed · all 9 stages complete') : `Stage ${s + 1} of 9 · ${LC[s][0]}`}</b>
        {s <= 8 && (
          <>
            <br />
            <small className="text-muted">{LC[s][1]}</small>
          </>
        )}
      </p>
      {checks?.length > 0 && <CheckList items={checks} />}
      {children && <div className="mt-2 flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}
