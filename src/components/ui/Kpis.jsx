import { Link } from 'react-router-dom'

// KPI tiles: items = [{ v, l, tone: 'r' | 'k', to, sub }]
export default function Kpis({ items }) {
  return (
    <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2.5">
      {items.map(({ v, l, tone, to, sub }) => {
        const cls = `block rounded-xl border px-3.5 py-3 ${tone === 'k' ? 'border-ink bg-ink text-white' : 'border-line bg-panel'} ${to ? 'hover:border-ink' : ''}`
        const body = (
          <>
            <b className={`block font-display text-[clamp(28px,3vw,38px)] font-extrabold leading-none ${tone === 'r' ? 'text-accent' : tone === 'k' ? 'text-brand' : ''}`}>
              {v}
            </b>
            <span className={`text-sm ${tone === 'k' ? 'text-[#bbb]' : 'text-muted'}`}>{l}</span>
            {sub && <small className="block text-xs text-muted">{sub}</small>}
          </>
        )
        return to ? (
          <Link key={l} to={to} className={cls}>
            {body}
          </Link>
        ) : (
          <div key={l} className={cls}>
            {body}
          </div>
        )
      })}
    </div>
  )
}
