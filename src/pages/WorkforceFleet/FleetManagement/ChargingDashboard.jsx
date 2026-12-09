import { STATIONS } from '@/config/scope.js'
import { Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { CHG, chargers, clsOf, evGo, evLevel, evStop, isEV } from './services/fleet.js'
import { Bar, say, useFleet } from './components/parts.jsx'
import { hm } from './components/shared.jsx'

/* ---------- Charging dashboard ---------- */
export default function ChargingDashboard({ readOnly }) {
  const { V, stations } = useFleet(false)
  const toast = useToast()
  const E = V.filter(isEV).sort((a, b) => evLevel(a) - evLevel(b))
  const sites = stations
  return (
    <>
      <PageHead title="EV charging management" sub="Charging points at each station, a charging schedule for EVs and live battery levels." />
      <Kpis items={[{ v: E.length, l: 'EVs' }, { v: E.filter((f) => CHG[f.id]).length, l: 'Charging now' }, { v: E.filter((f) => evLevel(f) < 30).length, l: 'Below 30%', tone: 'r' }, { v: sites.length * 3, l: 'Charge points' }]} />
      <Card title="Charge points">
        <Table cols={['Station', 'Point', 'Type', 'In use by']}>
          {sites.flatMap((k) => chargers(k).map((p) => {
            const u = Object.entries(CHG).find(([, c]) => c.p === p)
            return <tr key={p}><Td>{STATIONS[k].name}</Td><Td className="font-mono">{p}</Td><Td>{p.includes('DC') ? 'DC fast 30 kW' : 'AC 3.3 kW'}</Td><Td>{u ? `${u[0]} · since ${hm(u[1].t)}` : <span className="text-ok">Free</span>}</Td></tr>
          }))}
        </Table>
      </Card>
      <Card title="Battery levels and schedule">
        {E.length ? (
          <Table cols={['Vehicle', 'Battery', 'Range', 'Plan', '']}>
            {E.map((f) => {
              const l = evLevel(f)
              const c = CHG[f.id]
              return (
                <tr key={f.id}>
                  <Td className="font-mono text-[13.5px]">{f.id}<br /><small className="font-sans text-muted">{f.t} · {f.who || 'station pool'}</small></Td>
                  <Td><Bar p={l} warn={l < 30} /></Td><Td>{Math.round(l * (clsOf(f) === '2W' ? 1.1 : 1.4))} km</Td>
                  <Td>{c ? `Charging on ${c.p}` : l < 30 ? <span className="font-semibold text-accent">Charge now</span> : l < 70 ? 'Off-peak 22:00–06:00' : 'No charge needed'}</Td>
                  <Td>{!readOnly && (c ? <Button small onClick={() => evStop(f)}>Stop</Button> : l < 90 && <Button small variant="primary" onClick={() => say(toast, evGo(f))}>Start charging</Button>)}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No electric vehicles in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Fast chargers go to the lowest batteries first. Others charge off-peak at lower tariff.</p>
      </Card>
    </>
  )
}
