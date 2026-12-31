import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { Button, Card, Chip, Empty, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, plural } from '@/utils/format.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { rosGap } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { SEASONS, SVC_MIX, capRid, fcCalc, planStaffing } from './services/networkPlan.js'
import { Sub } from '@/pages/OrderToDelivery/Planning/components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveForecast } from './components/LiveNetwork.jsx'

const SUB = 'Next 14 days of delivery volume from 4 weeks of history, weekday pattern, service mix and season.'
const dayLabel = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })

function SampleDemandForecasting({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [f, setF] = useState({ k: stations[0], svc: '', season: 'Normal' })
  const k = stations.includes(f.k) ? f.k : stations[0]
  const head = (actions) => <PageHead title="Demand forecasting" sub={SUB} actions={actions} />
  if (!k)
    return (
      <>
        {head()}
        <Card><Empty>No delivery station in this scope</Empty></Card>
      </>
    )

  const c = fcCalc(k, f.season, f.svc)
  const cap = capRid(k) * RULE.maxDrops

  return (
    <>
      {head(
        <>
          <Button onClick={() => toast('Forecast refreshed with the latest orders')}>Forecast</Button>
          {!readOnly && <Button variant="yellow" onClick={() => { const n = planStaffing(k, f.season, f.svc); toast(n ? `${plural(n, 'reliever shift')} planned` : 'Staffing already covers the forecast') }}>Plan staffing</Button>}
        </>,
      )}
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-3">
        <Field label="Location"><select className={inputCls} value={k} onChange={(e) => setF((q) => ({ ...q, k: e.target.value }))}>{stations.map((x) => <option key={x} value={x}>{STATIONS[x].name}</option>)}</select></Field>
        <Field label="Service"><select className={inputCls} value={f.svc} onChange={(e) => setF((q) => ({ ...q, svc: e.target.value }))}>{Object.keys(SVC_MIX).map((v) => <option key={v} value={v}>{v || 'All services'}</option>)}</select></Field>
        <Field label="Season"><select className={inputCls} value={f.season} onChange={(e) => setF((q) => ({ ...q, season: e.target.value }))}>{Object.keys(SEASONS).map((s) => <option key={s}>{s}</option>)}</select></Field>
      </div>
      <Card title="History and forecast">
        <div className="flex h-40 items-end gap-0.5 border-b border-line" role="img" aria-label={`Daily volume: 28 days of history then a 14-day forecast for ${STATIONS[k].name}`}>
          {c.hist.map(([d, v]) => <i key={d} title={`${fD(d)}: ${v}`} className="min-h-0.5 flex-1 rounded-t-[3px] bg-panel-2" style={{ height: `${(v / c.mx) * 100}%` }} />)}
          <span className="w-0.5 self-stretch bg-ink" />
          {c.fc.map(([d, v, lo, hi]) => <i key={d} title={`${fD(d)}: ${v} (${lo}–${hi})`} className="min-h-0.5 flex-1 rounded-t-[3px] bg-brand" style={{ height: `${(v / c.mx) * 100}%` }} />)}
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Grey: last 28 days. Yellow: forecast. The line marks today.</p>
      </Card>
      <Card title="Next 14 days">
        <Sub>Season factor {c.sf}× · {f.svc || 'all services'}. Plan staffing adds relievers on every short day.</Sub>
        <Table cols={['Date', 'Forecast#', 'Range', 'Rider capacity#', 'Riders needed#', 'Gap']}>
          {c.fc.map(([d, v, lo, hi, hol]) => {
            const need = Math.ceil(v / RULE.maxDrops)
            const have = rosGap(k, d).rid
            return (
              <tr key={d} className={need > have ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td>{dayLabel(d)}{hol && <> <Chip>Holiday</Chip></>}</Td>
                <Td num>{v}</Td>
                <Td>{lo}–{hi}</Td>
                <Td num>{cap}</Td>
                <Td num>{need}</Td>
                <Td>{need > have ? <span className="text-accent">{need - have} short</span> : <span className="text-ok">Covered</span>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}

// API mode: live data from the DMS backend (Network planning service); otherwise the reference sample.
export default function DemandForecasting(props) {
  return USE_API ? <LiveForecast {...props} /> : <SampleDemandForecasting {...props} />
}
