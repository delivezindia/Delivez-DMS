import { code128 } from '@/utils/code128.js'

export default function Barcode({ value, height = 60, className = '' }) {
  const widths = code128(value)
  const total = widths.reduce((a, b) => a + b, 0)
  let x = 0
  return (
    <svg viewBox={`0 0 ${total} ${height}`} preserveAspectRatio="none" className={`block w-full ${className}`} style={{ height }} role="img" aria-label={`Barcode ${value}`}>
      {widths.map((w, i) => {
        const r = i % 2 === 0 ? <rect key={i} x={x} y="0" width={w} height={height} fill="#000" /> : null
        x += w
        return r
      })}
    </svg>
  )
}
