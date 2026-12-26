import { USE_API } from '@/config/env.js'
import { LiveHubDiscrepancies } from './components/LiveHub.jsx'
import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { STATIONS } from '@/config/scope.js'
import { DISC, DISC_SEED, fo, hubCity, hubKind } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fT } from '@/utils/format.js'
import { DOUT, HUB_UI } from './services/hubOps.js'
import { HubSelect, Segment, useHub } from './components/parts.jsx'

const TONE = { Missing: 'r', Extra: 'b', Damaged: 'y', Misrouted: 'n' }

export default function HubDiscrepancies(props) {
  return USE_API ? <LiveHubDiscrepancies {...props} /> : <SampleHubDiscrepancies {...props} />
}

function SampleHubDiscrepancies({ readOnly }) {
  const { hub: k, cityOK } = useHub()
  DISC_SEED.on = true
  const { user } = useAuth()
  const toast = useToast()
  const tab = HUB_UI.hdf ?? ''
  const setTab = (v) => { HUB_UI.hdf = v; bump() }
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({ out: DOUT[0], note: '' })
  const mine = DISC.filter((d) => d.hub === k || (hubKind(k) === 'gw' && hubCity(d.hub) === k))
  const open = (ty) => mine.filter((d) => d.ty === ty && d.st === 'Open').length
  const rows = mine.filter((d) => !tab || d.ty === tab).sort((a, b) => (a.st === 'Open' ? 0 : 1) - (b.st === 'Open' ? 0 : 1) || b.t - a.t)

  return (
    <>
      <PageHead title="Hub discrepancies" sub="Missing, extra, damaged and misrouted shipments found at the hub, from scans, unloading and manifest reconciliation." actions={<HubSelect cityOK={cityOK} value={k} />} />
      <Kpis items={[{ v: open('Missing'), l: 'Missing', tone: open('Missing') ? 'r' : '' }, { v: open('Extra'), l: 'Extra' }, { v: open('Damaged'), l: 'Damaged' }, { v: open('Misrouted'), l: 'Misrouted' }, { v: mine.filter((d) => d.st !== 'Open').length, l: 'Resolved' }]} />
      <Segment value={tab} onChange={setTab} items={[['', 'All'], ['Missing', 'Missing'], ['Extra', 'Extra'], ['Damaged', 'Damaged'], ['Misrouted', 'Misrouted']]} />
      <Card title="Discrepancies">
        {rows.length ? (
          <Table cols={['Ref', 'Type', 'Shipment', 'Found by', 'Raised', 'Status', '']}>
            {rows.map((d) => {
              const o = fo(d.o)
              return (
                <tr key={d.id}>
                  <Td className="font-mono">{d.id}</Td>
                  <Td><Badge tone={TONE[d.ty]}>{d.ty}</Badge></Td>
                  <Td>{o ? <ShipLink o={o} /> : d.awb || d.o || '—'}{d.ty === 'Misrouted' && o && <><br /><small className="text-muted">Belongs to {STATIONS[o.stn].name}</small></>}</Td>
                  <Td><small>{d.src}</small></Td>
                  <Td className="whitespace-nowrap">{fT(d.t)}</Td>
                  <Td>{d.st === 'Open' ? <Badge tone="r">Open</Badge> : <Badge tone="g">{d.st}</Badge>}{d.note && <><br /><small className="text-muted">{d.note}</small></>}</Td>
                  <Td>{!readOnly && d.st === 'Open' && <Button small onClick={() => { setF({ out: DOUT[0], note: '' }); setDlg(d) }}>Resolve</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No discrepancies</Empty>}
      </Card>
      {dlg && (
        <Modal title="Resolve discrepancy" onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={() => { Object.assign(dlg, { st: f.out, note: f.note.trim(), rt: Date.now(), by: user?.roleLabel ?? 'Ops user' }); bump(); setDlg(null); toast(`${dlg.id} resolved`) }}>Resolve</Button></>}>
          <Field label="Outcome"><select className={inputCls} value={f.out} onChange={(e) => setF({ ...f, out: e.target.value })}>{DOUT.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Note"><input className={inputCls} placeholder="What was found" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  )
}
