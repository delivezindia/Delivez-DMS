import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, PageHead, StatusBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT, inr } from '@/utils/format.js'
import { mName } from '@/pages/InsightsGovernance/SecurityRisk/services/security.js'
import { OFF_UI, backfill, manNo, manRows, stName } from './services/offline.js'
import { OP, say, useBy } from './components/shared.jsx'

/* ---------- Emergency manifest ---------- */
export default function EmergencyManifest({ readOnly }) {
  const { stations } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const [sig, setSig] = useState({}) // orderId → payment mode ('' = signed, prepaid)
  const k = OFF_UI.manK && stations.includes(OFF_UI.manK) ? OFF_UI.manK : stations[0] ?? ''
  const L = k ? manRows(k) : []
  const ticked = L.filter((o) => o.id in sig)
  return (
    <>
      <PageHead title="Emergency manual manifest" sub="A printable manifest when systems are down: shipments, pieces, COD and signature columns. Back-fill the signed lines when the system returns." actions={<Button onClick={() => window.print()}>Print</Button>} />
      <Card>
        <Field label="Station"><select className={inputCls} value={k} onChange={(e) => { OFF_UI.manK = e.target.value; setSig({}); bump() }}>{stations.map((s) => <option key={s} value={s}>{stName(s)}</option>)}</select></Field>
      </Card>
      {k && (
        <Card title={`${manNo(k)} · ${stName(k)} · ${fT(Date.now())}`}>
          {L.length ? (
            <Table cols={['#', 'AWB', 'Status', 'Consignee', 'PIN', 'Pieces#', 'COD#', 'Rider', 'Signed']}>
              {L.map((o, i) => (
                <tr key={o.id}>
                  <Td num>{i + 1}</Td>
                  <Td><AwbLink o={o} /></Td>
                  <Td><StatusBadge st={o.st} /></Td>
                  <Td>{mName(o.cust)}</Td>
                  <Td>{o.pin}</Td>
                  <Td num>{o.pcs}</Td>
                  <Td num>{o.cod ? inr(o.cod) : '—'}</Td>
                  <Td>{o.rider || '________'}</Td>
                  <Td>{o.st === 'OFD' && !readOnly ? (
                    <div className="flex items-center gap-1.5">
                      <input type="checkbox" checked={o.id in sig} onChange={(e) => setSig((s) => { const n = { ...s }; if (e.target.checked) n[o.id] = o.pay === 'COD' ? 'Cash' : ''; else delete n[o.id]; return n })} />
                      {o.pay === 'COD' && o.id in sig && <select className={inputCls} value={sig[o.id]} onChange={(e) => setSig((s) => ({ ...s, [o.id]: e.target.value }))}><option>Cash</option><option>UPI</option></select>}
                    </div>
                  ) : '____________'}</Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>No shipments at this station</Empty>}
          {!readOnly && L.length > 0 && (
            <div className="mt-3 flex items-center gap-2">
              <Button variant="primary" disabled={!ticked.length} onClick={() => { const r = backfill(ticked.map((o) => ({ o, pm: sig[o.id] })), by); say(toast, r); if (!r.err) setSig({}) }}>Back-fill {ticked.length || ''} signed line{ticked.length === 1 ? '' : 's'}</Button>
              <small className="text-muted">Only out-for-delivery lines can be signed. Inbound scans are back-filled from <Link className="underline" to={`${OP}offline-scanning`}>Offline scanning</Link>.</small>
            </div>
          )}
        </Card>
      )}
    </>
  )
}
