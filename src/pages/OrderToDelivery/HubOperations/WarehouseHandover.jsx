// WMS → DMS handover: the warehouse releases packages and DMS accepts physical custody.
import { USE_API } from '@/config/env.js'
import { LiveWarehouseHandover } from './components/LiveHub.jsx'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { MFS, crewId, gm, pkgs, tripOrders } from '@/data/hub.js'
import { createTrip } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, Card, Empty, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { lcStage } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { h01, hov, hovConfirm, hovX, pkInfo, wmsLog, zoneOf } from './services/hubOps.js'
import { KV, Sub, beep } from './components/parts.jsx'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'

const FLOW = [['Delivez OMS — Confirmed order', 1], ['Delivez WMS — Pick, pack and quality check', 0], ['WMS staging and package details', 0], ['DMS handover — Scan and reconcile', 1], ['DMS dispatch — Assign and execute', 1], ['POD → OMS / Vault / WMS where applicable', 0]]
const tick = (ok) => <Badge tone={ok ? 'g' : 'r'}>{ok ? '✓' : '✗'}</Badge>

export default function WarehouseHandover(props) {
  return USE_API ? <LiveWarehouseHandover {...props} /> : <SampleWarehouseHandover {...props} />
}

function SampleWarehouseHandover({ readOnly }) {
  const { user } = useAuth()
  const toast = useToast()
  const [params] = useSearchParams()
  const qTrip = params.get('trip') || ''
  const [sel, setSel] = useState(qTrip)
  const [seenQ, setSeenQ] = useState(qTrip)
  if (qTrip !== seenQ) { setSeenQ(qTrip); if (qTrip) setSel(qTrip) }
  const [code, setCode] = useState('')
  const [disc, setDisc] = useState({ ty: 'Quantity', p: '', n: '' })
  const { cityOK, orders } = useNetwork()
  const who = user?.roleLabel ?? 'Ops user'
  const inScope = (fc) => FCS[fc] && cityOK(FCS[fc].city)
  // Artifact TR(): trips carrying a bag with a shipment in scope.
  const ids = new Set(orders.map((o) => o.id))
  const trips = NETWORK.trips.filter((t) => (t.mfs || []).some((id) => gm(id)?.ids.some((i) => ids.has(i))) && (t.st === 'Planned' || (t.hov?.ok && Date.now() - t.hov.ok < 864e5)))
  const t = trips.find((x) => x.id === sel) ?? trips.find((x) => !x.hov?.ok) ?? trips[0]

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
  const chain = (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      {FLOW.map(([l, y], i) => (
        <span key={l} className="contents">
          {/* Artifact .wch / .wcb theme: gold connector bar, pale-yellow DMS steps, grey panel for the rest. */}
          {i > 0 && <i className="h-[3px] w-[18px] bg-[#c9a227]" />}
          <span className={`rounded-xl border-2 px-3 py-2 text-center ${y ? 'border-brand bg-[rgba(255,204,0,0.14)]' : 'border-[#999] bg-[#ecebe4]'}`}>{l}</span>
        </span>
      ))}
    </div>
  )

  if (!t) {
    const W = MFS.filter((m) => !m.trip && m.st === 'Closed' && inScope(m.fc))
    const plan = () => {
      // Artifact laneKey: feeder bags by FC and station, line-haul bags by origin city and destination.
      const lane = (m) => (m.direct ? `F|${m.fc}|${m.to}` : `L|${FCS[m.fc].city}|${m.to}`)
      const x = createTrip(W.filter((m) => lane(m) === lane(W[0])))
      setSel(x.id)
      toast(`Trip ${x.id} planned; start the handover`)
    }
    return (
      <>
        {head}
        <Card title="Flow">{chain}</Card>
        <Card title="No trips waiting at a warehouse">
          {W.length ? (
            <>
              <p className="mb-2">{plural(W.length, 'sealed bag')} waiting for a vehicle.</p>
              {!readOnly && <Button variant="yellow" onClick={plan}>Plan a trip for the waiting bags</Button>}
            </>
          ) : (
            <Empty>Nothing is staged for handover right now</Empty>
          )}
        </Card>
      </>
    )
  }

  const os = tripOrders(t)
  const Pk = os.flatMap((o) => pkgs(o).map((p) => ({ o, bc: p, ...pkInfo(o, p) })))
  const h = hov(t)
  const x = hovX(t)
  const sc = Pk.filter((p) => h.sc.includes(p.bc))
  const mi = Pk.filter((p) => !h.sc.includes(p.bc))
  const done = !!h.ok
  const ed = !done && !readOnly
  const rd = (o) => {
    const s = lcStage(o)
    return { pk: s >= 2 || (o.rd || 0) >= 1, pa: s >= 2 || (o.rd || 0) >= 2, qc: s >= 2 && !o.blk, st: s >= 2 || (o.rd || 0) >= 3 }
  }

  const scan = () => {
    const v = code.trim().toUpperCase()
    if (!v) return
    const exp = os.flatMap(pkgs)
    if (h.sc.includes(v)) {
      beep(false)
      toast('Duplicate scan: already recorded', true)
    } else if (exp.includes(v)) {
      const o = os.find((y) => pkgs(y).includes(v))
      if (o.blk) {
        beep(false)
        return toast('Blocked by WMS inventory discrepancy', true)
      }
      h.sc.push(v)
      beep(true)
    } else {
      if (!x.unx.includes(v)) x.unx.push(v)
      beep(false)
      toast('Unexpected package: not on this trip', true)
    }
    setCode('')
    bump()
  }
  const scanAll = () => {
    h.sc = os.filter((o) => !o.blk).flatMap(pkgs)
    bump()
  }
  const recordDisc = () => {
    x.disc.push({ ty: disc.ty, p: disc.p || Pk[0]?.bc || '', n: disc.n.trim() || '—', by: who, t: Date.now(), ok: 0 })
    setDisc({ ty: 'Quantity', p: '', n: '' })
    bump()
  }
  const release = () => {
    if (!x.op.trim()) return toast('Enter the warehouse operator first', true)
    const m = os.filter((o) => !o.blk).flatMap(pkgs).filter((p) => !h.sc.includes(p))
    if (m.length && !x.disc.length) return toast(`${m.length} packages not scanned; scan them or record a quantity discrepancy`, true)
    x.disc.forEach((d) => (d.ok = 1))
    x.rel = { by: x.op, t: Date.now() }
    wmsLog('Warehouse release', t.id, `Released by ${x.op}`)
    bump()
    toast('Released from warehouse')
  }
  const accept = () => {
    if (!x.rel) return toast('The warehouse must release first', true)
    h.id = 1
    h.cu = 1
    // Checks not all passed: custody is still accepted, with the recorded discrepancies.
    if (!hovConfirm(t)) {
      h.ok = Date.now()
      t.handover = h.ok
      wmsLog('Handover completed', t.id, 'Custody accepted with recorded discrepancies')
    }
    x.acc = { by: `${t.drv} · ${who}`, t: Date.now() }
    bump()
    toast(`${t.id}: DMS has custody`)
  }
  const step = (ok, label, sub, btn) => (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <b className={ok ? 'text-ok' : ''}>{ok ? '✓' : '○'} {label}</b> <small className="text-muted">{sub}</small>
      {btn}
    </li>
  )

  return (
    <>
      {head}
      <Card title="Fulfilment to delivery flow">{chain}</Card>
      <Grid>
        <Card title="1 · Warehouse reference">
          <KV rows={[
            ['Warehouse ID', <><span className="font-mono">{t.fc}</span> · {FCS[t.fc]?.name ?? ''}</>],
            ['Fulfilment IDs', <><span className="font-mono">{os.slice(0, 6).map((o) => `FF-${o.id.slice(-6)}`).join(', ')}</span>{os.length > 6 ? ` +${os.length - 6}` : ''}</>],
            ['OMS orders', <><span className="font-mono">{os.slice(0, 6).map((o) => o.ref || '—').join(', ')}</span>{os.length > 6 ? ` +${os.length - 6}` : ''}</>],
          ]} />
        </Card>
        <Card title="6 · Handover">
          <KV rows={[
            ['Warehouse operator', ed ? <input className={`${inputCls} !min-h-9`} value={x.op} onChange={(e) => { x.op = e.target.value; bump() }} placeholder="Name of WMS operator" aria-label="Warehouse operator" /> : x.op || '—'],
            ['Driver', <>{t.drv} <small className="font-mono">{crewId(t)}</small></>],
            ['Vehicle', <><span className="font-mono">{t.veh}</span> · {t.vt}</>],
            ['Timestamp', done ? fT(h.ok) : 'Recorded on custody acceptance'],
          ]} />
        </Card>
      </Grid>
      <Card title="2 · Package information and 3 · Readiness">
        <Table cols={['Barcode', 'Shipment', 'Weight#', 'Dimensions', 'Package type', 'Picked', 'Packed', 'QC passed', 'Staged', 'Scanned']}>
          {Pk.map((p) => {
            const r = rd(p.o)
            const s = h.sc.includes(p.bc)
            return (
              <tr key={p.bc} className={s ? '' : '[&>td]:bg-brand-soft'}>
                <Td className="font-mono">{p.bc}</Td>
                <Td><ShipLink o={p.o} /></Td>
                <Td num>{p.wt} kg</Td>
                <Td>{p.dim}</Td>
                <Td>{p.ty}</Td>
                <Td>{tick(r.pk)}</Td>
                <Td>{tick(r.pa)}</Td>
                <Td>{tick(r.qc)}</Td>
                <Td>{tick(r.st)}</Td>
                <Td>{s ? <Badge tone="g">Yes</Badge> : '—'}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Grid>
        <Card title="4 · Staging information">
          <KV rows={[
            ['Staging zones', [...new Set(os.map(zoneOf))].join(', ')],
            ['Bins', [...new Set(os.map((o) => `BIN-${100 + Math.floor(h01(o.id + 'bn') * 80)}`))].slice(0, 6).join(', ')],
            ['Dock', `DOCK-${1 + Math.floor(h01(t.id + 'dk') * 8)}`],
            ['Readiness time', os.length ? fT(Math.max(...os.map((o) => o.created)) + 3 * 36e5) : '—'],
          ]} />
        </Card>
        <Card title="5 · Scan reconciliation">
          <div className="grid grid-cols-4 gap-2 text-center">
            {[[Pk.length, 'Expected'], [sc.length, 'Scanned'], [mi.length, 'Missing', mi.length > 0], [x.unx.length, 'Unexpected', x.unx.length > 0]].map(([v, l, r]) => (
              <div key={l}><b className={`block text-2xl ${r ? 'text-accent' : ''}`}>{v}</b><small className="text-muted">{l}</small></div>
            ))}
          </div>
          {ed && (
            <div className="mt-2 flex flex-wrap gap-2">
              <input className={`${inputCls} min-w-[180px] flex-1`} placeholder="Scan or type a package barcode" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan()} aria-label="Package barcode" />
              <Button small variant="primary" onClick={scan}>Scan</Button>
              <Button small onClick={scanAll}>Scan all available</Button>
            </div>
          )}
          {x.unx.length > 0 && <p className="mt-2 text-[13.5px] text-accent">Unexpected: {x.unx.join(', ')}</p>}
          {mi.length > 0 && mi.length <= 8 && <p className="mt-2 text-[13.5px] text-muted">Missing: {mi.map((p) => p.bc).join(', ')}</p>}
        </Card>
      </Grid>
      <Grid>
        <Card title="7 · Discrepancies">
          {x.disc.length ? (
            <Table cols={['Type', 'Package', 'Note', 'By']}>
              {x.disc.map((d, i) => <tr key={i}><Td><Badge tone="r">{d.ty}</Badge></Td><Td className="font-mono">{d.p}</Td><Td>{d.n}</Td><Td>{d.by}<br /><small className="text-muted">{fT(d.t)}</small></Td></tr>)}
            </Table>
          ) : (
            <p className="text-[13.5px] text-muted">No discrepancies recorded.</p>
          )}
          {ed && (
            <>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1 text-[13.5px] text-muted">Type<select className={inputCls} value={disc.ty} onChange={(e) => setDisc({ ...disc, ty: e.target.value })} aria-label="Discrepancy type">{['Quantity', 'Damage', 'Incorrect package'].map((d) => <option key={d}>{d}</option>)}</select></label>
                <label className="flex flex-col gap-1 text-[13.5px] text-muted">Package<select className={inputCls} value={disc.p || Pk[0]?.bc || ''} onChange={(e) => setDisc({ ...disc, p: e.target.value })} aria-label="Package">{Pk.map((p) => <option key={p.bc}>{p.bc}</option>)}</select></label>
                <label className="flex flex-col gap-1 text-[13.5px] text-muted">Note<input className={inputCls} placeholder="What was found" value={disc.n} onChange={(e) => setDisc({ ...disc, n: e.target.value })} /></label>
              </div>
              <Button small className="mt-2" onClick={recordDisc}>Record discrepancy</Button>
            </>
          )}
        </Card>
        <Card title="8 · Final approval">
          <Sub>{done ? 'Handover complete; trip can start.' : 'Both approvals are required before dispatch.'}</Sub>
          <ul className="grid gap-2 text-sm">
            {step(!!x.rel, 'Warehouse release', x.rel ? `${x.rel.by} · ${fT(x.rel.t)}` : 'WMS confirms packages leave warehouse stock', !x.rel && ed && <Button small onClick={release}>Release from warehouse</Button>)}
            {step(!!x.acc, 'DMS custody acceptance', x.acc ? `${x.acc.by} · ${fT(x.acc.t)}` : 'Driver and DMS accept physical custody', !x.acc && ed && <Button small variant="primary" onClick={accept}>Accept custody</Button>)}
          </ul>
          {x.disc.some((d) => !d.ok) && <p className="mt-2 text-[13.5px] text-accent">Open discrepancies must be acknowledged by the warehouse before release.</p>}
        </Card>
      </Grid>
    </>
  )
}
