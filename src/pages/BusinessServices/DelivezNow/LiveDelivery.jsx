import { Card, Empty, Grid, PageHead, Table, Td } from '@/components/ui'
import { NOWM, NOWO, mPos, nowDue, nowRdy } from './services/now.js'
import { hm, useNow } from './components/shared.jsx'

/* ---------- Live delivery ---------- */
export default function LiveDelivery() {
  useNow()
  const L = NOWO.filter((o) => o.st === 'Picked')
  const W = 320
  const H = 220
  const P = (xy, s) => [W / 2 + xy[0] * s, H / 2 + xy[1] * s]
  const prog = (o) => Math.max(0, Math.min(1, (Date.now() - nowRdy(o)) / Math.max(1, nowDue(o) - nowRdy(o))))
  return (
    <>
      <PageHead title="Live delivery" sub="ETA, customer location and progress for orders on the way." />
      <Grid>
        <Card title="Map">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg border border-line bg-panel" role="img" aria-label="Orders on the way">
            {NOWM.map((_, i) => { const [x, y] = P([Math.cos(i) * 1.5, Math.sin(i) * 1.5], 18); return <rect key={i} x={x - 5} y={y - 5} width="10" height="10" fill="#111" stroke="#FFCC00" strokeWidth="2" /> })}
            {L.map((o) => {
              const a = P(mPos(o), 18)
              const b = P(o.loc, 18)
              const p = prog(o)
              return (
                <g key={o.id}>
                  <title>{`${o.id} · ${o.rider} · ${Math.round(p * 100)}%`}</title>
                  <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#1f4fd1" strokeDasharray="4 4" />
                  <circle cx={b[0]} cy={b[1]} r="5" fill="#0b7a4b" />
                  <circle cx={a[0] + (b[0] - a[0]) * p} cy={a[1] + (b[1] - a[1]) * p} r="7" fill="#1f4fd1" stroke="#fff" strokeWidth="2" />
                </g>
              )
            })}
          </svg>
          <div className="mt-2 flex flex-wrap gap-3 text-[12.5px]">
            <span><i className="mr-1 inline-block size-3 bg-ink" />Merchant</span><span><i className="mr-1 inline-block size-3 rounded-full bg-[#1f4fd1]" />Rider</span><span><i className="mr-1 inline-block size-3 rounded-full bg-ok" />Customer</span>
          </div>
        </Card>
        <Card title="On the way">
          {L.length ? (
            <Table cols={['Order', 'Rider', 'Customer', 'ETA', 'Progress']}>
              {L.map((o) => {
                const p = Math.max(5, Math.min(95, Math.round(prog(o) * 100)))
                return (
                  <tr key={o.id}>
                    <Td className="font-mono">{o.id}</Td><Td>{o.rider}</Td><Td>{o.cust}<br /><small className="text-muted">{Math.hypot(o.loc[0] - mPos(o)[0], o.loc[1] - mPos(o)[1]).toFixed(1)} km from merchant</small></Td>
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
