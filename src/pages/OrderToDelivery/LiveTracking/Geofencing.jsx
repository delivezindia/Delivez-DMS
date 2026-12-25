import { STATIONS } from '@/config/scope.js'
import { USE_API } from '@/config/env.js'
import { saveOpsRule } from '@/pages/System/Administration/services/opsRules.js'
import { RIDERS } from '@/data/network.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Card, Field, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { gfOf, podBreaches, setTol, setZone } from './services/tracking.js'

export default function Geofencing({ readOnly }) {
  const { orders, stations } = useNetwork()
  const toast = useToast()
  const br = podBreaches(orders)
  // api mode: the tolerance is the server's (shared with Administration › Rules); a refused value goes back
  const saveTol = async (el) => {
    if (+el.value === RULE.gpsTol) return
    if (!USE_API) {
      setTol(el.value)
      return toast('Rule saved')
    }
    const r = await saveOpsRule('gpsTol', el.value)
    if (r.err) el.value = RULE.gpsTol
    toast(r.err || r.msg, !!r.err)
  }

  return (
    <>
      <PageHead title={`${br.length} deliveries closed away from the address`} sub="Station delivery zones, and proof-of-delivery GPS checked against the customer address." />
      <Grid>
        <Card title="Delivery zones">
          <p className="mb-2 text-[13.5px] text-muted">Riders outside the zone during a run trigger an alert.</p>
          <Table cols={['Station', 'Zone radius (km)', 'Riders']}>
            {stations.map((k) => (
              <tr key={k}>
                <Td>{STATIONS[k].name}, {STATIONS[k].cn}</Td>
                <Td><input type="number" min="1" max="30" aria-label={`${STATIONS[k].name} radius`} className={`${inputCls} w-[90px]`} defaultValue={gfOf(k)} disabled={readOnly} onBlur={(e) => { if (+e.target.value === gfOf(k)) return; setZone(k, e.target.value); toast('Zone saved') }} /></Td>
                <Td>{RIDERS[k].join(', ')}</Td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="POD location check">
          <p className="mb-2 text-[13.5px] text-muted">Deliveries marked more than the tolerance away from the geocoded address.</p>
          <Field label="Tolerance (km)">
            <input type="number" min="0.1" step="0.1" className={`${inputCls} max-w-[140px]`} key={RULE.gpsTol} defaultValue={RULE.gpsTol} disabled={readOnly} onBlur={(e) => saveTol(e.target)} />
          </Field>
            <Table empty cols={['Shipment', 'Rider', 'Distance from address#', 'When']}>
              {br.map(({ o, km }) => (
                <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{o.pod.rider || 'Counter'}</Td><Td num className="font-semibold text-accent">{km} km</Td><Td className="whitespace-nowrap">{fT(o.pod.t)}</Td></tr>
              ))}
            </Table>
        </Card>
      </Grid>
    </>
  )
}
