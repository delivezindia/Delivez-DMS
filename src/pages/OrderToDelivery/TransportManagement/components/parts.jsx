import { Children, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Empty, Table } from '@/components/ui'
import { MFS } from '@/data/hub.js'
import { NETWORK } from '@/data/network.js'
import { CHAIN } from '../services/transport.js'

// Network in scope plus the bags holding an order in scope (artifact MF()) and the trips carrying
// one of those bags (artifact TR()), so business, date range and city scope match the artifact.
export function useTM() {
  const net = useNetwork()
  const { bags, trips } = useMemo(() => {
    const ids = new Set(net.orders.map((o) => o.id))
    const B = MFS.filter((m) => m.ids.some((i) => ids.has(i)))
    const inB = new Set(B.map((m) => m.id))
    return { bags: B, trips: NETWORK.trips.filter((t) => (t.mfs || []).some((i) => inB.has(i))) }
  }, [net])
  return { ...net, bags, trips }
}
// Artifact .bar: a thin yellow progress bar.
export const PBar = ({ p }) => (
  <div className="h-2 overflow-hidden rounded bg-panel-2"><i className="block h-full bg-brand" style={{ width: `${Math.max(0, Math.min(100, p))}%` }} /></div>
)
// Artifact merr: error line inside a modal.
export const MErr = ({ children }) => (children ? <p role="alert" className="mt-2 text-[14px] font-semibold text-accent">{children}</p> : null)

export const selCls = 'min-h-[42px] rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[16px] text-ink'
export const Sel = ({ label, value, onChange, children, className = '', ...rest }) => (
  <label className={`flex flex-col gap-1 text-[13.5px] text-muted ${className}`}>
    {label}
    <select className={selCls} value={value} onChange={(e) => onChange(e.target.value)} {...rest}>{children}</select>
  </label>
)
// Artifact .frm: form fields in a responsive grid.
export const Frm = ({ children, className = '' }) => <div className={`my-2.5 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2.5 ${className}`}>{children}</div>

// Artifact kvT: label / value list.
export const KV = ({ rows, w = 130 }) => (
  <dl className="mb-3.5 grid gap-x-2.5 gap-y-1.5 text-[14.5px]" style={{ gridTemplateColumns: `${w}px minmax(0,1fr)` }}>
    {rows.filter(Boolean).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="m-0 min-w-0">{v}</dd></div>)}
  </dl>
)

// Artifact uBar: bar plus the percentage; orange above 85%, red above 100%.
export const UBar = ({ u }) => (
  <div className="grid grid-cols-[minmax(40px,1fr)_46px] items-center gap-1.5">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2">
      <i className="block h-full" style={{ width: `${Math.max(0, Math.min(100, u))}%`, background: u > 100 ? '#D40511' : u > 85 ? '#e06a00' : '#FFCC00' }} />
    </div>
    <b className="text-right text-[13px]">{u}%</b>
  </div>
)

// Artifact T2: an empty body shows one 'Nothing to show in this scope' row.
export function HT({ cols, children }) {
  const rows = Children.toArray(children)
  return (
    <Table cols={cols}>
      {rows.length ? rows : <tr><td colSpan={cols.length} className="p-2"><Empty>Nothing to show in this scope</Empty></td></tr>}
    </Table>
  )
}
// Caption under a card title (the artifact's cardH sub-line).
export const Sub = ({ children }) => <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">{children}</p>
// Artifact ck2 checklist: ✓ / ✕ with a short detail.
export const Checks = ({ rows, br = false }) => (
  <ul className="my-2.5 grid list-none gap-1 p-0">
    {rows.map(([l, ok, d]) => (
      <li key={l} className="text-[14px]">
        <b className={ok ? 'text-ok' : 'text-accent'}>{ok ? '✓' : '✕'} {l}</b>{br ? <br /> : ' '}<small className="text-muted">{d}</small>
      </li>
    ))}
  </ul>
)
// Artifact dLink: opens a document in Labels & documents.
export const DocLink = ({ t, id, children }) => (
  <Link to={`/delivery-management/labels-and-documents?doc=${t}&id=${id}`} className="font-semibold text-info">{children}</Link>
)
export const lk = 'font-semibold text-info'

// Movement chain: cells = [{ v, sub, cls: 'done' | 'cur' | 'todo' | 'skip' }] (artifact .chn / .chs).
export function Chain({ cells, note }) {
  const box = {
    done: 'opacity-70 border-ok bg-[#e1f4ea]',
    cur: 'border-[#d4a514] bg-[#fdf6dc] shadow-[0_0_0_3px_#FFCC00]',
    todo: 'border-line bg-panel',
    skip: 'border-dashed border-line bg-panel',
  }
  const num = { done: 'bg-ok text-white', todo: 'bg-panel-2 text-muted', skip: 'bg-panel-2 text-muted' }
  return (
    <>
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-3">
        {CHAIN.map(([l, d, to], i) => {
          const c = cells[i] || {}
          return (
            <Link key={l} to={to} className={`flex min-w-0 items-center gap-2.5 rounded-[10px] border-[1.5px] px-3 py-2.5 text-ink ${box[c.cls] ?? 'border-[#d4a514] bg-[#fdf6dc]'}`}>
              <span className={`grid size-[34px] shrink-0 place-items-center rounded-full text-[13px] font-extrabold ${num[c.cls] ?? 'bg-brand text-[#111]'}`}>{String(i + 1).padStart(2, '0')}</span>
              <span className="grid min-w-0"><b>{l}</b><small className="text-muted">{c.sub || d}</small></span>
              {c.v !== undefined && <span className="ml-auto text-[22px] font-extrabold">{c.v}</span>}
            </Link>
          )
        })}
      </div>
      {note && <p className="mt-2 text-[13.5px] text-muted">{note}</p>}
    </>
  )
}
