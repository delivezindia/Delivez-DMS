import { USE_API } from '@/config/env.js'
import { LiveTripManifest } from './components/LiveHub.jsx'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { tierIn } from '@/config/permissions.js'
import { VCAP } from '@/data/network.js'
import { AUDIT } from '@/data/security.js'
import { crewId, dest, gm, hubName, tripOrders, tripWt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { VVOL, mVol, tType } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'
import { Badge, Button, Card, Empty, Field, Grid, Modal, PageHead, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { HUB_UI, mfRecon, mfaOf } from './services/hubOps.js'
import { KV, Sub, UBar, useHub } from './components/parts.jsx'

const REASONS = ['Bag added after closure', 'Bag offloaded for space', 'Wrong destination on a bag', 'Vehicle changed']
const VCLS = { '2W': 'Two-wheeler', ECL: 'Electric cargo loader', C3W: 'Cargo three-wheeler', MINI: 'Mini-truck', T14: '8–14 ft truck', T32: '17–32 ft truck', REEF: 'Refrigerated vehicle', SPEC: 'Specialized vehicle' }
const TCLS = { 'EV scooter': '2W', Motorbike: '2W', 'EV cargo loader': 'ECL', 'Cargo 3W': 'C3W', 'Tata Ace': 'MINI', 'Bolero Pickup': 'MINI', '14 ft': 'T14', '17 ft': 'T32', '20 ft': 'T32', '24 ft': 'T32', '32 ft SXL': 'T32', '32 ft MXL': 'T32', 'Reefer 14 ft': 'REEF', 'Medical van': 'SPEC', 'Secure van': 'SPEC', 'Fragile-cargo van': 'SPEC' }
const docLink = (doc, id, l) => <Link to={`/delivery-management/labels-and-documents?doc=${doc}&id=${id}`} className="font-semibold text-info">{l}</Link>
const ApRow = ({ done, label, hint, children }) => (
  <li className={`border-b border-line py-2 text-sm last:border-0 ${done ? 'text-ok' : 'text-accent'}`}>
    <b>{done ? '✓' : '○'} {label}</b> <small className="text-muted">{hint}</small> {children}
  </li>
)

export default function TripManifest(props) {
  return USE_API ? <LiveTripManifest {...props} /> : <SampleTripManifest {...props} />
}

function SampleTripManifest({ readOnly }) {
  const { TR } = useHub()
  const { user } = useAuth()
  const toast = useToast()
  const [params] = useSearchParams()
  const qTrip = params.get('trip') || ''
  if (qTrip && HUB_UI.mfwQ !== qTrip) { HUB_UI.mfwQ = qTrip; HUB_UI.mfw = qTrip }
  const sel = HUB_UI.mfw ?? ''
  const setSel = (v) => { HUB_UI.mfw = v; bump() }
  const [dlg, setDlg] = useState('')
  const [err, setErr] = useState('')
  const [f, setF] = useState({ reason: REASONS[0], text: '' })
  const L = TR.slice(-30).reverse()
  const t = L.find((x) => x.id === sel) ?? L.find((x) => x.st === 'Planned') ?? L[0]
  const who = user?.roleLabel ?? 'Ops user'
  const head = (
    <PageHead
      title="Trip manifest"
      sub="Header, vehicle, contents, reconciliation, documents, approvals, closure and history for each manifest."
      actions={L.length > 0 && <select aria-label="Trip" className="min-h-10 w-auto rounded-lg border-[1.5px] border-line bg-white px-2.5" value={t?.id} onChange={(e) => setSel(e.target.value)}>{L.map((x) => <option key={x.id} value={x.id}>MNF-{x.id} · {x.st}</option>)}</select>}
    />
  )
  if (!t) return <>{head}<Empty>No trips</Empty></>

  const x = mfaOf(t)
  const ap = x.ap
  const rc = mfRecon(t)
  const ms = (t.mfs || []).map(gm).filter(Boolean)
  const os = tripOrders(t).filter((o) => !['RTO', 'CXL'].includes(o.st))
  const loose = os.filter((o) => !o.mf).length
  const vol = ms.reduce((a, m) => a + mVol(m), 0)
  const cap = VCAP[t.vt] || 5000
  const wt = tripWt(t)
  const ewb = os.filter((o) => o.ewb).map((o) => o.ewb)
  const AU = AUDIT.filter((a) => a.tg === t.id).slice(-8).reverse()
  const canAp = !readOnly && tierIn(user?.role, 'admin', 'city', 'stn')
  const hist = (k, d) => x.hist.push({ t: Date.now(), k, d, by: who })
  const approve = (k, label) => {
    ap[k] = { by: who, t: Date.now() }
    hist('Approved', label)
    bump()
    toast('Approval recorded')
  }
  const rows = [
    ['disp', 'Dispatcher', true, 'Confirms vehicle, driver and route'],
    ['load', 'Loading supervisor', rc.sc === rc.exp, rc.sc === rc.exp ? 'Confirms every bag is loaded and sealed' : `${rc.exp - rc.sc} bags not yet scanned on`],
    ['recv', 'Receiving confirmation', t.st === 'Arrived', t.st === 'Arrived' ? 'Destination confirms receipt' : 'After the vehicle arrives'],
  ]
  const history = [...x.hist.map((h) => [h.t, h.k, h.d, h.by]), ...AU.map((a) => [a.t, 'Audit', a.a, a.by])].sort((a, b) => b[0] - a[0])
  const close = () => { setDlg(''); setErr('') }

  return (
    <>
      {head}
      <Grid>
        <Card title="Manifest header">
          <KV rows={[['Manifest ID', <span className="font-mono">MNF-{t.id}</span>], ['Trip', <><span className="font-mono">{t.id}</span> · {tType(t)}</>], ['Source', hubName(t.fc || t.from)], ['Destination', (t.stops || [t.to]).map(dest).join(' → ')], ['Planned departure', t.etd ? fT(t.etd) : '—']]} />
        </Card>
        <Card title="Vehicle">
          <KV rows={[['Registration', <span className="font-mono">{t.veh}</span>], ['Vehicle class', `${t.vt} · ${VCLS[TCLS[t.vt]] ?? 'Truck'}`], ['Driver', <>{t.drv} · <span className="font-mono">{crewId(t)}</span></>], ['Capacity', `${cap.toLocaleString('en-IN')} kg · ${VVOL[t.vt] || '—'} m³`]]} />
        </Card>
        <Card title="Shipment summary">
          <KV rows={[['Total shipments', os.length], ['Bags', ms.length], ['Loose cargo', loose ? plural(loose, 'piece') : 'None'], ['Weight', <>{wt} of {cap.toLocaleString('en-IN')} kg <UBar u={Math.round((wt / cap) * 100)} /></>], ['Volume', `${vol.toFixed(2)} m³${VVOL[t.vt] ? ` of ${VVOL[t.vt]}` : ''}`]]} />
        </Card>
        <Card title="Scan reconciliation">
          <div className="mb-2 grid grid-cols-3 gap-2 text-center">
            {[[rc.exp, 'Expected', ''], [rc.sc, 'Scanned', 'text-ok'], [rc.miss, 'Missing', rc.miss ? 'text-accent' : '']].map(([v, l, c]) => <div key={l}><small className="block text-muted">{l}</small><b className={`block text-2xl ${c}`}>{v}</b></div>)}
          </div>
          <p className="text-[13.5px] text-muted">Unexpected: {rc.unexp} · received at destination: {rc.inb} of {rc.exp} bags. <Link to="/hub-operations/inbound-and-outbound-scanning" className="font-semibold text-info">Open scanning</Link></p>
        </Card>
        <Card title="Documents">
          <ul>
            <li className="border-b border-line py-2 text-sm"><b>Transport references</b> <small className="text-muted">{t.lr ? `LR ${t.lr}` : 'LR not generated'} · {ewb.length ? ewb.join(', ') : 'No e-way bill needed'}</small></li>
            <li className="border-b border-line py-2 text-sm"><b>Loading sheet</b> <small>{docLink('trip', t.id, 'Print loading sheet')}</small></li>
            <li className="py-2 text-sm"><b>Handover sheet</b> <small>{t.hov?.ok ? `Signed ${fT(t.hov.ok)} · ` : ''}{ms[0] && docLink('mf', ms[0].id, 'Print handover manifest')}</small></li>
          </ul>
        </Card>
        <Card title="Approvals">
          <ul>
            {rows.map(([k, l, can, why]) => (
              <ApRow key={k} done={!!ap[k]} label={l} hint={ap[k] ? `${ap[k].by} · ${fT(ap[k].t)}` : why}>
                {!ap[k] && can && canAp && <Button small onClick={() => approve(k, l)}>Approve</Button>}
              </ApRow>
            ))}
          </ul>
        </Card>
        <Card title="Closure">
          <KV rows={[['Manifest status', <Badge tone={x.st === 'Closed' ? 'g' : x.st === 'Reopened' ? 'y' : 'b'}>{x.st}</Badge>], ['Departure time', t.dep ? fT(t.dep) : 'Not departed'], ['Trip seal', <><span className="font-mono">{t.seal}</span>{t.arr ? <> · {t.sealOk === false ? <span className="font-semibold text-accent">mismatch at arrival</span> : 'intact at arrival'}</> : ''}</>], ['Custody', t.hov?.ok ? `${t.drv} accepted ${fT(t.hov.ok)}` : 'Not handed over']]} />
          {!readOnly && (
            <div className="mt-3 flex gap-2">
              {x.st !== 'Closed' ? <Button small variant="yellow" disabled={!(ap.disp && ap.load)} onClick={() => { if (!(ap.disp && ap.load)) return toast('Dispatcher and loading supervisor must approve first', true); x.st = 'Closed'; hist('Closed', `Seal ${t.seal}`); bump(); toast(`MNF-${t.id} closed`) }}>Close manifest</Button> : <Button small onClick={() => setDlg('reopen')}>Request reopen</Button>}
              {x.st === 'Reopened' && <Button small onClick={() => setDlg('amend')}>Record amendment</Button>}
            </div>
          )}
        </Card>
        <Card title="History">
          <Sub>Amendments are only allowed on a reopened manifest; every reopen needs approval.</Sub>
          {history.length ? (
            <ul>
              {history.map(([tt, k, d, w], i) => <li key={i} className="border-b border-line py-1.5 text-sm last:border-0"><b>{k}</b> · <small className="text-muted">{fT(tt)}</small><br />{d}<br /><small className="text-muted">{w}</small></li>)}
            </ul>
          ) : <Empty>No amendments or reopens</Empty>}
        </Card>
      </Grid>
      {dlg === 'reopen' && (
        <Modal title="Reopen manifest" onClose={close} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" onClick={() => {
          if (!tierIn(user?.role, 'admin', 'city')) return setErr('Only city operations or the network admin can approve a reopen')
          x.st = 'Reopened'
          hist('Reopen approved', f.reason)
          bump()
          close()
          toast(`MNF-${t.id} reopened`)
        }}>Approve reopen</Button></>}>
          <p className="mb-3 text-[13.5px] text-muted">A closed manifest can only be changed after an approved reopen.</p>
          <Field label="Reason"><select className={inputCls} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
          {err && <p role="alert" className="text-sm font-semibold text-accent">{err}</p>}
        </Modal>
      )}
      {dlg === 'amend' && (
        <Modal title="Record amendment" onClose={close} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" onClick={() => {
          if (!f.text.trim()) return setErr('Describe the change')
          hist('Amendment', f.text.trim())
          x.st = 'Closed'
          hist('Closed again', 'After amendment')
          setF({ ...f, text: '' })
          bump()
          close()
          toast('Amendment recorded and manifest closed')
        }}>Save</Button></>}>
          <Field label="What changed"><input className={inputCls} placeholder="e.g. BG3120 offloaded, moved to LH911" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} autoFocus /></Field>
          {err && <p role="alert" className="text-sm font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
