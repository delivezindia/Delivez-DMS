import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { STATIONS } from '@/config/scope.js'
import { DISC, fo, hubCity, hubKind } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fT } from '@/utils/format.js'
import { DOUT } from './services/hubOps.js'
import { HubSelect, Segment, useHub } from './components/parts.jsx'

const TYPES = ['Missing', 'Extra', 'Damaged', 'Misrouted', 'Seal mismatch']
const TONE = { Missing: 'r', Extra: 'b', Damaged: 'y', Misrouted: 'n', 'Seal mismatch': 'r' }
const APPROVAL = 'Written off with approval'

export default function HubDiscrepancies({ readOnly }) {
  const { hub: k, cityOK } = useHub()
  const { user } = useAuth()
  const toast = useToast()
  const [tab, setTab] = useState('')
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({ out: DOUT[0], note: '' })
  const mine = DISC.filter((d) => d.hub === k || (hubKind(k) === 'gw' && hubCity(d.hub) === k))
  const open = (ty) => mine.filter((d) => d.ty === ty && d.st === 'Open').length
  const rows = mine.filter((d) => !tab || d.ty === tab).sort((a, b) => (a.st === 'Open' ? 0 : 1) - (b.st === 'Open' ? 0 : 1) || b.t - a.t)
  const who = user?.roleLabel ?? 'Ops user'

  const resolve = () => {
    if (!f.note.trim()) return toast('Record what was found', true)
    if (f.out === APPROVAL) {
      dlg.pend = { by: who, uid: user?.id ?? '', note: f.note.trim(), t: Date.now() }
      toast(`${dlg.id}: write-off sent for approval`)
    } else {
      Object.assign(dlg, { st: f.out, note: f.note.trim(), rt: Date.now(), by: who })
      toast(`${dlg.id} resolved`)
    }
    bump()
    setDlg(null)
  }
  const approve = (d) => {
    if (d.pend.uid && d.pend.uid === user?.id) return toast('A second person must approve a write-off', true)
    Object.assign(d, { st: APPROVAL, note: `${d.pend.note} · approved by ${who}`, rt: Date.now(), by: d.pend.by, pend: null })
    bump()
    toast(`${d.id} written off`)
  }

  return (
    <>
      <PageHead title="Hub discrepancies" sub="Missing, extra, damaged, misrouted and seal-mismatch findings at the hub, from scans, unloading, the warehouse handover and manifest reconciliation." actions={<HubSelect cityOK={cityOK} value={k} />} />
      <Kpis items={[...TYPES.map((ty) => ({ v: open(ty), l: ty, tone: open(ty) && (ty === 'Missing' || ty === 'Seal mismatch') ? 'r' : '' })), { v: mine.filter((d) => d.st !== 'Open').length, l: 'Resolved' }]} />
      <Segment value={tab} onChange={setTab} items={[['', 'All'], ...TYPES.map((t) => [t, t])]} />
      <Card title="Discrepancies" scroll>
        {rows.length ? (
          <Table cols={['Ref', 'Type', 'Shipment or item', 'Found by', 'Raised', 'Status', '']}>
            {rows.map((d) => {
              const o = fo(d.o)
              return (
                <tr key={d.id}>
                  <Td className="font-mono">{d.id}</Td>
                  <Td><Badge tone={TONE[d.ty]}>{d.ty}</Badge></Td>
                  <Td>{o ? <ShipLink o={o} /> : <span className="font-mono">{d.code || d.awb || d.trip || '—'}</span>}{d.code && o && d.code !== o.awb && <><br /><small className="font-mono text-muted">{d.code}</small></>}{d.ty === 'Misrouted' && o && <><br /><small className="text-muted">Belongs to {STATIONS[o.stn].name}</small></>}</Td>
                  <Td><small>{d.src}</small></Td>
                  <Td className="whitespace-nowrap">{fT(d.t)}</Td>
                  <Td>{d.st === 'Open' ? (d.pend ? <><Badge tone="y">Write-off pending</Badge><br /><small className="text-muted">{d.pend.by}: {d.pend.note}</small></> : <Badge tone="r">Open</Badge>) : <><Badge tone="g">{d.st}</Badge>{d.note && <><br /><small className="text-muted">{d.note}</small></>}</>}</Td>
                  <Td>
                    {!readOnly && d.st === 'Open' && (d.pend
                      ? <div className="flex gap-1.5"><Button small variant="primary" disabled={!!d.pend.uid && d.pend.uid === user?.id} title={d.pend.uid === user?.id ? 'Another user must approve' : ''} onClick={() => approve(d)}>Approve</Button><Button small onClick={() => { d.pend = null; bump() }}>Reject</Button></div>
                      : <Button small onClick={() => { setF({ out: DOUT[0], note: '' }); setDlg(d) }}>Resolve</Button>)}
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No discrepancies</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Resolving a seal mismatch closes the investigation and lets the vehicle unload. Write-offs need a second person to approve.</p>
      </Card>
      {dlg && (
        <Modal title={`Resolve ${dlg.id}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={resolve}>{f.out === APPROVAL ? 'Send for approval' : 'Resolve'}</Button></>}>
          <Field label="Outcome"><select className={inputCls} value={f.out} onChange={(e) => setF({ ...f, out: e.target.value })}>{DOUT.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="What was found"><input className={inputCls} placeholder="Required" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} autoFocus /></Field>
        </Modal>
      )}
    </>
  )
}
