import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { fo } from '@/data/hub.js'
import { Button, Card, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { OFFLINE, OFFLOG, OFFQ, offScan, stLabel } from './services/offline.js'
import { OP, say } from './components/shared.jsx'

/* ---------- Offline scanning ---------- */
export default function OfflineScanning({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [v, setV] = useState('')
  const on = !!OFFLINE.on
  const due = orders.filter((o) => o.st === 'INB' && o.stn === OFFLINE.k).slice(0, 3)
  const L = OFFLOG.slice(-15).reverse()
  return (
    <>
      <PageHead title="Offline scanning" sub="Hub scanner in offline mode: scans are stored, duplicates refused, and everything replays in order on reconnect." />
      {!on && <p className="mb-3 text-[13.5px] text-muted">Go offline from <Link className="font-semibold underline" to={`${OP}offline-operations`}>Offline operations</Link> to try it.</p>}
      <Card title={`Scan queue · ${OFFQ.length}`}>
        {on && !readOnly && (
          <div className="mb-3">
            <Field label="Scan AWB"><input className={inputCls} autoFocus autoComplete="off" value={v} placeholder="Scan, then Enter" onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { say(toast, offScan(v)); setV('') } }} /></Field>
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[13.5px] text-muted">Try: {due.length ? due.map((o) => <Button key={o.id} small onClick={() => say(toast, offScan(o.awb))}>{o.awb}</Button>) : 'no inbound due here'}</p>
          </div>
        )}
        <Table empty cols={['Shipment', 'Scanned', 'Status then']}>
          {OFFQ.map((x, i) => <tr key={i}><Td className="font-mono text-[13px]">{fo(x.o).awb}</Td><Td>{fT(x.t)}</Td><Td>{stLabel(x.st0)}</Td></tr>)}
        </Table>
      </Card>
      <Card title="Sync results">
        <Table empty cols={['When', 'Shipment', 'Outcome']}>
          {L.map((x, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td className="font-mono text-[13px]">{fo(x.o)?.awb || x.o}</Td><Td><small>{x.r}</small></Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Conflict rules: cancellations and returns on the server win; scans keep their original time; duplicate scans are dropped.</p>
      </Card>
    </>
  )
}
