import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Empty, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { ridersOn } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { MAX_DROPS, SEASONS, activeVehicles, fD, fcCalc, planStaffing, planVehicles, vresOf } from './services/networkPlan.js'

export default function DemandForecasting({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [f, setF] = useState({ k: stations[0], svc: '', season: 'Normal' })
  const k = stations.includes(f.k) ? f.k : stations[0]
  const head = (actions) => <PageHead title="Demand forecasting" sub="Next 14 days of delivery volume from 4 weeks of history, weekday pattern, service mix and season. Staffing and vehicles are sized on the total for all services." actions={actions} />
  if (!k)
    return (
      <>
        {head()}
        <Card><Empty>No delivery station in this scope. Pick a city or a delivery station in the header.</Empty></Card>
      </>
    )

  const c = fcCalc(k, f.season, f.svc)
  const tot = f.svc ? fcCalc(k, f.season, '') : c
  const all = [...c.hist.map((x) => [...x, 0, 0, '', 'h']), ...c.fc.map((x) => [...x, 'f'])]
  const veh = activeVehicles(k).length
  const rows = c.fc.map(([d, v, lo, hi, hol], i) => {
    const total = tot.fc[i][1]
    const need = Math.ceil(total / MAX_DROPS)
    const have = ridersOn(k, d)
    const vNeed = need
    const vHave = veh + vresOf(k, d)
    return { d, v, lo, hi, hol, total, need, have, vNeed, vHave }
  })

  return (
    <>
      {head(
        !readOnly && (
          <>
            <Button onClick={() => { const n = planVehicles([k], f.season); toast(n ? `${plural(n, 'vehicle')} reserved for short days` : 'Vehicles already cover the forecast') }}>Reserve vehicles</Button>
            <Button variant="yellow" onClick={() => { const n = planStaffing([k], f.season); toast(n ? `${plural(n, 'reliever shift')} planned` : 'Staffing already covers the forecast') }}>Plan staffing</Button>
          </>
        ),
      )}
      <Card>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-3">
          <Field label="Location"><select className={inputCls} value={k} onChange={(e) => setF({ ...f, k: e.target.value })}>{stations.map((x) => <option key={x} value={x}>{STATIONS[x].name}</option>)}</select></Field>
          <Field label="Service"><select className={inputCls} value={f.svc} onChange={(e) => setF({ ...f, svc: e.target.value })}>{[['', 'All services'], ['Same day', 'Same day'], ['Express', 'Express'], ['Standard', 'Standard'], ['B2B', 'B2B']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Season"><select className={inputCls} value={f.season} onChange={(e) => setF({ ...f, season: e.target.value })}>{Object.keys(SEASONS).map((s) => <option key={s}>{s}</option>)}</select></Field>
        </div>
      </Card>
      <Card title="History and forecast">
        <div className="flex h-40 items-end gap-0.5 border-b border-line" role="img" aria-label={`Daily volume: 28 days of history then a 14-day forecast for ${STATIONS[k].name}`}>
          {all.map(([d, v, lo, hi, hol, kind], i) => (
            <div key={d} className="contents">
              {i === c.hist.length && <span className="w-0.5 self-stretch bg-ink" />}
              <i title={`${fD(d)}: ${hol ? `holiday (${hol})` : v}${kind === 'f' && !hol ? ` (${lo}–${hi})` : ''}`} className={`min-h-0.5 flex-1 rounded-t-[3px] ${kind === 'f' ? 'bg-brand' : 'bg-panel-2'}`} style={{ height: `${(v / c.mx) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-muted"><span>{fD(c.hist[0][0])}</span><span>Today</span><span>{fD(c.fc[c.fc.length - 1][0])}</span></div>
        <p className="mt-2 text-[13.5px] text-muted">Grey: last 28 days. Yellow: forecast ({f.svc || 'all services'}). The line marks today. Holidays have no deliveries.</p>
      </Card>
      <Card title="Next 14 days">
        <Table cols={['Date', `Forecast${f.svc ? ` · ${f.svc}` : ''}#`, 'Range', ...(f.svc ? ['All services#'] : []), 'Riders needed#', 'Riders available#', 'Vehicles#', 'Gap']}>
          {rows.map((x) => {
            const short = x.need - x.have
            const vShort = x.vNeed - x.vHave
            return (
              <tr key={x.d} className={short > 0 || vShort > 0 ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td>{fD(x.d)} {x.hol && <Badge tone="y">{x.hol}</Badge>}</Td>
                <Td num>{x.v}</Td>
                <Td>{x.hol ? '—' : `${x.lo}–${x.hi}`}</Td>
                {f.svc && <Td num>{x.total}</Td>}
                <Td num>{x.need}</Td>
                <Td num>{x.have} <small className="text-muted">({x.have * MAX_DROPS} drops)</small></Td>
                <Td num>{x.vHave} / {x.vNeed}</Td>
                <Td>
                  {short > 0 && <Badge tone="r">{plural(short, 'rider')} short</Badge>} {vShort > 0 && <Badge tone="r">{plural(vShort, 'vehicle')} short</Badge>}
                  {short <= 0 && vShort <= 0 && <Badge tone="g">Covered</Badge>}
                </Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Season factor {c.sf}×. Riders and vehicles needed = total forecast ÷ {MAX_DROPS} drops a run. Plan staffing adds relievers and Reserve vehicles books vehicles on every short day.</p>
      </Card>
    </>
  )
}
