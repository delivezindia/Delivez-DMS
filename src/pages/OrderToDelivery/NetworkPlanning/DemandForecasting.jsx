import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { MAX_DROPS, SEASONS, capRid, fD, fcCalc, isHol, planStaffing, repsOf } from './services/networkPlan.js'

export default function DemandForecasting({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [f, setF] = useState({ k: stations[0], svc: '', season: 'Normal' })
  const k = stations.includes(f.k) ? f.k : stations[0]
  const c = fcCalc(k, f.season, f.svc)
  const all = [...c.hist.map((x) => [...x, 'h']), ...c.fc.map((x) => [...x, 'f'])]

  return (
    <>
      <PageHead
        title="Demand forecasting"
        sub="Next 14 days of delivery volume from 4 weeks of history, weekday pattern, service mix and season."
        actions={
          <>
            <Button onClick={() => toast('Forecast refreshed with the latest orders')}>Forecast</Button>
            {!readOnly && <Button variant="yellow" onClick={() => { const n = planStaffing([k], f.season, f.svc); toast(n ? `${plural(n, 'reliever shift')} planned` : 'Staffing already covers the forecast') }}>Plan staffing</Button>}
          </>
        }
      />
      <Card>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-3">
          <Field label="Location"><select className={inputCls} value={k} onChange={(e) => setF({ ...f, k: e.target.value })}>{stations.map((x) => <option key={x} value={x}>{STATIONS[x].name}</option>)}</select></Field>
          <Field label="Service"><select className={inputCls} value={f.svc} onChange={(e) => setF({ ...f, svc: e.target.value })}>{[['', 'All services'], ['Same day', 'Same day'], ['Express', 'Express'], ['Standard', 'Standard'], ['B2B', 'B2B']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Season"><select className={inputCls} value={f.season} onChange={(e) => setF({ ...f, season: e.target.value })}>{Object.keys(SEASONS).map((s) => <option key={s}>{s}</option>)}</select></Field>
        </div>
      </Card>
      <Card title="History and forecast">
        <div className="flex h-40 items-end gap-0.5 border-b border-line">
          {all.map(([d, v, lo, hi, kind], i) => (
            <div key={d} className="contents">
              {i === c.hist.length && <span className="w-0.5 self-stretch bg-ink" />}
              <i title={`${fD(d)}: ${v}${kind === 'f' ? ` (${lo}–${hi})` : ''}`} className={`min-h-0.5 flex-1 rounded-t-[3px] ${kind === 'f' ? 'bg-brand' : 'bg-panel-2'}`} style={{ height: `${(v / c.mx) * 100}%` }} />
            </div>
          ))}
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Grey: last 28 days. Yellow: forecast. The line marks today.</p>
      </Card>
      <Card title="Next 14 days">
        <Table cols={['Date', 'Forecast#', 'Range', 'Rider capacity#', 'Riders needed#', 'Gap']}>
          {c.fc.map(([d, v, lo, hi]) => {
            const need = Math.ceil(v / MAX_DROPS)
            const have = capRid(k) + repsOf(k, d).length
            const short = need - have
            return (
              <tr key={d} className={short > 0 ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td>{fD(d)} {isHol(d) && <Badge tone="y">Holiday</Badge>}</Td>
                <Td num>{v}</Td>
                <Td>{lo}–{hi}</Td>
                <Td num>{have * MAX_DROPS}</Td>
                <Td num>{need}</Td>
                <Td>{short > 0 ? <Badge tone="r">{short} short</Badge> : <Badge tone="g">Covered</Badge>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Season factor {c.sf}× · {f.svc || 'all services'}. Plan staffing adds relievers on every short day.</p>
      </Card>
    </>
  )
}
