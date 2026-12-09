import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { GOB, go, goVc, goWait } from './services/go.js'
import { useGo } from './components/parts.jsx'
import { say } from './components/shared.jsx'

/* ---------- Waiting-time monitor ---------- */
const hm = (t) => (t ? new Date(t).toTimeString().slice(0, 5) : '—')

export default function WaitingMonitor({ readOnly }) {
  useGo()
  const toast = useToast()
  const L = GOB.filter((b) => b.tm.arr)
  return (
    <>
      <PageHead title="Waiting-time monitor" sub="Driver arrival, loading start and unloading finish, against 30 minutes free loading and 45 minutes free unloading." />
      <Card title="Bookings">
        {L.length ? (
          <Table cols={['Booking', 'Arrived', 'Loading started', 'Loading finished', 'Unloading finished', 'Chargeable wait#', 'Amount#', '']}>
            {L.map((b) => {
              const w = goWait(b)
              const mins = w.lw + w.uw
              return (
                <tr key={b.id}>
                  <Td className="font-mono">{b.id}<br /><small className="font-sans text-muted">{goVc(b.vc)[1]}</small></Td>
                  <Td>{hm(b.tm.arr)}</Td><Td>{hm(b.tm.ls)}</Td><Td>{hm(b.tm.le)}</Td><Td>{hm(b.tm.ue)}</Td>
                  <Td num className={mins > 0 ? 'font-semibold text-accent' : ''}>{mins} min</Td><Td num>{inr(w.amt)}</Td>
                  <Td>{w.amt > 0 && !b.chg.some((c) => c.k === 'Waiting') && !readOnly && <Button small onClick={() => say(toast, go.waitCharge(b))}>Raise charge</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No driver has reached a pickup yet</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Waiting is charged at ₹2 a minute for small vehicles and ₹4 for trucks.</p>
      </Card>
    </>
  )
}
