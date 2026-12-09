import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import { BCP, bcpDrill, bcpOf, bcpSet, health } from './services/security.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Business continuity ---------- */
export default function BusinessContinuity({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const HEALTH = health()
  const deg = HEALTH.filter((h) => h[1] !== 'Operational').length
  const on = BCP.filter((b) => bcpOf(b[0]).on).length
  return (
    <>
      <PageHead title="Business continuity" sub="What to do when a system, a site or a region goes down, with recovery targets and drill history." />
      <Kpis items={[{ v: deg, l: 'Services degraded now', tone: deg ? 'r' : 'g' }, { v: on, l: 'Plans active', tone: on ? 'r' : undefined }, { v: BCP.length, l: 'Plans' }, { v: BCP.filter((b) => Date.now() - bcpOf(b[0]).drill > 90 * 864e5).length, l: 'Drill older than 90 days', tone: 'y' }]} />
      <Card title="Live service status">
        <Table cols={['Service', 'Status', 'Response#']}>
          {HEALTH.map((h) => <tr key={h[0]}><Td>{h[0]}</Td><Td><Badge tone={h[1] === 'Operational' ? 'g' : h[1] === 'Down' ? 'r' : 'y'}>{h[1]}</Badge></Td><Td num>{h[2].toLocaleString('en-IN')} ms</Td></tr>)}
        </Table>
      </Card>
      <div className="grid gap-3 lg:grid-cols-2">
        {BCP.map(([n, imp, steps, rto, rpo]) => {
          const b = bcpOf(n)
          return (
            <Card key={n} title={<>{n} {b.on ? <Badge tone="r">Active</Badge> : null}</>}>
              <p className="text-[14px]"><b>Impact:</b> {imp}</p>
              <ol className="my-2 list-decimal pl-5 text-[14px]">{steps.split('; ').map((s) => <li key={s}>{s}</li>)}</ol>
              <small className="text-muted">Recovery time target {rto} · data loss target {rpo} · last drill {fD(b.drill)}</small>
              {!readOnly && (
                <div className="mt-2 flex gap-1.5">
                  {b.on ? <Button small variant="primary" onClick={() => say(toast, bcpSet(n, false, by))}>Mark recovered</Button> : <Button small variant="red" onClick={() => say(toast, bcpSet(n, true, by))}>Activate plan</Button>}
                  <Button small onClick={() => say(toast, bcpDrill(n, by))}>Record drill</Button>
                </div>
              )}
              {b.log.length > 0 && <p className="mt-2 text-[13px] text-muted">{b.log.map((l) => `${fT(l[0])} ${l[1]}`).join(' · ')}</p>}
            </Card>
          )
        })}
      </div>
    </>
  )
}
