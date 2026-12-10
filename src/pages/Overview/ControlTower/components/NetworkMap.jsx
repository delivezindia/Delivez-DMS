// Schematic map of gateways and line-haul lanes. Yellow animated lanes have trucks on the road.
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { HUBS, LANES } from '@/data/network.js'

const xs = Object.values(HUBS).map((h) => h.x)
const ys = Object.values(HUBS).map((h) => h.y)

export function projector(W, H, pad = 46, top = 28, bottom = 32) {
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return {
    sx: (x) => pad + ((x - x0) / (x1 - x0)) * (W - 2 * pad),
    sy: (y) => top + ((y - y0) / (y1 - y0)) * (H - top - bottom),
  }
}

/** load: { BLR: 12, ... } shipments at each gateway's stations; activeTrips: departed line-haul trips */
export default function NetworkMap({ load, activeTrips }) {
  const W = 640
  const H = 400
  const { sx, sy } = projector(W, H)
  const hasFc = (k) => Object.values(FCS).some((f) => f.city === k)

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Map of Delivez gateways and active line-haul lanes">
      {LANES.map(([a, b]) => (
        <line key={a + b} x1={sx(HUBS[a].x)} y1={sy(HUBS[a].y)} x2={sx(HUBS[b].x)} y2={sy(HUBS[b].y)} stroke="#e2e1d9" strokeWidth="2" />
      ))}
      {activeTrips.map((t) => (
        <line key={t.id} className="lane-active" x1={sx(HUBS[t.from].x)} y1={sy(HUBS[t.from].y)} x2={sx(HUBS[t.to].x)} y2={sy(HUBS[t.to].y)} stroke="#FFCC00" strokeWidth="5" strokeLinecap="round" />
      ))}
      {Object.entries(HUBS).map(([k, h]) => {
        const x = sx(h.x)
        const y = sy(h.y)
        const r = 9 + Math.sqrt(load[k] || 0) * 3.2
        // label on the left near the right edge, or when another gateway sits just to the right (BLR next to MAA)
        const crowded = Object.values(HUBS).some((o) => o !== h && sx(o.x) > x && sx(o.x) - x < 170 && Math.abs(sy(o.y) - y) < 34)
        const left = x > W * 0.7 || crowded
        const fc = hasFc(k)
        return (
          <g key={k}>
            <circle cx={x} cy={y + 2} r={r} fill="rgba(0,0,0,.18)" />
            <circle cx={x} cy={y} r={r} fill={fc ? '#111' : '#fff'} stroke="#111" strokeWidth="2.5" />
            {fc && <rect x={x - 4} y={y - 4} width="8" height="8" fill="#FFCC00" />}
            <text x={left ? x - r - 6 : x + r + 6} y={y - 2} textAnchor={left ? 'end' : 'start'} className="fill-ink text-[13px] font-bold">
              {k}
            </text>
            <text x={left ? x - r - 6 : x + r + 6} y={y + 13} textAnchor={left ? 'end' : 'start'} className="fill-muted text-[11.5px]">
              {load[k] || 0} at stations
            </text>
          </g>
        )
      })}
    </svg>
  )
}
