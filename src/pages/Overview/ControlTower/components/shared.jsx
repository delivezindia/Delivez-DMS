import { useScope } from '@/context/ScopeContext.jsx'
import { Note } from '@/components/ui'

export const countBy = (L) => L.reduce((c, o) => ((c[o.st] = (c[o.st] || 0) + 1), c), {})
export const isOpen = (o) => !['DEL', 'RTO'].includes(o.st)

export function ScopeNote() {
  const { label } = useScope()
  return (
    <Note>
      Figures follow the header filters ({label}). Revenue and cost use standard Delivez rate and per-km cost tables on sample data.
    </Note>
  )
}

// Small select used in page headers (region / city / hub pickers).
export const HeadSelect = ({ value, onChange, options, label }) => (
  <select
    value={value}
    onChange={(e) => onChange(e.target.value)}
    aria-label={label}
    className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px]"
  >
    {options.map(([v, l]) => (
      <option key={v} value={v}>
        {l}
      </option>
    ))}
  </select>
)

export const SetInHeader = ({ what }) => <span className="rounded-full bg-[#e7edff] px-2.5 py-1 text-[12.5px] font-bold text-info">{what} set in header</span>
