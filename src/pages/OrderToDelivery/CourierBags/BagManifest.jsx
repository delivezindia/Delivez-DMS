import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { bagOf, dest, fo, gt } from '@/data/hub.js'
import { Button, Card, Empty, Grid, PageHead, Table, Td } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fT } from '@/utils/format.js'
import { assetOf } from './services/bags.js'
import { useBags } from './components/parts.jsx'

export default function BagManifest() {
  const { bags } = useBags()
  const [sel, setSel] = useState('')
  const L = bags.filter((m) => m.seal).slice(-30).reverse()
  const m = L.find((x) => x.id === sel) ?? L[0]
  return (
    <>
      <PageHead title="Bag manifest" sub="Each sealed bag with its contained shipments and the trip that carries it." />
      {m ? (
        <Grid>
          <Card title="Sealed bags">
            <Table cols={['Bag ID', 'Seal', 'Shipments#', 'Trip', '']}>
              {L.map((x) => <tr key={x.id} className={x.id === m.id ? '[&>td]:bg-brand-soft' : ''}><Td className="font-mono">{bagOf(x)}</Td><Td className="font-mono">{x.seal}</Td><Td num>{x.ids.length}</Td><Td className="font-mono">{x.trip || 'Not loaded'}</Td><Td><Button small onClick={() => setSel(x.id)}>Open</Button></Td></tr>)}
            </Table>
          </Card>
          <Card title={`${bagOf(m)} manifest`}>
            <dl className="mb-3 grid grid-cols-[110px_1fr] gap-y-1 text-sm">
              {[['Bag ID', `${bagOf(m)} · ${assetOf(m)}`], ['Route', `${m.fc} → ${dest(m.to)}`], ['Seal', m.seal], ['Trip ID', m.trip ? `${m.trip} · ${gt(m.trip)?.st}` : 'Not yet loaded'], ['Sealed', fT(m.t)], ...(m.reo ? [['Reopened', m.reo.map((r) => `${fT(r.t)} · ${r.why}`).join('; ')]] : [])].map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}
            </dl>
            <Table cols={['Shipment', 'Consignee', 'Destination', 'Pieces#', 'Weight#']}>
              {m.ids.map(fo).filter(Boolean).map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{o.cust}</Td><Td>{STATIONS[o.stn].name} {o.pin}</Td><Td num>{o.pcs}</Td><Td num>{o.wt} kg</Td></tr>)}
            </Table>
            <Link to="/hub-operations/manifest-management" className="mt-2 inline-block font-semibold text-info">Print manifest</Link>
          </Card>
        </Grid>
      ) : <Empty>No sealed bags</Empty>}
    </>
  )
}
