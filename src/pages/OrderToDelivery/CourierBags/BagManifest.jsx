import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { MFS, bagOf, fo, gt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Grid, PageHead, Td } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { HT, KV } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { fT } from '@/utils/format.js'
import { BAG_UI, assetOf, bdest } from './services/bags.js'
import { DocLink, useBags, useName } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBagManifest } from './components/LiveBags.jsx'

function SampleBagManifest() {
  const { cityOK, scopeStns } = useBags()
  const name = useName()
  const M = MFS.filter((m) => m.seal && m.ids.length && (cityOK(FCS[m.fc].city) || scopeStns.includes(m.to))).slice(-30).reverse()
  const m = M.find((x) => x.id === BAG_UI.mf) ?? M[0]
  return (
    <>
      <PageHead title="Bag manifest" sub="Each sealed bag with its contained shipments and the trip that carries it." />
      {m ? (
        <Grid>
          <Card title="Sealed bags">
            <HT cols={['Bag ID', 'Seal', 'Shipments#', 'Trip', '']}>
              {M.map((x) => (
                <tr key={x.id} className={x === m ? '[&>td]:bg-brand-soft' : ''}>
                  <Td className="font-mono">{bagOf(x)}</Td><Td className="font-mono"><small>{x.seal}</small></Td><Td num>{x.ids.length}</Td>
                  <Td className="font-mono">{x.trip || <small className="font-sans">Not loaded</small>}</Td>
                  <Td><Button small onClick={() => { BAG_UI.mf = x.id; bump() }}>Open</Button></Td>
                </tr>
              ))}
            </HT>
          </Card>
          <Card title={`${bagOf(m)} manifest`}>
            <div className="mb-3">
              <KV rows={[
                ['Bag ID', <><span className="font-mono">{bagOf(m)}</span> · asset {assetOf(m)}</>],
                ['Route', `${FCS[m.fc].name} → ${bdest(m.to)}`],
                ['Seal', m.seal],
                ['Trip ID', m.trip ? <><span className="font-mono">{m.trip}</span> · {gt(m.trip)?.st || ''}</> : 'Not yet loaded'],
                ['Sealed', fT(m.t)],
                m.reo && ['Reopened', m.reo.map((r, i) => <div key={i}>{fT(r.t)} by {r.by}: {r.why}</div>)],
              ]} />
            </div>
            <HT cols={['Shipment', 'Consignee', 'Destination', 'Pieces#', 'Weight#']}>
              {m.ids.map(fo).filter(Boolean).map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{name(o)}</Td><Td>{STATIONS[o.stn].name} {o.pin}</Td><Td num>{o.pcs}</Td><Td num>{o.wt} kg</Td></tr>)}
            </HT>
            <p className="mt-3"><DocLink t="mf" id={m.id}>Print manifest</DocLink></p>
          </Card>
        </Grid>
      ) : <Empty>No sealed bags</Empty>}
    </>
  )
}

// api mode: the same screen on the WMS bags (through the DMS server)
export default function BagManifest(props) {
  return USE_API ? <LiveBagManifest {...props} /> : <SampleBagManifest {...props} />
}
