import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Button, Card, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT, inr } from '@/utils/format.js'
import { mName, privOf, revealed } from '@/pages/InsightsGovernance/SecurityRisk/services/security.js'
import { OFF_UI, stName, ymd } from './services/offline.js'
import { OP } from './components/shared.jsx'

/* ---------- Emergency manifest ---------- */
export default function EmergencyManifest({ readOnly }) {
  const { stations, orders } = useNetwork()
  const { user } = useAuth() ?? {}
  const by = user?.name ?? 'Unknown'
  const pv = privOf(user?.role ?? '')
  const toast = useToast()
  const nav = useNavigate()
  const k = stations.includes(OFF_UI.manK) ? OFF_UI.manK : stations[0] ?? ''
  const L = orders.filter((o) => o.stn === k && ['DS', 'INB', 'OFD'].includes(o.st))
  return (
    <>
      <PageHead title="Emergency manual manifest" sub="A printable manifest when systems are down: shipments, pieces, COD and signature columns. Back-fill the scans when the system returns." />
      <div className="mb-3 max-w-[320px]">
        <Field label="Station"><select className={inputCls} value={k} onChange={(e) => { OFF_UI.manK = e.target.value; bump() }}>{stations.map((s) => <option key={s} value={s}>{stName(s)}</option>)}</select></Field>
      </div>
      <Card title={`Manual manifest · ${stName(k)} · ${fT(Date.now())}`}>
        <p className="mb-2 font-mono text-[13px]">EMERGENCY-{k}-{ymd(Date.now()).replace(/-/g, '')}</p>
        <Table empty cols={['#', 'AWB', 'Consignee', 'PIN', 'Pieces#', 'COD#', 'Rider', 'Delivered (sign)']}>
          {L.map((o, i) => (
            <tr key={o.id}>
              <Td>{i + 1}</Td>
              <Td><AwbLink o={o} /></Td>
              <Td>{pv.n || revealed(o, by) ? o.cust : mName(o.cust)}</Td>
              <Td>{o.pin}</Td>
              <Td num>{o.pcs}</Td>
              <Td num>{o.cod ? inr(o.cod) : '—'}</Td>
              <Td>{o.rider || '________'}</Td>
              <Td>____________</Td>
            </tr>
          ))}
        </Table>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => window.print()}>Print</Button>
          {!readOnly && <Button variant="primary" onClick={() => { toast('Back-fill opened: scan each signed line to apply it'); nav(`${OP}offline-scanning`) }}>Back-fill scans now</Button>}
        </div>
      </Card>
    </>
  )
}
