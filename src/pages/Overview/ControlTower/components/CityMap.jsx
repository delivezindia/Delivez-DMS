// Schematic live city map: stations around the city, FC in the corner, riders and delivery dots.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { ST, stationCity } from '@/data/network.js'

const hash = (s) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 10000) / 10000
}

export default function CityMap({ city, orders, name }) {
  const W = 640
  const H = 380
  const cx = W / 2
  const cy = H / 2
  const sts = Object.keys(STATIONS).filter((k) => stationCity(k) === city)
  const fc = Object.keys(FCS).find((k) => FCS[k].city === city)
  const pos = Object.fromEntries(sts.map((k, i) => {
    const a = (i / sts.length) * 6.283 + 0.6
    return [k, [cx + Math.cos(a) * 150, cy + Math.sin(a) * 105]]
  }))
  const fp = [cx - 230, cy + 130]
  const label = 'fill-ink text-[12px] font-semibold [paint-order:stroke] stroke-panel [stroke-width:3px]'

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-lg border border-line" role="img" aria-label={`Schematic live map of ${name}`}>
      <rect width={W} height={H} fill="#f6f6f2" />
      <g stroke="#e2e1d9" strokeWidth="10" fill="none" strokeLinecap="round">
        <path d={`M0 ${H * 0.62} C${W * 0.3} ${H * 0.5} ${W * 0.62} ${H * 0.78} ${W} ${H * 0.55}`} />
        <path d={`M${W * 0.42} 0 C${W * 0.48} ${H * 0.4} ${W * 0.36} ${H * 0.7} ${W * 0.46} ${H}`} />
        <ellipse cx={cx} cy={cy} rx="250" ry="150" />
      </g>
      {fc && (
        <>
          {sts.map((k) => (
            <line key={k} x1={fp[0]} y1={fp[1]} x2={pos[k][0]} y2={pos[k][1]} stroke="#111" strokeWidth="2" strokeDasharray="5 5" opacity=".4" />
          ))}
          <rect x={fp[0] - 14} y={fp[1] - 14} width="28" height="28" rx="5" fill="#111" stroke="#FFCC00" strokeWidth="3" />
          <text x={fp[0] + 20} y={fp[1] + 5} className={label}>{FCS[fc].name}</text>
        </>
      )}
      {orders
        .filter((o) => ['OFD', 'DEL', 'NDR'].includes(o.st) && pos[o.stn])
        .map((o) => {
          const [x, y] = pos[o.stn]
          const a = hash(o.id) * 6.283
          const d = 30 + hash(o.id + 'd') * 70
          const f = o.st === 'OFD' ? 0.55 : 1
          const px = x + Math.cos(a) * d * f
          const py = y + Math.sin(a) * d * 0.8 * f
          return (
            <g key={o.id}>
              <title>{`${o.awb} · ${ST[o.st][0]}${o.rider ? ' · ' + o.rider : ''}`}</title>
              {o.st === 'OFD' ? (
                <circle className="rider-dot" cx={px} cy={py} r="6" fill="#FFCC00" stroke="#111" strokeWidth="2" />
              ) : (
                <circle cx={px} cy={py} r="4.5" fill={o.st === 'DEL' ? '#0b7a4b' : '#D40511'} />
              )}
            </g>
          )
        })}
      {sts.map((k) => {
        const [x, y] = pos[k]
        const n = orders.filter((o) => o.stn === k && ['INB', 'DS', 'HOLD'].includes(o.st)).length
        const r = Math.min(40, 14 + n * 1.5) // capped so busy stations never cover their neighbours
        return (
          <g key={k}>
            <circle cx={x} cy={y} r={r} fill="#fff" stroke="#111" strokeWidth="3" />
            <text x={x} y={y + 4} textAnchor="middle" className="fill-ink font-display text-[13px] font-extrabold">{n}</text>
            <text x={x} y={y + r + 16} textAnchor="middle" className={label}>{STATIONS[k].name}</text>
          </g>
        )
      })}
    </svg>
  )
}
