import { STATIONS } from '@/config/scope.js'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { CHG, chargers, clsOf, evGo, evLevel, evStop, fInfo, isEV } from './services/fleet.js'
import { Bar, say, useFleet } from './components/parts.jsx'
import { hm } from './components/shared.jsx'

/* ---------- Charging dashboard (artifact fl-ev) ---------- */
export default function ChargingDashboard({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const E = V.filter(isEV)
  const sites = [...new Set(E.map((f) => f.base))].filter((k) => STATIONS[k])
  const R = E.map((f) => { const lv = evLevel(f); return { f, lv, rng: Math.round(lv * (clsOf(f) === '2W' ? 1.1 : 1.4)), c: CHG[f.id] } }).sort((a, b) => a.lv - b.lv)
  return (
    <>
      <PageHead title="EV charging management" sub="Charging points at each station, a charging schedule for EVs and live battery levels." />
      <Kpis items={[{ v: E.length, l: 'EVs' }, { v: E.filter((f) => CHG[f.id]).length, l: 'Charging now' }, { v: E.filter((f) => fInfo(f).lvl < 30 && !CHG[f.id]).length, l: 'Below 30%', tone: 'r' }, { v: sites.length * 3, l: 'Charge points' }]} />
      <Card title="Charge points">
        <Table empty cols={['Station', 'Point', 'Type', 'In use by']}>
          {sites.flatMap((k) => chargers(k).map((p) => {
            const u = Object.entries(CHG).find(([, c]) => c.p === p)
            return <tr key={p}><Td>{STATIONS[k].name}</Td><Td className="font-mono">{p}</Td><Td>{p.includes('DC') ? 'DC fast 30 kW' : 'AC 3.3 kW'}</Td><Td>{u ? <><span className="font-mono">{u[0]}</span> · since {hm(u[1].t)}</> : <span className="text-ok">Free</span>}</Td></tr>
          }))}
        </Table>
      </Card>
      <Card title="Battery levels and schedule">
        <Table empty cols={['Vehicle', 'Battery', 'Range', 'Plan', '']}>
          {R.map(({ f, lv, rng, c }) => (
            <tr key={f.id} className={lv < 30 && !c ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td className="font-mono text-[13.5px]">{f.id}<br /><small className="font-sans text-muted">{f.t} · {STATIONS[f.base]?.name ?? f.base}</small></Td>
              <Td><Bar p={lv} /></Td><Td>{rng} km</Td>
              <Td><small>{c ? `Charging on ${c.p}` : lv < 30 ? 'Charge now' : lv < 60 ? 'Off-peak 22:00–06:00' : 'No charge needed'}</small></Td>
              <Td>{!readOnly && (c ? <Button small onClick={() => evStop(f)}>Stop</Button> : lv < 90 && <Button small variant="primary" onClick={() => say(toast, evGo(f))}>Start charging</Button>)}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Fast chargers go to the lowest batteries first. Others charge off-peak at lower tariff.</p>
      </Card>
    </>
  )
}
