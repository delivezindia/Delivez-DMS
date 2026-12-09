import { useNetwork } from '@/hooks/useNetwork.js'
import { CRIT } from '@/data/security.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Grid, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { OFFLINE, OFFQ, OFF_UI, WIPE_H, goOffline, goOnline, phoneSync, phones, stName } from './services/offline.js'
import { OP, say, useBy } from './components/shared.jsx'

const ago = (t) => {
  const m = Math.max(0, Math.round((Date.now() - t) / 6e4))
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
}

/* ---------- Offline operations ---------- */
const WORKS = [
  ['Shipment and bag scanning', 'Works · stored on the device, replayed in order'],
  ['Proof of delivery (OTP, photo, signature)', 'Works · OTP checked against the code cached at dispatch'],
  ['GPS tracking', 'Buffered every 30 s · uploaded on reconnect'],
  ['Duplicate scan prevention', 'Works · checked on the device'],
  ['Emergency manual manifest', 'Works · printed from the last synced run sheets'],
  ['Cash and COD hand-in', 'Collected offline · hand-in needs the connection'],
]

export default function OfflineOperations({ readOnly }) {
  const { stations } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const k = OFF_UI.k && stations.includes(OFF_UI.k) ? OFF_UI.k : stations[0] ?? ''
  const P = phones(stations)
  const on = !!OFFLINE.on
  const hrs = on ? (Date.now() - OFFLINE.on) / 36e5 : 0
  return (
    <>
      <PageHead
        title="Offline operations"
        sub="The crew app and hub scanners keep working without internet. Everything is stored encrypted on the device and synced in order when the connection returns."
        actions={!readOnly && (on ? (
          <Button variant="yellow" onClick={() => say(toast, goOnline(by))}>Reconnect and sync {OFFQ.length}</Button>
        ) : (
          <div className="flex gap-2">
            <select className={inputCls} value={k} onChange={(e) => { OFF_UI.k = e.target.value; bump() }}>{stations.map((s) => <option key={s} value={s}>{stName(s)}</option>)}</select>
            <Button variant="red" onClick={() => say(toast, goOffline(k, by))}>Simulate losing internet</Button>
          </div>
        ))}
      />
      <Kpis items={[{ v: on ? 'Offline' : 'Online', l: on ? `Connection · ${stName(OFFLINE.k)}` : 'Connection', tone: on ? 'r' : 'g' }, { v: OFFQ.length, l: 'Scans waiting', to: `${OP}offline-scanning` }, { v: P.reduce((a, p) => a + p.q, 0), l: 'Events on crew phones' }, { v: CRIT.length, l: 'Critical actions locked when offline' }]} />
      {on && hrs > WIPE_H - 12 && <Card><p className="font-semibold text-accent">Offline for {Math.floor(hrs)} h. Device stores are wiped after {WIPE_H} h; reconnect before then.</p></Card>}
      <Grid cols="g2">
        <Card title="What works offline">
          <Table cols={['Function', 'Offline']}>
            {WORKS.map(([a, b]) => <tr key={a}><Td>{a}</Td><Td>{b}</Td></tr>)}
            {CRIT.map(([a, m]) => <tr key={a}><Td>{a} <small className="text-muted">· {m}</small></Td><Td className="font-semibold text-accent">Locked until connectivity is restored</Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">AES-256 on the device, wiped after sync and after {WIPE_H} hours offline. Locked attempts are recorded in Security › Audit trail.</p>
        </Card>
        <Card title="Crew phones">
          <Table cols={['Rider', 'Station', 'Events waiting#', 'Last sync', '']}>
            {P.filter((p) => p.q || p.down).map((p) => <tr key={p.r}><Td>{p.r}</Td><Td>{stName(p.k)}</Td><Td num>{p.q}</Td><Td>{p.down ? <Badge tone="r">Offline since {fT(p.last)}</Badge> : ago(p.last)}</Td><Td>{!readOnly && <Button small disabled={p.down} onClick={() => say(toast, phoneSync(p, by))}>Sync now</Button>}</Td></tr>)}
          </Table>
          {!P.some((p) => p.q || p.down) && <Empty>Every crew phone is synced</Empty>}
        </Card>
      </Grid>
    </>
  )
}
