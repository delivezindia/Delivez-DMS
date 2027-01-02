import { USE_API } from '@/config/env.js'
import { LiveYardManagement } from './components/LiveYard.jsx'
import { gt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Kpis, PageHead, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { BAYS, DAP, YARD, bookDock, yardList } from './services/hubOps.js'
import { FacSelect, HT, Sub, useHub } from './components/parts.jsx'

export default function YardManagement(props) {
  return USE_API ? <LiveYardManagement {...props} /> : <SampleYardManagement {...props} />
}

function SampleYardManagement({ readOnly }) {
  const { fac: f, cityOK } = useHub()
  const toast = useToast()
  const list = yardList(f)
  const occ = Object.entries(YARD).filter(([, y]) => y.f === f && y.bay && !y.out && !y.dock).map(([id, y]) => ({ id, bay: y.bay }))
  const state = (t, dir) => {
    const y = YARD[t.id]
    if (y?.dock) return `At dock ${y.dock}`
    if (y?.bay) return `Parked ${y.bay}`
    if (y?.in) return 'Inside gate'
    return dir === 'Inbound' && t.st === 'Departed' ? `Expected ${fT(t.eta).split(', ')[1]}` : 'At gate'
  }

  return (
    <>
      <PageHead title="Yard management" sub="Vehicles at the gate, in the yard, on parking bays and at docks, with entry and exit times." />
      <FacSelect cityOK={cityOK} value={f} />
      <Kpis items={[{ v: list.filter(([t]) => !YARD[t.id]?.in).length, l: 'At gate or expected' }, { v: list.filter(([t]) => YARD[t.id]?.in).length, l: 'Inside' }, { v: `${occ.length} / 24`, l: 'Parking bays used' }, { v: DAP.filter((a) => a.f === f && a.st === 'Checked in').length, l: 'At docks' }]} />
      <Card title="Vehicles">
        <Sub>Outbound vehicles leave through the trip dispatch; inbound vehicles gate out after unloading.</Sub>
        <HT cols={['Vehicle', 'Trip', 'Direction', 'Gate in', 'Location', '']}>
          {list.map(([t, dir]) => {
            const y = YARD[t.id]
            return (
              <tr key={t.id}>
                <Td className="font-mono">{t.veh}<br /><small className="font-sans text-muted">{t.vt} · {t.drv}</small></Td>
                <Td className="font-mono">{t.id}</Td>
                <Td>{dir}</Td>
                <Td>{y?.in ? fT(y.in).split(', ')[1] : '—'}</Td>
                <Td>{state(t, dir)}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex flex-nowrap gap-1.5">
                      {!y?.in && !(dir === 'Inbound' && t.st === 'Departed') && <Button small variant="primary" onClick={() => {
                        const used = new Set(Object.values(YARD).filter((x) => x.f === f && x.bay && !x.out).map((x) => x.bay))
                        const bay = BAYS.find((b) => !used.has(b)) ?? ''
                        YARD[t.id] = { f, in: Date.now(), bay }
                        bump()
                        toast(`${t.veh} gated in · parked at ${bay || 'overflow'}`)
                      }}>Gate in</Button>}
                      {y?.in && !y.dock && <Button small onClick={() => {
                        const k = dir === 'Inbound' ? 'Unloading' : 'Loading'
                        const a = DAP.find((x) => x.trip === t.id && x.kind === k && x.st !== 'Done') ?? bookDock(f, t, k)
                        if (!a) return toast('No dock free in the next 24 h', true)
                        a.st = 'Checked in'
                        a.s = Math.min(a.s, Date.now())
                        y.dock = a.dock
                        bump()
                        toast(`${t.veh} at dock ${a.dock} for ${a.kind.toLowerCase()}`)
                      }}>Send to dock</Button>}
                      {y?.in && (dir === 'Inbound' || t.st !== 'Planned') && <Button small onClick={() => {
                        y.out = Date.now()
                        const a = DAP.find((x) => x.trip === t.id && x.st === 'Checked in')
                        if (a) { a.st = 'Done'; a.e = Date.now() }
                        bump()
                        toast('Gated out')
                      }}>Gate out</Button>}
                    </div>
                  )}
                </Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title="Parking bays">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-1.5">
          {BAYS.map((b) => {
            const y = occ.find((x) => x.bay === b)
            return <div key={b} className={`rounded-lg border-[1.5px] px-2 py-1.5 text-xs ${y ? 'border-ink bg-brand-soft' : 'border-dashed border-line'}`}><b className="block font-mono">{b}</b>{y ? gt(y.id)?.veh : 'Free'}</div>
          })}
        </div>
      </Card>
    </>
  )
}
