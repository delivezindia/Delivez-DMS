// WMS → DMS handover: the warehouse releases packages and DMS accepts physical custody.
import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { MFS, crewId, dest, newTrip, pkgs, tripOrders } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, Card, Empty, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { RDS, lcStage } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { hov, hovConfirm, hovX, pkInfo, zoneOf } from './services/hubOps.js'
import { KV } from './components/parts.jsx'

const FLOW = [['Delivez OMS', 'Confirmed order'], ['Delivez WMS', 'Pick, pack and quality check'], ['WMS staging', 'Package details'], ['DMS handover', 'Scan and reconcile'], ['DMS dispatch', 'Assign and execute'], ['POD', 'OMS / Vault / WMS where applicable']]
const Sec = ({ n, title, children }) => (
  <Card title={`${n}. ${title}`}>{children}</Card>
)
const tick = (ok) => <b className={ok ? 'text-ok' : 'text-accent'}>{ok ? '✓' : '✗'}</b>

export default function WarehouseHandover({ readOnly }) {
  const { user } = useAuth()
  const toast = useToast()
  const [sel, setSel] = useState('')
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState(null)
  const [disc, setDisc] = useState({ ty: 'Quantity', p: '', note: '' })
  useNetwork() // re-render on store changes
  const trips = NETWORK.trips.filter((t) => t.fc && FCS[t.fc] && (t.st === 'Planned' || (t.hov?.ok && Date.now() - t.hov.ok < 864e5)))
  const t = trips.find((x) => x.id === sel) ?? trips[0]

  const head = (
    <PageHead
      title="WMS–DMS handover"
      sub="The warehouse releases packages and DMS accepts physical custody. Inventory and product stock remain authoritative in WMS; DMS manages transport custody after handover."
      actions={trips.length > 0 && (
        <select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5" value={t?.id} onChange={(e) => setSel(e.target.value)} aria-label="Trip">
          {trips.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.fc} → {x.to}{x.hov?.ok ? ' · done' : ''}</option>)}
        </select>
      )}
    />
  )
  const flow = (
    <Card title="Fulfilment to delivery flow">
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        {FLOW.map(([a, b], i) => (
          <span key={a} className="contents">
            {i > 0 && <span className="text-muted">→</span>}
            <span className={`rounded-lg border px-2.5 py-1.5 ${i === 3 ? 'border-ink bg-brand' : 'border-line bg-white'}`}><b>{a}</b><br /><small>{b}</small></span>
          </span>
        ))}
      </div>
    </Card>
  )

  if (!t) {
    const waiting = MFS.filter((m) => m.st === 'Closed' && !m.trip && FCS[m.fc])
    return (
      <>
        {head}
        {flow}
        <Card title="No trips waiting at a warehouse">
          {waiting.length ? (
            <>
              <p className="mb-2">{plural(waiting.length, 'sealed bag')} waiting for a vehicle.</p>
              {!readOnly && <Button variant="primary" onClick={() => { const L = waiting.filter((m) => m.fc === waiting[0].fc && m.to === waiting[0].to); const x = newTrip(L, 'Planned', { etd: Date.now() + 3600e3, eta: Date.now() + 7 * 3600e3 }); bump(); setSel(x.id); toast(`Trip ${x.id} planned; start the handover`) }}>Plan a trip for the waiting bags</Button>}
            </>
          ) : (
            <Empty>Nothing is staged for handover right now</Empty>
          )}
        </Card>
      </>
    )
  }

  const os = tripOrders(t)
  const P = os.flatMap((o) => pkgs(o).map((p) => [p, o]))
  const h = hov(t)
  const x = hovX(t)
  const scanned = P.filter(([p]) => h.sc.includes(p)).length
  const missing = P.length - scanned
  const done = !!h.ok
  const edit = !readOnly && !done

  const scan = (raw) => {
    const v = raw.trim().toUpperCase()
    if (!v) return
    const hit = P.find(([p]) => p === v)
    if (!hit) {
      if (!x.unx.includes(v)) x.unx.push(v)
      setMsg([false, 'Unexpected package: not on this trip'])
    } else if (hit[1].blk) setMsg([false, 'Blocked by WMS inventory discrepancy'])
    else if (h.sc.includes(v)) setMsg([false, 'Duplicate scan: already recorded'])
    else {
      h.sc.push(v)
      setMsg([true, `${v} scanned`])
    }
    setCode('')
    bump()
  }
  const scanAll = () => {
    P.filter(([p, o]) => !o.blk && !h.sc.includes(p)).forEach(([p]) => h.sc.push(p))
    setMsg([true, 'All available packages scanned'])
    bump()
  }
  const release = () => {
    if (!x.op.trim()) return toast('Enter the warehouse operator first', true)
    if (missing && !x.disc.length) return toast(`${missing} packages not scanned; scan them or record a quantity discrepancy`, true)
    x.disc.forEach((d) => (d.ack = true))
    x.rel = { by: x.op, t: Date.now() }
    bump()
    toast('Released from warehouse')
  }
  const accept = () => {
    if (!x.rel) return toast('The warehouse must release first', true)
    h.id = 1
    h.cu = Date.now()
    if (!hovConfirm(t)) hovConfirm(t, true)
    x.acc = { by: `${t.drv} · ${user?.roleLabel ?? 'DMS'}`, t: Date.now() }
    bump()
    toast(`${t.id}: DMS has custody`)
  }
  const rd = (o, n) => lcStage(o) >= 2 || (o.rd ?? 0) >= n

  return (
    <>
      {head}
      {flow}
      <Grid>
        <Sec n="1" title="Warehouse reference">
          <KV rows={[['Warehouse ID', `${t.fc} · ${FCS[t.fc].name}`], ['Fulfilment IDs', `${os.slice(0, 6).map((o) => `FF-${o.id.slice(-6)}`).join(', ')}${os.length > 6 ? ` +${os.length - 6}` : ''}`], ['OMS orders', os.slice(0, 6).map((o) => o.ref).join(', ')], ['Destination', dest(t.to)]]} />
        </Sec>
        <Sec n="6" title="Handover">
          <KV
            rows={[
              ['Warehouse operator', edit ? <input className={`${inputCls} !min-h-9`} value={x.op} onChange={(e) => { x.op = e.target.value; bump() }} placeholder="Operator name" /> : x.op || '—'],
              ['Driver', `${t.drv} ${crewId(t)}`],
              ['Vehicle', `${t.veh} · ${t.vt}`],
              ['Timestamp', done ? fT(h.ok) : 'Recorded on custody acceptance'],
            ]}
          />
        </Sec>
      </Grid>
      <Card title="2 and 3. Package information and readiness">
        <Table cols={['Barcode', 'Shipment', 'Weight#', 'Dimensions', 'Package type', 'Picked', 'Packed', 'QC passed', 'Staged', 'Scanned']}>
          {P.map(([p, o]) => {
            const info = pkInfo(o, p)
            const sc = h.sc.includes(p)
            return (
              <tr key={p} className={sc ? '' : '[&>td]:bg-brand-soft'}>
                <Td className="font-mono">{p}</Td>
                <Td>{o.awb}</Td>
                <Td num>{info.wt} kg</Td>
                <Td>{info.dim}</Td>
                <Td>{info.ty}</Td>
                <Td>{tick(rd(o, 1))}</Td>
                <Td>{tick(rd(o, 2))}</Td>
                <Td>{tick(lcStage(o) >= 2 && !o.blk)}</Td>
                <Td>{tick(rd(o, Math.min(3, RDS[o.rdm].length)))}</Td>
                <Td>{tick(sc)}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Grid>
        <Sec n="4" title="Staging information">
          <KV rows={[['Staging zones', [...new Set(os.map(zoneOf))].join(', ')], ['Bins', [...new Set(os.map((o) => `BIN-1${String(+o.id.replace(/\D/g, '') % 90).padStart(2, '0')}`))].slice(0, 6).join(', ')], ['Dock', `DOCK-${1 + (+t.id.replace(/\D/g, '') % 8)}`], ['Readiness time', fT(Math.max(...os.map((o) => o.created)) + 3 * 3600e3)]]} />
        </Sec>
        <Sec n="5" title="Scan reconciliation">
          <div className="mb-3 grid grid-cols-4 gap-2 text-center">
            {[[P.length, 'Expected'], [scanned, 'Scanned'], [missing, 'Missing', missing > 0], [x.unx.length, 'Unexpected', x.unx.length > 0]].map(([v, l, r]) => (
              <div key={l}><b className={`block text-2xl ${r ? 'text-accent' : ''}`}>{v}</b><small className="text-muted">{l}</small></div>
            ))}
          </div>
          {edit && (
            <div className="mb-2 flex gap-2">
              <input className={`${inputCls} font-mono`} placeholder="Scan or type a package barcode" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan(code)} />
              <Button onClick={() => scan(code)}>Scan</Button>
              <Button onClick={scanAll}>Scan all available</Button>
            </div>
          )}
          {msg && <p className={`text-sm font-semibold ${msg[0] ? 'text-ok' : 'text-accent'}`}>{msg[1]}</p>}
          {x.unx.length > 0 && <p className="text-sm">Unexpected: <span className="font-mono">{x.unx.join(', ')}</span></p>}
          {missing > 0 && missing <= 8 && <p className="text-sm">Missing: <span className="font-mono">{P.filter(([p]) => !h.sc.includes(p)).map(([p]) => p).join(', ')}</span></p>}
        </Sec>
      </Grid>
      <Grid>
        <Sec n="7" title="Discrepancies">
          {x.disc.length ? (
            <Table cols={['Type', 'Package', 'Note', 'By']}>
              {x.disc.map((d, i) => <tr key={i}><Td>{d.ty}{d.ack && <> <Badge tone="g">Acknowledged</Badge></>}</Td><Td className="font-mono">{d.p}</Td><Td>{d.note}</Td><Td>{d.by}</Td></tr>)}
            </Table>
          ) : (
            <p className="text-muted">No discrepancies recorded.</p>
          )}
          {edit && (
            <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] items-end gap-2">
              <select className={inputCls} value={disc.ty} onChange={(e) => setDisc({ ...disc, ty: e.target.value })}>{['Quantity', 'Damage', 'Incorrect package'].map((d) => <option key={d}>{d}</option>)}</select>
              <select className={inputCls} value={disc.p || P[0]?.[0]} onChange={(e) => setDisc({ ...disc, p: e.target.value })}>{P.map(([p]) => <option key={p}>{p}</option>)}</select>
              <input className={inputCls} placeholder="What was found" value={disc.note} onChange={(e) => setDisc({ ...disc, note: e.target.value })} />
              <Button onClick={() => { x.disc.push({ ty: disc.ty, p: disc.p || P[0]?.[0], note: disc.note || '—', by: user?.roleLabel ?? 'Ops user' }); setDisc({ ty: 'Quantity', p: '', note: '' }); bump() }}>Record discrepancy</Button>
            </div>
          )}
        </Sec>
        <Sec n="8" title="Final approval">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-3">
            <span><b>Warehouse release</b><br /><small className="text-muted">{x.rel ? `${x.rel.by} · ${fT(x.rel.t)}` : 'WMS confirms packages leave warehouse stock'}</small></span>
            {!readOnly && !x.rel && <Button small variant="primary" onClick={release}>Release from warehouse</Button>}
            {x.rel && <Badge tone="g">Released</Badge>}
          </div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <span><b>DMS custody acceptance</b><br /><small className="text-muted">{x.acc ? `${x.acc.by} · ${fT(x.acc.t)}` : done ? `Accepted ${fT(h.ok)}` : 'Driver and DMS accept physical custody'}</small></span>
            {!readOnly && !done && <Button small variant="yellow" onClick={accept}>Accept custody</Button>}
            {done && <Badge tone="g">Custody accepted</Badge>}
          </div>
          <p className="text-[13.5px] text-muted">Open discrepancies must be acknowledged by the warehouse before release.</p>
          <p className="mt-1 text-sm font-semibold">{done ? 'Handover complete; trip can start.' : 'Both approvals are required before dispatch.'}</p>
        </Sec>
      </Grid>
    </>
  )
}
