import { Children, cloneElement, isValidElement, useContext, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { AuthContext } from '@/context/AuthContext.jsx'
import { tierIn } from '@/config/permissions.js'
import { useToast } from './Toast.jsx'
import { useLayer } from './layers.js'

// Data table. cols = ['Label', 'Amount#'] — a trailing # right-aligns the column.
// Artifact section 53 (tblEnhance): a table inside a card with 12 or more rows gets the shared
// toolbar — search, column filters, column picker, saved views, full screen, CSV export (admin and
// city roles), row selection, header sort and 25 rows a page. Administration screens are left plain.

// Table state per screen and table position, kept between visits (artifact S.tbs / S.tvw).
const LS = 'dms_tbs'
const load = () => { try { return JSON.parse(localStorage.getItem(LS)) || {} } catch { return {} } }
const DB = load()
DB.tbs ??= {}
DB.tvw ??= {}
DB.tvn ??= 0
const save = () => { try { localStorage.setItem(LS, JSON.stringify(DB)) } catch { /* storage full or blocked */ } }
const PER = 25
const num = (s) => parseFloat(s.replace(/[₹,%\s]|kg|km|ms|h\b/g, ''))
const label = (c) => (typeof c === 'string' ? (c.endsWith('#') ? c.slice(0, -1) : c) : '')
const isFiller = (el) => {
  const k = isValidElement(el) ? Children.toArray(el.props.children) : []
  return k.length === 1 && isValidElement(k[0]) && (k[0].props.colSpan ?? 1) > 1
}

function Head({ cols }) {
  return cols.map((c, i) => {
    const n = typeof c === 'string' && c.endsWith('#')
    return (
      <th key={i} className={`whitespace-nowrap border-b-[1.5px] border-line p-2 text-[13px] font-semibold text-muted ${n ? 'text-right' : 'text-left'}`}>
        {n ? c.slice(0, -1) : c}
      </th>
    )
  })
}

// `empty`: with no rows, show the artifact T2 row "Nothing to show in this scope" (opt-in).
export default function Table({ cols, children, className = '', empty = false }) {
  if (empty && !Children.toArray(children).length) {
    children = <tr><td colSpan={cols.length} className="border-b border-line px-2 py-[9px]"><div className="rounded-lg border-[1.5px] border-dashed border-line p-[22px] text-center text-muted">Nothing to show in this scope</div></td></tr>
  }
  const rows = Children.toArray(children)
  const data = rows.filter((r) => !isFiller(r))
  const ref = useRef(null)
  const [key, setKey] = useState(null) // set once the table is known to sit in a card on an operational screen
  const want = data.length >= 12 && rows.length === data.length && rows.every((r) => isValidElement(r) && r.type === 'tr')

  useLayoutEffect(() => {
    const tb = ref.current
    if (!tb || !want) return setKey(null)
    if (!tb.closest('[data-card]') || tb.closest('[role="dialog"]') || window.location.pathname.startsWith('/administration/')) return setKey(null)
    const all = [...document.querySelectorAll('main [data-card] table')]
    setKey(`${window.location.pathname}#${all.indexOf(tb)}`)
  }, [want])

  if (!key || !want) {
    return (
      <div className="overflow-x-auto">
        <table ref={ref} className={`w-full border-collapse text-[14.5px] ${className}`}>
          <thead><tr><Head cols={cols} /></tr></thead>
          <tbody className="[&>tr:hover>td]:bg-[#fbfaf5]">{children}</tbody>
        </table>
      </div>
    )
  }
  return <Enhanced tkey={key} tref={ref} cols={cols} rows={data} className={className} />
}

function Enhanced({ tkey, tref, cols, rows, className }) {
  const toast = useToast()
  const role = useContext(AuthContext)?.user?.role
  const [, redraw] = useReducer((x) => x + 1, 0)
  const st = (DB.tbs[tkey] ??= { q: '', hid: [], sort: null, pg: 0, fs: 0, cf: [] })
  const vw = DB.tvw[tkey] ?? []
  const H = cols.map(label)
  const txt = useRef({}) // row key → cell texts, read from the rendered rows
  const [sel, setSel] = useState(() => new Set())
  const [cfo, setCfo] = useState(false)
  const [, setSig] = useState('')

  // Read each row's cell text after render; re-run the filter when the texts change.
  useLayoutEffect(() => {
    const body = tref.current?.tBodies[0]
    if (!body) return
    const m = {}
    ;[...body.rows].forEach((r) => { if (r.dataset.rk) m[r.dataset.rk] = [...r.cells].slice(1).map((c) => c.textContent || '') })
    txt.current = m
    setSig(JSON.stringify(m).length + ':' + Object.keys(m).join('|'))
  })
  // Full screen: the card covers the window; Escape leaves it (when nothing is open above it).
  useEffect(() => {
    const card = tref.current?.closest('[data-card]')
    if (!card) return
    card.classList.toggle('tfs', !!st.fs)
    if (st.fs) return () => card.classList.remove('tfs')
  })
  useLayer(!!st.fs, () => { st.fs = 0; save(); redraw() })

  const rk = (r, i) => String(r.key ?? i)
  const cell = (r, i, j) => txt.current[rk(r, i)]?.[j] ?? ''
  const q = st.q.toLowerCase()
  let L = rows.map((r, i) => [r, i]).filter(([r, i]) => {
    const t = txt.current[rk(r, i)]
    if (!t) return true
    return (!q || t.join('').toLowerCase().includes(q)) && st.cf.every((f, j) => !f || (t[j] || '').toLowerCase().includes(f.toLowerCase()))
  })
  if (st.sort) {
    const [j, d] = st.sort
    L = L.slice().sort(([a, ai], [b, bi]) => {
      const x = cell(a, ai, j), y = cell(b, bi, j), nx = num(x), ny = num(y)
      return (isNaN(nx) || isNaN(ny) ? x.localeCompare(y) : nx - ny) * d
    })
  }
  const pages = Math.max(1, Math.ceil(L.length / PER))
  st.pg = Math.min(st.pg, pages - 1)
  const show = new Set(L.slice(st.pg * PER, st.pg * PER + PER).map(([r, i]) => rk(r, i)))
  const inL = new Set(L.map(([r, i]) => rk(r, i)))
  const order = [...L, ...rows.map((r, i) => [r, i]).filter(([r, i]) => !inL.has(rk(r, i)))]
  const upd = (f) => { f(); save(); redraw() }
  const visible = order.filter(([r, i]) => show.has(rk(r, i)))
  const allOn = visible.length > 0 && visible.every(([r, i]) => sel.has(rk(r, i)))

  const csv = (only) => [H.filter((h, i) => !st.hid.includes(i)), ...order.filter(([r, i]) => (only ? sel.has(rk(r, i)) : show.has(rk(r, i)))).map(([r, i]) => H.map((h, j) => cell(r, i, j).trim()).filter((x, j) => !st.hid.includes(j)))]
    .map((a) => a.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
  const copy = async (only) => {
    try { await navigator.clipboard.writeText(csv(only)); toast(only ? 'Selected rows copied' : 'CSV copied to clipboard') } catch { toast('Copy is blocked here', true) }
  }
  const saveView = () => {
    DB.tvn += 1
    const n = `View ${DB.tvn}` + (st.q ? ` · “${st.q}”` : '') + (st.sort ? ` · sorted by ${H[st.sort[0]]}` : '')
    ;(DB.tvw[tkey] ??= []).push({ n, s: { q: st.q, hid: st.hid, sort: st.sort, cf: st.cf } })
    save(); toast('View saved'); redraw()
  }
  const hideCss = st.hid.map((j) => `[data-tbk="${CSS.escape(tkey)}"] tr > :nth-child(${j + 2}){display:none}`).join('')
  const btn = 'inline-flex min-h-[34px] items-center justify-center whitespace-nowrap rounded-lg border-[1.5px] border-line bg-white px-2.5 text-sm font-semibold text-ink hover:border-ink'
  const lk = 'font-semibold text-info hover:underline disabled:cursor-not-allowed disabled:opacity-45'
  const pg = 'inline-grid size-8 place-items-center rounded-md align-middle text-base font-semibold text-info hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-45'

  return (
    <>
      {hideCss && <style>{hideCss}</style>}
      <div className="tbx mb-2 flex flex-wrap items-center gap-1.5">
        <input className="min-h-[34px] min-w-[150px] max-w-[280px] flex-1 rounded-md border border-line bg-white px-2.5 text-sm" placeholder="Search this table" aria-label="Search this table" value={st.q} onChange={(e) => upd(() => { st.q = e.target.value; st.pg = 0 })} />
        <button type="button" className={btn} onClick={() => setCfo((x) => !x)}>Column filters</button>
        <details className="relative">
          <summary className={`${btn} cursor-pointer list-none`}>Columns</summary>
          <div className="absolute z-20 max-h-[280px] min-w-[200px] overflow-auto rounded-[10px] border border-line bg-white p-2 shadow-[0_10px_30px_rgba(0,0,0,.2)]">
            {H.map((h, i) => h && (
              <label key={i} className="flex items-center gap-1.5 py-0.5 text-sm">
                <input type="checkbox" checked={!st.hid.includes(i)} onChange={(e) => upd(() => { st.hid = e.target.checked ? st.hid.filter((x) => x !== i) : [...st.hid, i] })} /> {h}
              </label>
            ))}
          </div>
        </details>
        <select aria-label="Saved views" className="min-h-[34px] w-auto rounded-md border border-line bg-white px-2 text-sm" value="" onChange={(e) => { if (e.target.value === '') return; upd(() => Object.assign(st, JSON.parse(JSON.stringify(vw[+e.target.value].s)))) }}>
          <option value="">Saved views</option>
          {vw.map((x, i) => <option key={i} value={i}>{x.n}</option>)}
        </select>
        <button type="button" className={btn} onClick={saveView}>Save view</button>
        <button type="button" className={btn} onClick={() => upd(() => { st.fs = st.fs ? 0 : 1 })}>{st.fs ? 'Exit full screen' : 'Full screen'}</button>
        {tierIn(role, 'admin', 'city') && <button type="button" className={btn} onClick={() => copy(false)}>Export CSV</button>}
        <span className="ml-auto text-[13px] text-muted">
          {`${L.length} of ${rows.length}${sel.size || pages > 1 ? ' · ' : ''}`}
          {sel.size > 0 && <><b>{`${sel.size} selected`}</b>{' '}<button type="button" className={lk} onClick={() => copy(true)}>Copy selected</button>{pages > 1 && ' · '}</>}
          {pages > 1 && <><button type="button" aria-label="Previous page" className={pg} disabled={!st.pg} onClick={() => upd(() => { st.pg-- })}>‹</button>{` page ${st.pg + 1}/${pages} `}<button type="button" aria-label="Next page" className={pg} disabled={st.pg >= pages - 1} onClick={() => upd(() => { st.pg++ })}>›</button></>}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table ref={tref} data-tbk={tkey} className={`w-full border-collapse text-[14.5px] ${className}`}>
          <thead>
            <tr>
              <th className="w-8 border-b-[1.5px] border-line p-2 text-left">
                <input type="checkbox" aria-label="Select all rows" checked={allOn} onChange={(e) => { const s = new Set(sel); visible.forEach(([r, i]) => (e.target.checked ? s.add(rk(r, i)) : s.delete(rk(r, i)))); setSel(s) }} />
              </th>
              {cols.map((c, i) => {
                const n = typeof c === 'string' && c.endsWith('#')
                return (
                  <th key={i} title="Sort" onClick={() => upd(() => { st.sort = st.sort && st.sort[0] === i ? [i, -st.sort[1]] : [i, 1] })}
                    className={`cursor-pointer whitespace-nowrap border-b-[1.5px] border-line p-2 text-[13px] font-semibold text-muted ${n ? 'text-right' : 'text-left'} ${st.sort && st.sort[0] === i ? "after:opacity-60 after:content-['_↕']" : ''}`}>
                    {n ? c.slice(0, -1) : c}
                  </th>
                )
              })}
            </tr>
            <tr hidden={!st.cf.some(Boolean) && !cfo}>
              <th />
              {H.map((h, i) => (
                <th key={i} className="p-1">
                  <input className="w-full min-w-[60px] rounded border border-line px-1.5 py-1 text-xs font-normal" placeholder="Filter" aria-label={`Filter ${h}`} value={st.cf[i] || ''} onChange={(e) => upd(() => { st.cf[i] = e.target.value; st.pg = 0 })} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="[&>tr:hover>td]:bg-[#fbfaf5]">
            {order.map(([r, i]) => {
              const k = rk(r, i)
              return cloneElement(r, { hidden: !show.has(k), 'data-rk': k },
                <td className="border-b border-line px-2 py-[9px] align-top">
                  <input type="checkbox" aria-label="Select row" checked={sel.has(k)} onChange={(e) => { const s = new Set(sel); if (e.target.checked) s.add(k); else s.delete(k); setSel(s) }} />
                </td>,
                r.props.children,
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

export const Td = ({ children, num, className = '', ...rest }) => (
  <td className={`border-b border-line px-2 py-[9px] align-top ${num ? 'whitespace-nowrap text-right' : ''} ${className}`} {...rest}>
    {children}
  </td>
)
