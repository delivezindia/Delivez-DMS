import { ST } from '@/data/network.js'

const TONE = {
  g: 'bg-[#e1f4ea] text-ok',
  r: 'bg-[#fde8ea] text-accent',
  b: 'bg-[#e7edff] text-info',
  y: 'bg-brand-soft text-ink',
  n: 'bg-panel-2 text-ink',
}

export default function Badge({ tone = 'n', children }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] font-bold ${TONE[tone] ?? TONE.n}`}>{children}</span>
}

export const StatusBadge = ({ st }) => <Badge tone={ST[st][1]}>{ST[st][0]}</Badge>

export const SlaBadge = ({ v }) => (v == null ? <Badge>—</Badge> : <Badge tone={v >= 95 ? 'g' : v >= 85 ? 'y' : 'r'}>{v}%</Badge>)

const SEV = { P1: 'bg-[#D40511]', P2: 'bg-[#e06a00]', P3: 'bg-[#b08900]', P4: 'bg-[#6b6b66]' }
export const SevBadge = ({ sev }) => <span className={`inline-block rounded-md px-2 py-0.5 font-mono text-xs font-extrabold text-white ${SEV[sev]}`}>{sev}</span>

// tone 'ok' / 'er' as the artifact's .chip.ok and .chip.er
export const Chip = ({ children, dark, tone }) => (
  <span className={`mr-0.5 inline-block whitespace-nowrap rounded-md border px-1.5 text-xs font-semibold ${dark ? 'border-ink bg-ink text-brand' : tone === 'ok' ? 'border-transparent bg-[#e1f4ea]' : tone === 'er' ? 'border-transparent bg-[#fde2e2] text-accent' : 'border-line'}`}>{children}</span>
)
