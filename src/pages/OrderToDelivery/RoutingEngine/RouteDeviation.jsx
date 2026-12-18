import { bump } from '@/data/store.js'
import { oxy } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { Button, Card, Empty, Grid, Kpis, LinkBtn, PageHead, Table, Td, useToast } from '@/components/ui'
import { RDEV, RDEVR, RE_UI, devOfRun, h01x, rdvAck, rdvW } from './services/routing.js'
import { KV } from '@/pages/OrderToDelivery/TransportManagement/components/parts.jsx'
import { useRE } from './components/parts.jsx'

function DevMap({ x }) {
  const W = 300
  const Hh = 220
  const sc = 14
  const P = (xy) => [W / 2 + xy[0] * sc, Hh / 2 + xy[1] * sc * 0.7]
  const plan = [[0, 0], ...x.p.map(oxy), [0, 0]].map(P)
  const act = plan.map((p, i) => (i === 0 || i === plan.length - 1 ? p : [p[0] + (h01x(x.d.id + i) - 0.5) * x.dv * 90, p[1] + (h01x(x.d.id + i + 'y') - 0.5) * x.dv * 90]))
  return (
    <>
      <svg viewBox={`0 0 ${W} ${Hh}`} className="w-full rounded-lg border border-line bg-panel" role="img" aria-label="Planned and actual path">
        <polyline points={plan.map((p) => p.join(',')).join(' ')} fill="none" stroke="#1f4fd1" strokeWidth="2" strokeDasharray="6 4" />
        <polyline points={act.map((p) => p.join(',')).join(' ')} fill="none" stroke="#d64545" strokeWidth="2.5" />
        {plan.slice(1, -1).map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="5" fill="#1f4fd1" />)}
        <rect x={W / 2 - 8} y={Hh / 2 - 8} width="16" height="16" rx="3" fill="#111" stroke="#FFCC00" strokeWidth="2" />
      </svg>
      <div className="mt-2 flex gap-4 text-[12.5px]"><span><i className="mr-1 inline-block h-0.5 w-5 bg-[#1f4fd1] align-middle" />Planned</span><span><i className="mr-1 inline-block h-0.5 w-5 bg-[#d64545] align-middle" />Actual (GPS)</span></div>
    </>
  )
}

export default function RouteDeviation({ readOnly }) {
  const { drs, user } = useRE()
  const toast = useToast()
  const D = drs.filter((d) => d.st === 'Open' && d.ids.length).map(devOfRun).sort((a, b) => b.dv - a.dv)
  const head = <PageHead title="Route deviation" sub="Planned path against the path the crew actually drove, from GPS. Deviations over 15% need a reason." />
  // The tiles show even with no open runs (all 0), as in the artifact.
  const kpis = (
    <Kpis items={[
      { v: D.filter((r) => r.dv > 0.15).length, l: 'Runs over 15%', tone: D.some((r) => r.dv > 0.15) ? 'y' : undefined },
      { v: D.filter((r) => r.dv > 0.15 && !RDEV[r.d.id]?.w).length, l: 'Without a reason', tone: 'r' },
      { v: D.filter((r) => RDEV[r.d.id]?.ok).length, l: 'Reviewed', tone: 'g' },
    ]} />
  )
  if (!D.length) return <>{head}{kpis}<Empty>No open runs</Empty></>
  const x = D.find((r) => r.d.id === RE_UI.rdv) ?? D.find((r) => r.dv > 0.15) ?? D[0]
  const pc = (v) => `${(v * 100).toFixed(0)}%`

  return (
    <>
      {head}
      {kpis}
      <Grid>
        <Card title={`${x.d.id} · ${x.d.rider}`}>
          <DevMap x={x} />
          <div className="mt-3">
            <KV rows={[['Planned', `${x.pl.toFixed(1)} km`], ['Actual', `${x.ac.toFixed(1)} km`], ['Deviation', <span key="d" className={x.dv > 0.15 ? 'font-semibold text-accent' : ''}>{pc(x.dv)}</span>], ['Reason', RDEV[x.d.id]?.w || 'Not given']]} />
          </div>
        </Card>
        <Card title="Runs">
          <Table cols={['Run', 'Planned#', 'Actual#', 'Deviation#', 'Reason', '']}>
            {D.map((r) => {
              const rv = RDEV[r.d.id] || {}
              const over = r.dv > 0.15
              return (
                <tr key={r.d.id} className={r === x ? '[&>td]:bg-[#fff2bd]' : ''}>
                  <Td><LinkBtn className="font-mono" onClick={() => { RE_UI.rdv = r.d.id; bump() }}>{r.d.id}</LinkBtn><br /><small className="text-muted">{r.d.rider}</small></Td>
                  <Td num>{r.pl.toFixed(1)} km</Td><Td num>{r.ac.toFixed(1)} km</Td>
                  <Td num className={over ? 'font-semibold text-accent' : ''}>{pc(r.dv)}</Td>
                  <Td>{over ? (
                    <select aria-label="Reason" className="min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2 text-[14px]" disabled={readOnly} value={rv.w || ''} onChange={(e) => rdvW(r.d.id, e.target.value)}>
                      <option value="">Select</option>{RDEVR.map((w) => <option key={w}>{w}</option>)}
                    </select>
                  ) : <small className="text-muted">Within tolerance</small>}</Td>
                  <Td>{rv.ok ? <span className="font-semibold text-ok">Reviewed</span> : over && rv.w && !readOnly && <Button small onClick={() => { rdvAck(r.d.id, user.name); toast('Deviation reviewed') }}>Mark reviewed</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      </Grid>
    </>
  )
}
