import { Card, Empty, Grid, PageHead, Table, Td } from '@/components/ui'
import { dkm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { NOWM, NOWO, mPos, nowDue, nowRdy } from './services/now.js'
import { hm, useNow } from './components/shared.jsx'

/* ---------- Live delivery ---------- */
export default function LiveDelivery() {
  useNow()
  const L = NOWO.filter((o) => o.st === 'Picked')
  const W = 320
  const H = 220
  const P = (xy, s) => [W / 2 + xy[0] * s, H / 2 + xy[1] * s]
  const prog = (o) => Math.min(1, (Date.now() - nowRdy(o)) / (nowDue(o) - nowRdy(o)))
  return (
    <>
      <PageHead title="Live delivery" sub="ETA, customer location and progress for orders on the way." />
      <Grid>
        <Card title="Map">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg border border-line bg-panel" role="img" aria-label="Live deliveries">
            {NOWM.map((m, i) => { const [x, y] = P([Math.cos(i) * 1.5, Math.sin(i) * 1.5], 18); return <rect key={i} x={x - 5} y={y - 5} width="10" height="10" rx="2" fill="#111" stroke="#FFCC00" strokeWidth="2"><title>{m[0]}</title></rect> })}
            {L.map((o) => {
              const a = P(mPos(o), 18)
              const b = P(o.loc, 18)
              const p = prog(o)
              return (
                <g key={o.id}>
                  <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#1f4fd1" strokeDasharray="4 4" />
                  <circle cx={b[0]} cy={b[1]} r="5" fill="#0b7a4b"><title>{o.cust}</title></circle>
                  <circle cx={a[0] + (b[0] - a[0]) * p} cy={a[1] + (b[1] - a[1]) * p} r="7" fill="#1f4fd1"><title>{o.rider}</title></circle>
                </g>
              )
            })}
          </svg>
        </Card>
        <Card title="On the way">
          {L.length ? (
            <Table cols={['Order', 'Rider', 'Customer', 'ETA', 'Progress']}>
              {L.map((o) => {
                const p = Math.max(5, Math.min(95, Math.round(prog(o) * 100)))
                return (
                  <tr key={o.id}>
                    <Td className="font-mono">{o.id}</Td><Td>{o.rider}</Td><Td>{o.cust}<br /><small className="text-muted">{dkm([0, 0], o.loc).toFixed(1)} km from merchant</small></Td>
                    <Td>{hm(nowDue(o))}</Td>
                    <Td><div className="grid grid-cols-[1fr_40px] items-center gap-1.5"><div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full bg-brand" style={{ width: `${p}%` }} /></div><b className="text-[13px]">{p}%</b></div></Td>
                  </tr>
                )
              })}
            </Table>
          ) : <Empty>No orders on the way</Empty>}
        </Card>
      </Grid>
    </>
  )
}
