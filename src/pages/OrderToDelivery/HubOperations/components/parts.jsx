import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { hubName } from '@/data/hub.js'
import { HUB_UI, facilities, hubList, selectedFac, selectedHub } from '../services/hubOps.js'

export function useHub() {
  const net = useNetwork()
  return { ...net, hub: selectedHub(net.cityOK, net.scope.hub), fac: selectedFac(net.cityOK, net.scope.hub) }
}

const selCls = 'min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px]'
export function HubSelect({ cityOK, value }) {
  return (
    <select aria-label="Hub" className={selCls} value={value} onChange={(e) => { HUB_UI.hub = e.target.value; HUB_UI.scn = { ...HUB_UI.scn, mf: '', trip: '', last: null, err: '' }; bump() }}>
      {hubList(cityOK).map((k) => <option key={k} value={k}>{hubName(k)}</option>)}
    </select>
  )
}
export function FacSelect({ cityOK, value }) {
  return (
    <label className="flex flex-col gap-1 text-[13.5px] text-muted">
      Facility
      <select aria-label="Facility" className={selCls} value={value} onChange={(e) => { HUB_UI.fac = e.target.value; bump() }}>
        {facilities(cityOK).map((k) => <option key={k} value={k}>{hubName(k)}</option>)}
      </select>
    </label>
  )
}
export function Segment({ value, onChange, items }) {
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b-[1.5px] border-line">
      {items.map(([k, l]) => (
        <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={`-mb-[1.5px] shrink-0 border-b-[3px] px-3.5 py-2.5 font-semibold ${value === k ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
          {l}
        </button>
      ))}
    </div>
  )
}
export const Bar = ({ pct, tone }) => (
  <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2">
    <i className="block h-full" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: tone ?? (pct > 100 ? '#D40511' : pct > 85 ? '#e0a800' : '#FFCC00') }} />
  </div>
)
export const KV = ({ rows }) => (
  <dl className="grid grid-cols-[150px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
    {rows.filter(Boolean).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0 [overflow-wrap:anywhere]">{v}</dd></div>)}
  </dl>
)
// Beep on scan: high tone ok, one mid tone for a warning (duplicate), two low tones on error.
// One shared AudioContext: browsers cap how many can be open.
let AC = null
export function beep(ok) {
  try {
    AC ??= new (window.AudioContext || window.webkitAudioContext)()
    const C = AC
    if (C.state === 'suspended') C.resume()
    const tone = (f, at, type) => {
      const o = C.createOscillator()
      const g = C.createGain()
      o.type = type
      o.frequency.value = f
      g.gain.value = 0.08
      o.connect(g).connect(C.destination)
      o.start(C.currentTime + at)
      o.stop(C.currentTime + at + 0.12)
    }
    if (ok === 'warn') {
      tone(660, 0, 'triangle')
      tone(660, 0.18, 'triangle')
    } else if (ok) tone(1320, 0, 'sine')
    else {
      tone(220, 0, 'square')
      tone(180, 0.15, 'square')
    }
  } catch {
    /* audio not available */
  }
}
