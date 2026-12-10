import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { ROLES } from '@/config/roles.js'
import { VCAP } from '@/data/network.js'
import { crewId, dest, gm, hubName, tripOrders, tripWt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Grid, Modal, PageHead, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { mfRecon, mfaOf } from './services/hubOps.js'
import { Bar, KV, useHub } from './components/parts.jsx'

const REASONS = ['Bag added after closure', 'Bag offloaded for space', 'Wrong destination on a bag', 'Vehicle changed']
const APPROVERS = [ROLES.SUPER_ADMIN, ROLES.NATIONAL_OPS_HEAD, ROLES.CITY_OPS_MANAGER, ROLES.HUB_MANAGER]

export default function TripManifest({ readOnly }) {
  const { trips } = useHub()
  const { user } = useAuth()
  const toast = useToast()
  const [params] = useSearchParams()
  const [sel, setSel] = useState(params.get('trip') ?? '')
  const [dlg, setDlg] = useState('')
  const [f, setF] = useState({ reason: REASONS[0], text: '' })
  const all = trips.filter((t) => t.mfs?.length)
  const L = all.slice(-30).reverse()
  const pinned = all.find((x) => x.id === sel)
  if (pinned && !L.includes(pinned)) L.unshift(pinned)
  const t = L.find((x) => x.id === sel) ?? L[0]
  const who = user?.roleLabel ?? 'Ops user'
  const head = (
    <PageHead
      title="Trip manifest"
      sub="Header, vehicle, contents, reconciliation, documents, approvals, closure and history for each manifest."
      actions={L.length > 0 && <select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5" value={t?.id} onChange={(e) => setSel(e.target.value)}>{L.map((x) => <option key={x.id} value={x.id}>MNF-{x.id} · {x.st}</option>)}</select>}
    />
  )
  if (!t) return <>{head}<Empty>No trips</Empty></>

  const x = mfaOf(t)
  const rc = mfRecon(t)
  const os = tripOrders(t)
  const cap = VCAP[t.vt] || 5000
  const wt = tripWt(t)
  const canAp = !readOnly && APPROVERS.includes(user?.role)
  const canReopen = !readOnly && [ROLES.SUPER_ADMIN, ROLES.NATIONAL_OPS_HEAD, ROLES.CITY_OPS_MANAGER].includes(user?.role)
  const hist = (k, d) => x.hist.push({ t: Date.now(), k, d, by: who })
  const approve = (k, label) => {
    x.ap[k] = { by: who, t: Date.now() }
    hist('Approved', label)
    bump()
    toast('Approval recorded')
  }
  const rows = [
    ['disp', 'Dispatcher', true, 'Confirms vehicle, driver and route'],
    ['load', 'Loading supervisor', rc.sc === rc.exp, rc.sc === rc.exp ? 'Confirms every bag is loaded and sealed' : `${rc.exp - rc.sc} bags not yet scanned on`],
    ['recv', 'Receiving confirmation', t.st === 'Arrived', t.st === 'Arrived' ? 'Destination confirms receipt' : 'After the vehicle arrives'],
  ]

  return (
    <>
      {head}
      <Grid cols="g3">
        <Card title="Manifest header"><KV rows={[['Manifest ID', `MNF-${t.id}`], ['Trip', `${t.id} · ${t.kind}`], ['Source', t.gw ? `${hubName(t.gw)} (gateway)` : hubName(t.fc || t.from)], ['Destination', dest(t.to)], ['Planned departure', fT(t.etd || t.dep)]]} /></Card>
        <Card title="Vehicle"><KV rows={[['Registration', t.veh], ['Vehicle class', t.vt], ['Driver', `${t.drv} · ${crewId(t)}`], ['Capacity', `${cap.toLocaleString('en-IN')} kg · ${Math.round(cap / 200)} m³`]]} /></Card>
        <Card title="Shipment summary"><KV rows={[['Total shipments', os.length], ['Bags', t.mfs.length], ['Loose cargo', 'None'], ['Weight', <>{wt} of {cap.toLocaleString('en-IN')} kg<Bar pct={(wt / cap) * 100} /></>], ['Volume', `${(wt / 180).toFixed(1)} m³`]]} /></Card>
      </Grid>
      <Grid cols="g3">
        <Card title="Scan reconciliation">
          <div className="mb-2 grid grid-cols-3 gap-2 text-center">{[[rc.exp, 'Expected'], [rc.sc, 'Scanned'], [rc.miss, 'Missing']].map(([v, l]) => <div key={l}><b className="block text-2xl">{v}</b><small className="text-muted">{l}</small></div>)}</div>
          <p className="text-[13.5px] text-muted">Unexpected: {rc.unexp} · received at destination: {rc.inb} of {rc.exp} bags.</p>
          <Link to="/hub-operations/inbound-and-outbound-scanning" className="font-semibold text-info">Open scanning</Link>
        </Card>
        <Card title="Documents">
          <KV rows={[['Transport references', `LR LR/${(t.fc || t.from || '').split('-')[0]}/${400 + (+t.id.replace(/\D/g, '') % 500)} · ${os.some((o) => o.val > 50000) ? os.filter((o) => o.ewb).map((o) => o.ewb).join(', ') || 'E-way bill pending' : 'No e-way bill needed'}`], ['Loading sheet', <Link to="/delivery-management/labels-and-documents" className="font-semibold text-info">Print loading sheet</Link>], ['Handover sheet', <>{t.hov?.ok ? `Signed ${fT(t.hov.ok)} · ` : ''}<Link to="/hub-operations/warehouse-handover" className="font-semibold text-info">Print handover manifest</Link></>]]} />
        </Card>
        <Card title="Approvals">
          {rows.map(([k, l, can, hint]) => (
            <div key={k} className="flex items-center justify-between gap-2 border-b border-line py-2 text-sm">
              <span><b className={x.ap[k] ? 'text-ok' : 'text-muted'}>{x.ap[k] ? '✓' : '○'}</b> <b>{l}</b><br /><small className="text-muted">{x.ap[k] ? `${x.ap[k].by} · ${fT(x.ap[k].t)}` : hint}</small></span>
              {!x.ap[k] && can && canAp && <Button small onClick={() => approve(k, l)}>Approve</Button>}
            </div>
          ))}
        </Card>
      </Grid>
      <Grid>
        <Card title="Closure">
          <KV rows={[['Manifest status', <Badge tone={x.st === 'Closed' ? 'g' : x.st === 'Reopened' ? 'y' : 'b'}>{x.st}</Badge>], ['Departure', t.dep ? fT(t.dep) : 'Not departed'], ['Trip seal', `${t.seal}${t.st === 'Arrived' ? (t.sealOk === false ? ' · mismatch at arrival' : ' · intact at arrival') : ''}`], ['Custody', t.hov?.ok ? `${t.drv} accepted ${fT(t.hov.ok)}` : 'Not handed over']]} />
          {!readOnly && (
            <div className="mt-3 flex gap-2">
              {x.st === 'Open' && <Button variant="primary" disabled={!(x.ap.disp && x.ap.load)} onClick={() => { if (!(x.ap.disp && x.ap.load)) return toast('Dispatcher and loading supervisor must approve first', true); x.st = 'Closed'; hist('Closed', `Seal ${t.seal}`); bump(); toast(`MNF-${t.id} closed`) }}>Close manifest</Button>}
              {x.st === 'Closed' && !x.req && <Button onClick={() => setDlg('reopen')}>Request reopen</Button>}
              {x.st === 'Closed' && x.req && (
                <span className="text-sm">Reopen requested by {x.req.by} · {x.req.reason}{' '}
                  {canReopen && x.req.uid !== user?.id ? <Button small variant="primary" onClick={() => { x.st = 'Reopened'; hist('Reopen approved', x.req.reason); x.req = null; bump(); toast(`MNF-${t.id} reopened`) }}>Approve reopen</Button> : <small className="text-muted">· waiting for {canReopen ? 'another approver' : 'city operations or the network admin'}</small>}
                  {' '}<Button small onClick={() => { hist('Reopen request withdrawn', x.req.reason); x.req = null; bump() }}>Withdraw</Button>
                </span>
              )}
              {x.st === 'Reopened' && <Button variant="yellow" onClick={() => setDlg('amend')}>Record amendment</Button>}
              {x.st === 'Amended' && (
                <span className="text-sm">Amendment by {x.amend.by}: {x.amend.text}{' '}
                  {canAp && x.amend.uid !== user?.id ? <Button small variant="primary" onClick={() => { hist('Amendment approved', 'Manifest closed again'); x.st = 'Closed'; x.amend = null; bump(); toast(`MNF-${t.id} closed`) }}>Approve and close</Button> : <small className="text-muted">· a second approver must close it</small>}
                </span>
              )}
            </div>
          )}
        </Card>
        <Card title="History">
          {x.hist.length ? x.hist.slice().reverse().map((e, i) => <div key={i} className="border-b border-line py-1.5 text-sm"><b>{e.k}</b> · <small className="text-muted">{fT(e.t)}</small><br />{e.d} <small className="text-muted">· {e.by}</small></div>) : <p className="text-muted">No amendments or reopens</p>}
          <p className="mt-2 text-[13.5px] text-muted">Amendments are only allowed on a reopened manifest; every reopen needs approval.</p>
        </Card>
      </Grid>
      {dlg === 'reopen' && (
        <Modal title="Request reopen" onClose={() => setDlg('')} footer={<><Button onClick={() => setDlg('')}>Cancel</Button><Button variant="primary" onClick={() => {
          x.req = { by: who, uid: user?.id ?? '', reason: f.reason, t: Date.now() }
          hist('Reopen requested', f.reason)
          bump()
          setDlg('')
          toast('Reopen requested · another approver must approve it')
        }}>Submit request</Button></>}>
          <p className="mb-3 text-sm text-muted">A closed manifest can only be changed after a reopen approved by a second person (city operations or the network admin).</p>
          <Field label="Reason"><select className={inputCls} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
        </Modal>
      )}
      {dlg === 'amend' && (
        <Modal title="Record amendment" onClose={() => setDlg('')} footer={<Button variant="primary" onClick={() => {
          if (!f.text.trim()) return toast('Describe the change', true)
          hist('Amendment', f.text.trim())
          x.amend = { by: who, uid: user?.id ?? '', text: f.text.trim(), t: Date.now() }
          x.st = 'Amended'
          setF({ ...f, text: '' })
          bump()
          setDlg('')
          toast('Amendment recorded · a second approver closes the manifest')
        }}>Save</Button>}>
          <Field label="What changed"><input className={inputCls} placeholder={`e.g. BG3120 offloaded, moved to LH911`} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} autoFocus /></Field>
        </Modal>
      )}
      <p className="text-[13px] text-muted">{plural(t.mfs.length, 'bag')}: {t.mfs.map((id) => gm(id)?.seal).join(', ')}</p>
    </>
  )
}
