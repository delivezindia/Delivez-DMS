import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Empty, Grid, Kpis, PageHead, Table, Td } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { cargoCounts, cargoViol } from './services/security.js'

/* ---------- Sensitive cargo ---------- */
export default function SensitiveCargo() {
  const { orders, stations } = useNetwork()
  const V = cargoViol(orders)
  return (
    <>
      <PageHead title="Sensitive cargo controls" sub="Who may handle which cargo. Shipments with a restricted category can only go to crew with the matching certification or skill." />
      <Kpis items={[{ v: V.length, l: 'Violations on live runs', tone: V.length ? 'r' : 'g' }, { v: new Set(V.map((x) => x.o.rider)).size, l: 'Riders involved' }]} />
      <Grid cols="g2">
        <Card title="Handling permissions">
          <Table cols={['Cargo category', 'Required', 'Certified#']}>
            {cargoCounts(stations).map(([l, req, n, of]) => <tr key={l}><Td>{l}</Td><Td>{req}</Td><Td num>{n} / {of}</Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Skills come from Crew › Training and dispatch skill records; counts are for this scope.</p>
        </Card>
        <Card title={`Violations · ${V.length}`}>
          {V.length ? (
            <Table cols={['Shipment', 'Category', 'Assigned to', 'Missing', '']}>
              {V.map(({ o, c }) => <tr key={o.id + c[2]} className="bg-accent/5"><Td><AwbLink o={o} /></Td><Td>{c[0]}</Td><Td>{o.rider}</Td><Td>{c[3]}</Td><Td><Link className="font-semibold underline" to="/lastmile-dispatch/reassignment">Reassign</Link></Td></tr>)}
            </Table>
          ) : <Empty>No violations on runs that are out now</Empty>}
          <p className="mt-2 text-[13.5px] text-muted">Dispatch blocks missing open-box, QC and B2B skills. High-value certificates are checked here, so violations come from that, manual assignments or certificates that lapsed.</p>
        </Card>
      </Grid>
    </>
  )
}
