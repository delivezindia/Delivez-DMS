import { Button, Card, Kpis, Table, Td, useToast } from '@/components/ui'
import { GOB, GOST, TYPES, go, stops } from './services/go.js'
import { GoHead, GoSum, useGo } from './components/parts.jsx'
import { say } from './components/shared.jsx'

/* ---------- Trip management ---------- */
const NEXT = { Allocated: 'Driver arrived at pickup', 'At pickup': 'Loading started', Loading: 'Loading finished, depart', 'In transit': 'Arrived at drop', 'At drop': 'Unloading finished' }

export default function TripManagement({ readOnly }) {
  const { b } = useGo()
  const toast = useToast()
  const S = stops(b)
  const status = (i) => {
    if (i === 0) return b.tm.le ? 'Loaded' : b.tm.arr ? 'Arrived' : '—'
    if (b.ty === 'Round trip' && i === S.length - 1) return b.st === 'Delivered' || b.st === 'Closed' ? 'Done' : '—'
    return b.tm.ue ? 'Done' : b.tm.da && i === 1 ? 'Arrived' : '—'
  }
  return (
    <>
      <GoHead title="Trip management" sub="Single-stop, multi-stop and round trips, with each stop in order." b={b} />
      <GoSum b={b} />
      <Kpis items={TYPES.map((t) => ({ v: GOB.filter((x) => x.ty === t).length, l: t }))} />
      <Card title="Stops">
        <Table cols={['#', 'Stop', 'Type', 'Status']}>
          {S.map((s, i) => <tr key={i}><Td>{i + 1}</Td><Td>{s}</Td><Td>{i === 0 ? 'Pickup' : b.ty === 'Round trip' && i === S.length - 1 ? 'Return to pickup' : 'Drop'}</Td><Td>{status(i)}</Td></tr>)}
        </Table>
        {NEXT[b.st] && !readOnly && <Button variant="primary" className="mt-3" onClick={() => say(toast, go.next(b))}>{NEXT[b.st]}</Button>}
        {b.st !== 'Requested' && (
          <ol className="mt-4 flex flex-wrap gap-1.5">
            {GOST.map((s, i) => <li key={s} className={`rounded-lg border px-2 py-1 text-[12.5px] font-semibold ${i < GOST.indexOf(b.st) ? 'border-ok text-ok' : s === b.st ? 'border-ink bg-brand' : 'border-line text-muted'}`}>{s}</li>)}
          </ol>
        )}
      </Card>
    </>
  )
}
