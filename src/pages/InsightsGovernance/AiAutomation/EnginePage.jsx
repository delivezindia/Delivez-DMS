import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Kpis, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { day0, hubLoad } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { DAYS } from '@/data/pickups.js'
import { AIE, AILOG, AIQ, MODES, aiApply, aiAsk, aiAuto, aiNo, etaOf, fcActual, forecast, modeOf, recs, ridCap, setMode } from './services/ai.js'
import { Meter, P, say, useRn } from './components/shared.jsx'

const hm = (t) => new Date(t).toTimeString().slice(0, 5)

const sel = 'min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2 text-[14px] text-ink'

const RiskB = ({ r }) => <Badge tone={r === 'High' ? 'r' : r === 'Medium' ? 'y' : 'g'}>{r} risk</Badge>

/* ---------- engine pages ---------- */
function EtaCard({ x }) {
  const L = x.orders.filter((o) => ['OFD', 'LH'].includes(o.st)).slice(0, 25).map((o) => [o, etaOf(o)]).filter(([, e]) => e)
  return (
    <Card title="Predictions">
      <Table empty cols={['Shipment', 'Status', 'Promised', 'Predicted window', 'Reasons']}>{L.map(([o, e]) => <tr key={o.id} className={e.p > o.sla ? '[&>td]:bg-[#fde8ea]' : ''}><Td><AwbLink o={o} /></Td><Td><StatusBadge st={o.st} /></Td><Td className="whitespace-nowrap">{fT(o.sla)}</Td><Td className="whitespace-nowrap">{fT(e.lo)} – {hm(e.hi)}</Td><Td className="text-[13px]">{e.why.join(' · ')}</Td></tr>)}</Table>
    </Card>
  )
}

function DemandCard({ x }) {
  const days = forecast(x.stations[0] ?? Object.keys(STATIONS)[0]).map((d) => d.d)
  return (
    <Card title="Next 7 days">
      <Table cols={['Station', ...days.map((d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit' }))]}>
        {x.stations.map((k) => <tr key={k}><Td><b>{STATIONS[k].name}</b></Td>{forecast(k).map((d) => <Td key={d.d}><Meter v={Math.round((d.f / ridCap(k)) * 100)} /><small className="text-muted">{d.f} ({d.lo}–{d.hi})</small></Td>)}</tr>)}
      </Table>
      <p className="mt-2 text-[13.5px] text-muted">Bars show forecast against current rider capacity.</p>
    </Card>
  )
}

function HubCard({ x }) {
  return (
    <Card title="Next 12 hours">
      <Table cols={['Station', 'On floor#', 'Arriving#', 'Capacity#', 'Load']}>{x.stations.map((k) => { const h = hubLoad(k); return <tr key={k}><Td>{STATIONS[k].name}</Td><Td num>{h.floor}</Td><Td num>{h.inc}</Td><Td num>{h.cap}</Td><Td><Meter v={h.u} /></Td></tr> })}</Table>
    </Card>
  )
}

// Artifact: placed straight after the page head, before the tiles.
function FcActCard({ x }) {
  const ds = Array.from({ length: 7 }, (_, i) => DAYS[(new Date(day0() - (7 - i) * 864e5).getDay() + 6) % 7])
  return (
    <Card title="Forecast against actual (last 7 days)">
      <Table empty cols={['Hub', ...ds]}>{x.stations.map((k) => <tr key={k}><Td>{STATIONS[k].name}</Td>{fcActual(k).map((c) => <Td key={c.d} num><small className="text-muted">{c.fc} / </small><b>{c.act}</b></Td>)}</tr>)}</Table>
      <p className="mt-2 text-[13.5px] text-muted">Each cell is forecast / actual shipments. Confidence range for the coming week is in the chart above.</p>
    </Card>
  )
}

const EXTRA = { eta: EtaCard, demand: DemandCard, hub: HubCard }

export default function EnginePage({ k, readOnly }) {
  const x = useNetwork()
  const rn = useRn()
  const toast = useToast()
  const [, n, d, m] = AIE.find((e) => e[0] === k)
  const L = recs(k, x)
  const mode = modeOf(k)
  const lows = L.filter((r) => r.risk === 'Low').length
  const by = `Approved by ${rn}`
  const Extra = EXTRA[k]
  return (
    <>
      <PageHead title={n} sub={`${d}. ${m}.`} actions={<>
        <select className={sel} disabled={readOnly} value={mode} onChange={(e) => setMode(k, e.target.value)} aria-label="Engine mode">{MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        {mode === 'auto' && lows > 0 && !readOnly && <Button small variant="yellow" onClick={() => toast(aiAuto(k, x))}>Apply {lows} low-risk now</Button>}
      </>} />
      {k === 'demand' && <FcActCard x={x} />}
      <Kpis items={[{ v: L.length, l: 'Open recommendations' }, { v: L.filter((r) => r.risk === 'High').length, l: 'Need approval', tone: 'r' }, { v: AILOG.filter((l) => l.eng === k).length, l: 'Applied' }, { v: AIQ.filter((q) => q.eng === k && q.st === 'Pending').length, l: 'Waiting in approval queue', to: `${P}approval-queue` }]} />
      {Extra && <Extra x={x} />}
      <Card title="Recommendations">
        {L.length ? (
          <Table cols={['Recommendation', 'Why', 'Confidence', 'Risk', '']}>
            {L.slice(0, 40).map((r) => (
              <tr key={r.id}>
                <Td><b>{r.title}</b></Td><Td className="text-[13px]">{r.why.map((w, i) => <div key={i}>{w}</div>)}</Td><Td><Meter v={Math.round(r.conf * 100)} /></Td><Td><RiskB r={r.risk} /></Td>
                <Td className="whitespace-nowrap">{!readOnly && <>{r.risk === 'High' ? <Button small variant="yellow" onClick={() => say(toast, aiAsk(k, r))}>Send for approval</Button> : <Button small variant="primary" onClick={() => say(toast, aiApply(k, r, by))}>{r.lab ?? 'Apply'}</Button>} <button className="text-sm font-semibold text-muted hover:text-ink" onClick={() => aiNo(r.id)}>Dismiss</button></>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No recommendations right now</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Recommendations follow operating limits: drop and COD caps, skills, licences, slots and vehicle capacity. High-risk actions go to the approval queue.</p>
      </Card>
    </>
  )
}
