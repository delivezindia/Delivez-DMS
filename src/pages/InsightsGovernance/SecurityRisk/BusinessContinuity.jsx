import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import { BCP, HEALTH, bcpDrill, bcpDrillAt, bcpOf, bcpSet } from './services/security.js'
import { say, useBy } from './components/shared.jsx'

/* ---------- Business continuity ---------- */
export default function BusinessContinuity({ readOnly }) {
  useNetwork()
  const by = useBy()
  const toast = useToast()
  const deg = HEALTH.filter((h) => h[1] !== 'Operational').length
  return (
    <>
      <PageHead title="Business continuity" sub="What to do when a system, a site or a region goes down, with recovery targets and drill history." />
      <Kpis items={[{ v: deg, l: 'Services degraded now', tone: deg ? 'r' : undefined }, { v: BCP.filter((b) => bcpOf(b[0]).on).length, l: 'Plans active', tone: 'r' }, { v: BCP.length, l: 'Plans' }]} />
      <Card title="Live service status">
        <Table cols={['Service', 'Status', 'Response']}>
          {HEALTH.map((h) => <tr key={h[0]}><Td>{h[0]}</Td><Td><Badge tone={h[1] === 'Operational' ? 'g' : 'y'}>{h[1]}</Badge></Td><Td>{h[2]} ms</Td></tr>)}
        </Table>
      </Card>
      <div className="grid gap-x-4 lg:grid-cols-2">
        {BCP.map(([n, imp, steps, rto, rpo], i) => {
          const b = bcpOf(n)
          return (
            <Card key={n} title={b.on ? <>{n} · <Badge tone="r">Active</Badge></> : n}>
              <p className="mb-1.5 text-[14px]"><b>Impact:</b> {imp}</p>
              <ol className="mb-2 list-decimal pl-5 text-[14px]">{steps.split('; ').map((s) => <li key={s}>{s}</li>)}</ol>
              <p className="text-[13px] text-muted">Recovery time target {rto} · data loss target {rpo} · last drill {fD(bcpDrillAt(i))}</p>
              {!readOnly && (
                <div className="mt-2 flex flex-wrap gap-1.5">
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
