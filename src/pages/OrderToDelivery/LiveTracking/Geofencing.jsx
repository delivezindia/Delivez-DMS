import { STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Card, Empty, Field, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { gfOf, podBreaches, setTol, setZone } from './services/tracking.js'

export default function Geofencing({ readOnly }) {
  const { orders, stations } = useNetwork()
  const toast = useToast()
  const br = podBreaches(orders)
  const deny = () => toast('Not permitted', true)

  return (
    <>
      <PageHead title={`${br.length} ${br.length === 1 ? 'delivery' : 'deliveries'} closed away from the address`} sub="Station delivery zones, and proof-of-delivery GPS checked against the customer address." />
      <Grid>
        <Card title="Delivery zones">
          <Table cols={['Station', 'Zone radius (km)', 'Riders']}>
            {stations.map((k) => (
              <tr key={k}>
                <Td>{STATIONS[k].name}, {STATIONS[k].city}</Td>
                <Td><input type="number" min="1" max="30" className={`${inputCls} w-[90px]`} defaultValue={gfOf(k)} disabled={readOnly} onBlur={(e) => { if (+e.target.value === gfOf(k)) return; setZone(k, e.target.value); toast('Zone saved') }} /></Td>
                <Td>{RIDERS[k].join(', ')}</Td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Zones are drawn on the live map around each station.</p>
        </Card>
        <Card title="POD location check">
          <Field label="Tolerance (km)">
            <input type="number" min="0.1" step="0.1" className={`${inputCls} max-w-[140px]`} defaultValue={RULE.gpsTol} onBlur={(e) => { if (+e.target.value === RULE.gpsTol) return; if (readOnly) return deny(); setTol(e.target.value); toast('Rule saved') }} />
          </Field>
          {br.length ? (
            <Table cols={['Shipment', 'Rider', 'Distance from address#', 'When']}>
              {br.map(({ o, km }) => (
                <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{o.pod.rider || o.rider || 'Counter'}</Td><Td num className="font-semibold text-accent">{km} km</Td><Td className="whitespace-nowrap">{fT(o.pod.t)}</Td></tr>
              ))}
            </Table>
          ) : <Empty>Every delivery was closed within tolerance</Empty>}
          <p className="mt-2 text-[13.5px] text-muted">Deliveries marked more than the tolerance away from the geocoded address.</p>
        </Card>
      </Grid>
    </>
  )
}
