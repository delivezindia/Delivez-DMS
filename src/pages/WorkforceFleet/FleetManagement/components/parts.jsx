import { useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { useBags } from '@/pages/OrderToDelivery/CourierBags/components/parts.jsx'
import { useAuth } from '@/context/AuthContext.jsx'
import { bump } from '@/data/store.js'
import { Badge, Chip, Table, Td } from '@/components/ui'
import { fD, fT, fmtN, inr } from '@/utils/format.js'
import { NETWORK, VCAP } from '@/data/network.js'
import { dest, tripWt } from '@/data/hub.js'
import { FLEET_UI, HUBN, KMC, VCLS, clsName, clsOf, fInfo, isEV, scopeV, setRng } from '../services/fleet.js'

// Network in scope (with the artifact's TR and scopeStns), vehicles in scope (optionally for the
// selected class) and the user.
export function useFleet(byClass = true) {
  const net = useBags()
  const { user } = useAuth()
  setRng(net.scope.rng)
  const V = scopeV(net.cityOK, byClass ? FLEET_UI.cls : '', net.scopeStns)
  return { ...net, V, user: user ?? { name: 'Unknown', role: '' } }
}

export function ClassTabs() {
  const cur = FLEET_UI.cls
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b-[1.5px] border-line">
      {[['', 'All'], ...VCLS.map(([k, l]) => [k, l])].map(([k, l]) => (
        <button key={k || 'all'} role="tab" aria-selected={cur === k} onClick={() => { FLEET_UI.cls = k; bump() }} className={`-mb-[1.5px] shrink-0 border-b-[3px] px-3 py-2 text-[14px] font-semibold ${cur === k ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}>{l}</button>
      ))}
    </div>
  )
}

// Artifact uBar: red over 100%, orange over 85%, brand yellow otherwise.
export const Bar = ({ p, label }) => (
  <div className="grid min-w-[100px] grid-cols-[1fr_44px] items-center gap-1.5">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.min(100, Math.max(0, p))}%`, background: p > 100 ? '#D40511' : p > 85 ? '#e06a00' : '#FFCC00' }} /></div>
    <b className="text-right text-[13px]">{label ?? `${Math.round(p)}%`}</b>
  </div>
)
export const KV = ({ rows, w = 170 }) => (
  <dl className="grid gap-x-2.5 gap-y-1.5 text-[14.5px]" style={{ gridTemplateColumns: `${w}px minmax(0,1fr)` }}>
    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0">{v}</dd></div>)}
  </dl>
)
export const sel = 'min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2 text-[14px] text-ink'
export const say = (toast, r) => (typeof r === 'string' ? toast(r) : r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

// Vehicle summary drawer, opened from any fleet table.
export function VehicleDrawer({ f, onClose }) {
  const i = fInfo(f)
  const two = clsOf(f) === '2W'
  const runs = NETWORK.drs.filter((d) => d.rider === f.who).slice(-12).reverse()
  return (
    <div className="fixed inset-0 z-[85] flex justify-end bg-black/30" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-modal="true" aria-label={`Vehicle ${f.id}`} className="h-full w-[min(520px,100%)] overflow-auto bg-white p-5 shadow-[-10px_0_30px_rgba(0,0,0,.2)]">
        <header className="mb-3 flex items-center justify-between border-b border-line pb-3">
          <div><b className="font-mono text-lg">{f.id}</b><br /><small className="text-muted">{clsName(clsOf(f))} · {f.t}</small></div>
          <button onClick={onClose} aria-label="Close" className="grid size-11 place-items-center"><X className="size-5" /></button>
        </header>
        <div className="mb-3 flex gap-2"><Badge tone={i.av[1]}>{i.av[0]}</Badge>{f.spec && <Chip>{f.spec}</Chip>}</div>
        <KV rows={[
          ['Driver', i.drv], ['Current hub', i.hub], ['GPS', `${i.gps} · ${i.ping} min ago`],
          ['Capacity', `${fmtN(f.cap)} ${f.cap > 50 ? 'kg' : 'drops'} · payload used ${i.pay}%`], [isEV(f) ? 'Battery' : 'Fuel', `${i.lvl}%`],
          ['Odometer', `${fmtN(f.odo)} km · next service at ${fmtN(f.next)} km`],
          ['Insurance', fD(f.ins)], ['Fitness', fD(f.fit)],
          ['Inspection', i.insp ? 'Done today' : 'Due'], ['Ownership', f.own], ['Operating cost', `${inr(i.cost)} for ${fmtN(i.km)} km · ₹${KMC(f)}/km`],
        ]} />
        <h3 className="mb-1 mt-4 font-display text-lg font-bold">Trip history</h3>
        {two ? (
          <Table empty cols={['Run sheet', 'Created', 'Shipments#', 'Status']}>{runs.map((d) => <tr key={d.id}><Td className="font-mono">{d.id}</Td><Td>{fT(d.t)}</Td><Td num>{d.ids.length}</Td><Td>{d.st}</Td></tr>)}</Table>
        ) : (
          <Table empty cols={['Trip', 'Lane', 'Departed', 'Load', 'Status']}>{i.tr.slice(-12).reverse().map((t) => <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{HUBN(t.from)} → {dest(t.to)}</Td><Td>{t.dep ? fT(t.dep) : '—'}</Td><Td>{Math.round((tripWt(t) / (VCAP[t.vt] || 5000)) * 100)}%</Td><Td>{t.st}</Td></tr>)}</Table>
        )}
        <Link to="/fleet-management/vehicle-details" onClick={() => { FLEET_UI.vd = f.id; FLEET_UI.vdT = 'Overview'; onClose() }} className="mt-4 inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Full vehicle details</Link>
      </aside>
    </div>
  )
}
export function useDrawer() {
  const [f, setF] = useState(null)
  const open = (v) => setF(v)
  const node = f ? <VehicleDrawer f={f} onClose={() => setF(null)} /> : null
  const VehLink = ({ v }) => <button className="font-mono text-[13.5px] font-semibold text-info hover:underline" onClick={() => open(v)}>{v.id}</button>
  return { node, VehLink }
}
