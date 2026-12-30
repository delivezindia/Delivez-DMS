import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { CFG } from '@/data/admin.js'
import { tripCost } from '@/data/network.js'
import { crewId, dest, tripOrders, tripWt } from '@/data/hub.js'
import { Button, Card, LinkBtn, Modal, PageHead, Td, useToast } from '@/components/ui'
import { fD, fT, inr, plural } from '@/utils/format.js'
import { ewbB, lrGen } from './services/transport.js'
import { DocLink, HT, KV, Sub, lk, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveTransportDocs } from './components/LiveTransport.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function TransportDocs(props) {
  return USE_API ? <LiveTransportDocs {...props} /> : <SampleTransportDocs {...props} />
}

// Origin handover time: the warehouse handover sign-off.
const hovT = (t) => t.hov?.ok || (typeof t.handover === 'number' ? t.handover : 0)

function SampleTransportDocs({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const [lr, setLr] = useState(null)
  const T = trips.slice(-30).reverse()

  return (
    <>
      <PageHead title="Transport documentation" sub="Lorry receipt, manifests, cargo documents and handover records for every trip." />
      <Card title="Trips">
        <Sub>Part-B of each e-way bill must carry the vehicle number before the truck moves. Handover records come from warehouse handover, arrival scans and trip closure.</Sub>
        <HT cols={['Trip', 'LR', 'Manifests', 'Cargo documents', 'Handover records', '']}>
          {T.map((t) => {
            const os = tripOrders(t)
            const ew = os.filter((o) => o.ewb)
            const inv = os.filter((o) => o.inv).length
            const ho = hovT(t)
            return (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.veh}</small></Td>
                <Td>{t.lr ? <LinkBtn className="font-mono" onClick={() => setLr(t)}>{t.lr}</LinkBtn> : !readOnly && <Button small onClick={() => toast(`${lrGen(t)} generated`)}>Generate LR</Button>}</Td>
                <Td><small className="flex flex-wrap gap-x-1.5">{(t.mfs || []).map((i) => <DocLink key={i} t="mf" id={i}>{i}</DocLink>)}</small></Td>
                <Td>
                  <small>
                    {plural(inv, 'invoice')} · {os.length} AWBs<br />
                    {ew.length ? (
                      <>{plural(ew.length, 'e-way bill')} · {t.ewbB ? <span className="text-ok">Part-B updated</span> : !readOnly && <Button small onClick={() => { ewbB(t); toast(`Part-B updated with ${t.veh}`) }}>Update Part-B</Button>}</>
                    ) : 'E-way bill not needed'}
                  </small>
                </Td>
                <Td>
                  <small>
                    Origin: {ho ? <span className="text-ok">signed {fT(ho)}</span> : t.dep ? `departed ${fT(t.dep)}` : <span className="font-semibold text-[#b06000]">pending</span>}<br />
                    Destination: {t.arr ? <>received {fT(t.arr)} · seal <span className={t.sealOk === false ? 'text-accent' : 'text-ok'}>{t.sealOk === false ? 'exception' : 'intact'}</span></> : '—'}<br />
                    Unloading: {t.cls ? <span className="text-ok">proof filed</span> : t.arr ? <Link to="/transport-management/trip-closure" className={lk}>to close</Link> : '—'}
                  </small>
                </Td>
                <Td><DocLink t="trip" id={t.id}>Trip sheet</DocLink></Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      {lr && (
        <Modal side title="Lorry receipt" onClose={() => setLr(null)}>
          <small className="mb-3 block font-mono text-muted">{lr.lr} · {fD(lr.etd)}</small>
          <KV rows={[
            ['Carrier', CFG.company],
            ['Consignor', FCS[lr.fc]?.name ?? lr.from],
            ['Consignee', dest(lr.to)],
            ['Vehicle', `${lr.veh} · ${lr.vt}`],
            ['Driver', `${lr.drv} · ${crewId(lr)}`],
            ['Packages', `${plural((lr.mfs || []).length, 'bag')} · ${tripOrders(lr).reduce((a, o) => a + o.pcs, 0)} pieces · ${tripWt(lr)} kg`],
            ['Declared value', inr(tripOrders(lr).reduce((a, o) => a + o.val, 0))],
            ['Seal', <span key="s" className="font-mono">{lr.seal}</span>],
            ['E-way bills', <span key="e" className="font-mono">{tripOrders(lr).filter((o) => o.ewb).map((o) => o.ewb).join(', ') || 'Not required'}</span>],
            ['Freight', `${inr(tripCost(lr))} · to be billed`],
          ]} />
          <p className="mt-2 text-[13.5px] text-muted">Goods carried at owner&apos;s risk unless insured. Subject to Bengaluru jurisdiction.</p>
        </Modal>
      )}
    </>
  )
}
