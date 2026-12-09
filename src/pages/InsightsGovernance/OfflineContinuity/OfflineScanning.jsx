import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { OFFLINE, OFFLOG, OFFQ, inboundDue, offScan, stLabel, stName } from './services/offline.js'
import { OP, say, useBy } from './components/shared.jsx'

/* ---------- Offline scanning ---------- */
export default function OfflineScanning({ readOnly }) {
  useNetwork()
  const by = useBy()
  const toast = useToast()
  const [v, setV] = useState('')
  const on = !!OFFLINE.on
  const due = on ? inboundDue(OFFLINE.k).filter((o) => !OFFQ.some((x) => x.o === o.id)).slice(0, 3) : []
  const scan = (code) => { say(toast, offScan(code, by)); bump() }
  return (
    <>
      <PageHead title="Offline scanning" sub="Hub scanner in offline mode: scans are stored, duplicates refused, and everything replays in order on reconnect." />
      {!on && <Card><p className="text-[14.5px]">The station is online. <Link className="font-semibold underline" to={`${OP}offline-operations`}>Go offline from Offline operations</Link> to try the offline scanner.</p></Card>}
      {on && (
        <Card title={`Scan queue · ${stName(OFFLINE.k)} · ${OFFQ.length}`}>
          {!readOnly && (
            <>
              <Field label="Scan, then Enter"><input className={inputCls} autoFocus value={v} placeholder="AWB" onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { scan(v); setV('') } }} /></Field>
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[13.5px] text-muted">Try: {due.length ? due.map((o) => <Button key={o.id} small onClick={() => scan(o.awb)}>{o.awb}</Button>) : 'no inbound due here'}</p>
            </>
          )}
          {OFFQ.length ? (
            <Table cols={['#', 'Shipment', 'Scanned', 'Status then', 'By']}>
              {OFFQ.map((x, i) => <tr key={x.code}><Td num>{i + 1}</Td><Td className="font-mono text-[13px]">{x.code}</Td><Td>{fT(x.t)}</Td><Td>{x.st0 ? stLabel(x.st0) : <Badge tone="y">Unknown · for review</Badge>}</Td><Td>{x.by}</Td></tr>)}
            </Table>
          ) : <Empty>No scans stored yet</Empty>}
        </Card>
      )}
      <Card title="Sync results">
        {OFFLOG.length ? (
          <Table cols={['When', 'Shipment', 'Outcome']}>
            {OFFLOG.slice(-20).reverse().map((x, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td className="font-mono text-[13px]">{x.code}</Td><Td><Badge tone={x.ok ? 'g' : 'y'}>{x.ok ? 'Applied' : 'Not applied'}</Badge> {x.r}</Td></tr>)}
          </Table>
        ) : <Empty>Nothing synced yet</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Conflict rules: cancellations and returns on the server win; scans keep their original time; duplicate scans are dropped on the device.</p>
      </Card>
    </>
  )
}
