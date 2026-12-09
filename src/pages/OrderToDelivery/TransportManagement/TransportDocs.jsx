import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { crewId, dest } from '@/data/hub.js'
import { Button, Card, LinkBtn, Modal, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fT, fmtN, inr, plural } from '@/utils/format.js'
import { bagsOf, ewbB, ewbsOf, hubLabel, lrGen, manifestIds, tCost, tripOs, tripWt } from './services/transport.js'
import { KV, TripSheet, useTM } from './components/parts.jsx'

const hovT = (t) => t.hov?.ok || (typeof t.handover === 'number' ? t.handover : 0)

export default function TransportDocs({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const [lr, setLr] = useState(null)
  const [sheet, setSheet] = useState(null)
  const T = trips.slice(-30).reverse()

  return (
    <>
      <PageHead title="Transport documentation" sub="Lorry receipt, manifests, cargo documents and handover records for every trip." />
      <Card title="Trips">
        <Table cols={['Trip', 'LR', 'Manifests', 'Cargo documents', 'Handover records', '']}>
          {T.map((t) => {
            const os = tripOs(t)
            const ew = ewbsOf(t)
            const ho = hovT(t)
            return (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.veh}</small></Td>
                <Td>{t.lr ? <LinkBtn className="font-mono text-[13px]" onClick={() => setLr(t)}>{t.lr}</LinkBtn> : !readOnly && <Button small onClick={() => toast(`${lrGen(t)} generated`)}>Generate LR</Button>}</Td>
                <Td className="font-mono text-[13px]">{manifestIds(t).join(', ') || '—'}</Td>
                <Td className="text-[14px]">
                  {plural(new Set(os.map((o) => o.id)).size, 'invoice')} · {os.length} AWBs<br />
                  {ew.length ? (
                    <>{plural(ew.length, 'e-way bill')} · {t.ewbB ? <span className="font-semibold text-ok">Part-B updated</span> : !readOnly && <LinkBtn onClick={() => { ewbB(t); toast(`Part-B updated with ${t.veh}`) }}>Update Part-B</LinkBtn>}</>
                  ) : <span className="text-muted">E-way bill not needed</span>}
                </Td>
                <Td className="text-[13.5px]">
                  <div>Origin: {ho ? <span className="text-ok">signed {fT(ho)}</span> : t.dep ? `departed ${fT(t.dep)}` : <span className="font-semibold text-[#b06000]">pending</span>}</div>
                  <div>Destination: {t.arr ? `received ${fT(t.arr)} · seal ${t.sealOk === false ? 'exception' : 'intact'}` : '—'}</div>
                  <div>Unloading: {t.cls ? <span className="text-ok">proof filed</span> : t.st === 'Arrived' ? <Link to="/transport-management/trip-closure" className="font-semibold text-info">to close</Link> : '—'}</div>
                </Td>
                <Td><LinkBtn onClick={() => setSheet(t)}>Trip sheet</LinkBtn></Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Part-B of each e-way bill must carry the vehicle number before the truck moves. Handover records come from warehouse handover, arrival scans and trip closure.</p>
      </Card>
      {lr && (
        <Modal title="Lorry receipt" onClose={() => setLr(null)}>
          <p className="mb-3 font-mono text-[14px] text-muted">{lr.lr} · {fD(Date.now())}</p>
          <KV rows={[
            ['Carrier', 'Delivez Logistics'],
            ['Consignor', FCS[lr.fc]?.name ?? hubLabel(lr.from)],
            ['Consignee', (lr.stops || [lr.to]).map(dest).join(', ')],
            ['Vehicle', `${lr.veh} · ${lr.vt}`],
            ['Driver', `${lr.drv} (${crewId(lr)})`],
            ['Packages', `${plural(bagsOf(lr).length || lr.bags || 0, 'bag')} · ${tripOs(lr).reduce((a, o) => a + o.pcs, 0)} pieces · ${fmtN(tripWt(lr) || lr.wt)} kg`],
            ['Declared value', inr(tripOs(lr).reduce((a, o) => a + o.val, 0))],
            ['Seal', lr.seal],
            ['E-way bills', ewbsOf(lr).map((o) => o.ewb).join(', ') || 'Not needed'],
            ['Freight', `${inr(tCost(lr))} · to be billed`],
          ]} />
          <p className="mt-3 text-[13px] text-muted">Goods carried at owner&apos;s risk unless insured. Subject to Bengaluru jurisdiction.</p>
        </Modal>
      )}
      {sheet && <TripSheet t={sheet} onClose={() => setSheet(null)} />}
    </>
  )
}
