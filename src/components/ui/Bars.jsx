// Horizontal bar rows: rows = [[label, value, extra?, color?]]
export default function Bars({ rows, fmt = (x) => x, labelW = 150 }) {
  const max = Math.max(...rows.map((r) => r[1]), 1)
  return rows.map(([label, v, extra, color]) => (
    <div key={label}>
      <div className="my-1.5 grid items-center gap-2 text-sm" style={{ gridTemplateColumns: `${labelW}px minmax(0,1fr) auto` }}>
        <span className="truncate">{label}</span>
        <div className="h-4 overflow-hidden rounded-[5px] bg-panel-2">
          <i className="block h-full" style={{ width: `${(v / max) * 100}%`, background: color ?? '#FFCC00' }} />
        </div>
        <b className="min-w-11 text-right">{fmt(v)}</b>
      </div>
      {extra && <p className="-mt-1 mb-2 text-[13px] text-muted" style={{ marginLeft: labelW + 8 }}>{extra}</p>}
    </div>
  ))
}

export const Meter = ({ value, warn }) => (
  <div className="grid grid-cols-[minmax(40px,1fr)_46px] items-center gap-1.5">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2">
      <i className="block h-full" style={{ width: `${Math.min(100, value)}%`, background: warn ? '#e06a00' : '#FFCC00' }} />
    </div>
    <b className="text-right text-[13px]">{value}%</b>
  </div>
)
