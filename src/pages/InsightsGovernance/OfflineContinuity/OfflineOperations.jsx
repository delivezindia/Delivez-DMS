import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { CRIT } from '@/data/security.js'
import { bump } from '@/data/store.js'
import { Button, Card, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { OFFLINE, OFFQ, OFF_UI, goOffline, goOnline, phones, stName } from './services/offline.js'
import { say } from './components/shared.jsx'

/* ---------- Offline operations ---------- */
const WORKS = [
  ['Shipment and bag scanning', 'Works · stored on device'],
  ['Proof of delivery (OTP, photo, signature)', 'Works · OTP checked against an encrypted copy sent at dispatch'],
  ['GPS tracking', 'Buffered every 30 s, uploaded on reconnect'],
  ['Duplicate scan prevention', 'Works on device'],
  ['Emergency manual manifest', 'Print from this screen or the app'],
  ['Cash and COD collection', 'Recorded; hand-in needs connection'],
]

export default function OfflineOperations({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const k = stations.includes(OFF_UI.k) ? OFF_UI.k : stations[0] ?? ''
  const on = !!OFFLINE.on
  return (
    <>
      <PageHead
        title="Offline operations"
        sub="The crew app and hub scanners keep working without internet. Everything is stored encrypted on the device and synced in order when the connection returns."
        actions={!readOnly && (on ? (
          <Button variant="yellow" onClick={() => say(toast, goOnline())}>Reconnect and sync {OFFQ.length}</Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <select className={`${inputCls} w-auto`} value={k} onChange={(e) => { OFF_UI.k = e.target.value; bump() }}>{stations.map((s) => <option key={s} value={s}>{stName(s)}</option>)}</select>
            <Button variant="red" onClick={() => say(toast, goOffline(k))}>Simulate losing internet</Button>
          </div>
        ))}
      />
      <Kpis items={[{ v: on ? 'Offline' : 'Online', l: 'Connection', tone: on ? 'r' : 'g' }, { v: OFFQ.length, l: 'Scans waiting' }, { v: phones(stations).reduce((a, p) => a + p.q, 0), l: 'Events on crew phones' }, { v: CRIT.length, l: 'Critical actions locked when offline' }]} />
      <Card title="What works offline">
        <Table cols={['Function', 'Offline']}>
          {[
            ...WORKS.map(([a, b]) => <tr key={a}><Td>{a}</Td><Td>{b}</Td></tr>),
            ...CRIT.map(([a]) => <tr key={a}><Td>{a}</Td><Td className="font-semibold text-accent">Locked until connectivity is restored</Td></tr>),
          ]}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Local data uses AES-256 encryption tied to the device key; it is wiped after sync and after 72 hours offline. Crew phone queues and GPS buffers: <Link className="font-semibold underline" to="/integrations/offline-sync">Integrations › Offline sync</Link>.</p>
      </Card>
    </>
  )
}
