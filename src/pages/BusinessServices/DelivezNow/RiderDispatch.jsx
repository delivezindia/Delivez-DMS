import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { NOWO, NOW_UI, nowDue, nowM, nowRdy, nw, riderCands } from './services/now.js'
import { St, hm, say, useNow } from './components/shared.jsx'

/* ---------- Rider dispatch ---------- */
export default function RiderDispatch({ readOnly }) {
  useNow()
  const toast = useToast()
  const L = NOWO.filter((o) => ['Ready', 'Preparing', 'Accepted'].includes(o.st) && !o.rider)
  if (!L.length) return <><PageHead title="Rider dispatch" sub="Nearest eligible rider and their current workload." /><Empty>Every order has a rider</Empty></>
  const o = L.find((x) => x.id === NOW_UI.o) ?? L[0]
  const R = riderCands(o)
  return (
    <>
      <PageHead
        title="Rider dispatch"
        sub="Nearest eligible rider and their current workload for each ready order."
        actions={<label className="flex flex-col gap-1 text-[13.5px] text-muted">Order
          <select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={o.id} onChange={(e) => { NOW_UI.o = e.target.value; bump() }}>{L.map((x) => <option key={x.id} value={x.id}>{x.id} · {nowM(x)[0]}</option>)}</select>
        </label>}
      />
      <p className="mb-3 text-[14.5px]"><b className="font-mono">{o.id}</b> · {nowM(o)[0]}, {nowM(o)[1]} · ready {hm(nowRdy(o))} · deliver by {hm(nowDue(o))} · <St o={o} /></p>
      <Card title="Riders">
        <Table cols={['Rider', 'Distance to merchant#', 'Current workload#', 'Eligibility', '']}>
          {R.map((x) => (
            <tr key={x.r + x.k}>
              <Td><b>{x.r}</b><br /><small className="text-muted">{STATIONS[x.k].name}</small></Td>
              <Td num>{x.km.toFixed(1)} km</Td><Td num>{x.load}</Td>
              <Td>{x.ok ? <span className="font-semibold text-ok">Eligible</span> : <span className="font-semibold text-accent">{x.off ? 'Off duty' : 'At workload limit'}</span>}</Td>
              <Td>{x.ok && !readOnly && <Button small variant="primary" onClick={() => say(toast, nw.assign(o, x.r))}>Assign</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
