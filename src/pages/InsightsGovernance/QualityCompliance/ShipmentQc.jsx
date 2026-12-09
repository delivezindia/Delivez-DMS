import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { QKEYS, qBad, qShip, qShipSave } from './services/quality.js'
import { CheckModal, Ok, say } from './components/shared.jsx'

/* ---------- Shipment QC ---------- */
export default function ShipmentQc({ readOnly }) {
  const { orders } = useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const [m, setM] = useState(null)
  const R = orders.filter((o) => ['INB', 'DS', 'OFD', 'HOLD', 'DEL'].includes(o.st)).slice(-40).map((o) => [o, qShip(o)]).sort((a, b) => (qBad(b[1]) ? 1 : 0) - (qBad(a[1]) ? 1 : 0))
  const bad = R.filter(([, q]) => qBad(q))
  return (
    <>
      <PageHead title="Shipment QC" sub="Packaging and condition checks at hub inbound: seal, box condition, label and weight against the declared items." />
      <Kpis items={[{ v: R.length, l: 'Checked' }, { v: R.length ? `${Math.round(((R.length - bad.length) / R.length) * 100)}%` : '—', l: 'Passed' }, { v: bad.length, l: 'Failed', tone: 'r' }]} />
      <Card title="Results · failures first">
        <Table cols={['Shipment', 'Seal', 'Box', 'Label', 'Weight ±10%', 'Checked by', '']}>
          {R.map(([o, q]) => <tr key={o.id} className={qBad(q) ? '[&>td]:bg-[#fdeff0]' : ''}><Td><AwbLink o={o} /></Td>{QKEYS.map(([k]) => <Td key={k}><Ok v={q[k]} /></Td>)}<Td className="text-[13px]">{q.by}{q.t ? ` · ${fT(q.t)}` : ''}</Td><Td>{!readOnly && <Button small onClick={() => setM(o)}>Re-check</Button>}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">A failed check raises a nonconformance report (major for seal or box, minor otherwise). Weight is compared with the item master.</p>
      </Card>
      {m && <CheckModal title={`QC · ${m.awb}`} items={QKEYS.map((x) => x[1])} onClose={() => setM(null)} onSave={(ok) => { say(toast, qShipSave(m, Object.fromEntries(QKEYS.map(([k], i) => [k, ok[i]])), user?.name ?? 'QC')); setM(null) }} />}
    </>
  )
}
