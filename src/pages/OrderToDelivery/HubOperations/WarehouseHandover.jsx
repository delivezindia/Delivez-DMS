// WMS → DMS handover: the warehouse releases packages and DMS accepts physical custody.
import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { ROLES } from '@/config/roles.js'
import { NETWORK } from '@/data/network.js'
import { MFS, addDisc, crewId, dest, fo, newTrip, pkgs, tripOrders } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, Card, Empty, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { RDS } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { DAP, docksOf, hov, hovChecks, hovConfirm, hovX, pkInfo, zoneOf } from './services/hubOps.js'
import { KV, beep } from './components/parts.jsx'

const FLOW = [['Delivez OMS', 'Confirmed order'], ['Delivez WMS', 'Pick, pack and quality check'], ['WMS staging', 'Package details'], ['DMS handover', 'Scan and reconcile'], ['DMS dispatch', 'Assign and execute'], ['POD', 'OMS / Vault / WMS where applicable']]
const DTY = { Quantity: 'Missing', Damage: 'Damaged', 'Incorrect package': 'Extra' }
const Sec = ({ n, title, children, scroll }) => <Card title={`${n}. ${title}`} scroll={scroll}>{children}</Card>
const tick = (ok) => <b className={ok ? 'text-ok' : 'text-accent'}>{ok ? '✓' : '✗'}</b>
// Readiness step reached? Orders past NEW have finished every WMS / merchant step.
const stepDone = (o, label) => {
  const L = RDS[o.rdm] ?? RDS.WMS
  const i = L.indexOf(label)
  const done = o.rd ?? (o.st !== 'NEW' ? L.length : 0)
  return i < 0 ? done >= L.length : done > i
}

export default function WarehouseHandover({ readOnly }) {
  const { user } = useAuth()
  const toast = useToast()
  const [sel, setSel] = useState('')
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState(null)
  const [disc, setDisc] = useState({ ty: 'Quantity', p: '', note: '' })
  const { cityOK } = useNetwork()
  const inScope = (fc) => FCS[fc] && cityOK(FCS[fc].city)
  const trips = NETWORK.trips.filter((t) => inScope(t.fc) && !t.gw && (t.st === 'Planned' || (t.hov?.ok && Date.now() - t.hov.ok < 864e5)))
  const t = trips.find((x) => x.id === sel) ?? trips[0]
  const who = user?.roleLabel ?? 'Ops user'

  const head = (
    <PageHead
      title="WMS–DMS handover"
      sub="The warehouse releases packages and DMS accepts physical custody. Inventory and product stock remain authoritative in WMS; DMS manages transport custody after handover."
      actions={trips.length > 0 && (
        <select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5" value={t?.id} onChange={(e) => { setSel(e.target.value); setMsg(null) }} aria-label="Trip">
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
    const waiting = MFS.filter((m) => m.st === 'Closed' && !m.trip && inScope(m.fc))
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
            <Empty>Nothing is staged for handover in this scope</Empty>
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
  const missingL = P.filter(([p]) => !h.sc.includes(p)).map(([p]) => p)
  const missing = missingL.length
  const done = !!h.ok
  const edit = !readOnly && !done && !x.rel
  const qty = x.disc.filter((d) => d.ty === 'Quantity').length
  const checks = hovChecks(t)
  const appt = DAP.find((a) => a.trip === t.id && a.st !== 'Done')
  const isAdmin = user?.role === ROLES.SUPER_ADMIN

  const scan = (raw) => {
    const v = raw.trim().toUpperCase()
    if (!v) return
    const hit = P.find(([p]) => p === v)
    if (!hit) {
      if (x.unx.includes(v)) {
        beep('warn')
        setMsg([false, `${v}: unexpected package already flagged`])
      } else {
        x.unx.push(v)
        addDisc('Extra', t.fc, fo(v.split('-')[0]), `Warehouse handover ${t.id}: unexpected package`, { code: v, trip: t.id })
        beep(false)
        setMsg([false, `${v}: unexpected package, not on this trip. Flagged in Hub discrepancies; keep it off the vehicle.`])
      }
    } else if (hit[1].blk) {
      beep(false)
      setMsg([false, `${v}: blocked by WMS inventory discrepancy`])
    } else if (h.sc.includes(v)) {
      beep('warn')
      setMsg([false, `${v}: duplicate scan, already recorded`])
    } else {
      h.sc.push(v)
      beep(true)
      setMsg([true, `${v} scanned`])
    }
    setCode('')
    bump()
  }
  const scanAll = () => {
    P.filter(([p, o]) => !o.blk && !h.sc.includes(p)).forEach(([p]) => h.sc.push(p))
    setMsg([true, 'All available packages scanned (administrator)'])
    bump()
  }
  const addD = () => {
    const p = disc.p || missingL[0] || P[0]?.[0]
    if (!p) return toast('Choose a package', true)
    if (disc.ty !== 'Quantity' && !disc.note.trim()) return toast('Describe what was found', true)
    if (x.disc.some((d) => d.ty === disc.ty && d.p === p)) return toast(`${disc.ty} already recorded for ${p}`, true)
    const o = fo(p.split('-')[0])
    const hd = addDisc(DTY[disc.ty], t.fc, o, `Warehouse handover ${t.id}: ${disc.ty.toLowerCase()}`, { code: p, trip: t.id })
    x.disc.push({ ty: disc.ty, p, note: disc.note.trim() || '—', by: who, hd: hd.id, ack: null })
    setDisc({ ty: 'Quantity', p: '', note: '' })
    bump()
  }
  const ack = (d) => {
    if (!x.op.trim()) return toast('Enter the warehouse operator who acknowledges it', true)
    d.ack = { by: x.op.trim(), t: Date.now() }
    bump()
  }
  const release = () => {
    if (!x.op.trim()) return toast('Enter the warehouse operator first', true)
    if (missing > qty) return toast(`${plural(missing, 'package')} not scanned but only ${qty} quantity ${qty === 1 ? 'discrepancy' : 'discrepancies'} recorded; scan them or record one per package`, true)
    if (x.disc.some((d) => !d.ack)) return toast('The warehouse must acknowledge every discrepancy before release', true)
    x.rel = { by: x.op.trim(), t: Date.now() }
    bump()
    toast('Released from warehouse')
  }
  const accept = () => {
    if (!x.rel) return toast('The warehouse must release first', true)
    if (x.drv.trim().toUpperCase() !== crewId(t)) return toast(`Driver crew ID does not match ${t.drv}`, true)
    h.id = 1
    if (!h.cu) return toast('Both parties must sign custody', true)
    const bad = hovChecks(t).find((c) => !c[1])
    if (bad || !hovConfirm(t)) return toast(`Cannot accept custody: ${bad?.[0] ?? 'checks failed'} · ${bad?.[2] ?? ''}`, true)
    x.acc = { by: `${t.drv} · ${who}`, t: Date.now() }
    bump()
    toast(`${t.id}: DMS has custody`)
  }
  const readyAt = os.length ? fT(Math.max(...os.map((o) => o.ev.find((e) => /staged|Bagged/i.test(e.note))?.t ?? o.ev.at(-1).t))) : '—'

  return (
    <>
      {head}
      {flow}
      <Sec n="1" title="Warehouse reference">
        <KV rows={[['Warehouse ID', `${t.fc} · ${FCS[t.fc].name}`], ['Fulfilment IDs', `${os.slice(0, 6).map((o) => `FF-${o.id.slice(-6)}`).join(', ')}${os.length > 6 ? ` +${os.length - 6}` : ''}`], ['OMS orders', `${os.slice(0, 6).map((o) => o.ref).join(', ')}${os.length > 6 ? ` +${os.length - 6}` : ''}`], ['Destination', dest(t.to)]]} />
      </Sec>
      <Card title="2 and 3. Package information and readiness" scroll>
        <Table cols={['Barcode', 'Shipment', 'Weight#', 'Dimensions', 'Package type', 'Picked', 'Packed', 'QC passed', 'Staged', 'Scanned']}>
          {P.map(([p, o]) => {
            const info = pkInfo(o, p)
            const sc = h.sc.includes(p)
            const wms = (o.rdm ?? 'WMS') === 'WMS'
            return (
              <tr key={p} className={sc ? '' : '[&>td]:bg-brand-soft'}>
                <Td className="font-mono">{p}</Td>
                <Td>{o.awb}</Td>
                <Td num>{info.wt} kg</Td>
                <Td>{info.dim}</Td>
                <Td>{info.ty}</Td>
                <Td>{tick(stepDone(o, wms ? 'Picking completed' : 'Merchant marked ready to ship'))}</Td>
                <Td>{tick(stepDone(o, wms ? 'Packing completed' : 'Merchant marked ready to ship'))}</Td>
                <Td>{tick(stepDone(o, wms ? 'Quality check passed' : 'Collected and received at FC') && !o.blk)}</Td>
                <Td>{tick(stepDone(o, wms ? 'Shipment staged' : 'Collected and received at FC'))}</Td>
                <Td>{tick(sc)}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Grid>
        <Sec n="4" title="Staging information">
          <KV rows={[['Staging zones', [...new Set(os.map(zoneOf))].join(', ') || '—'], ['Bins', [...new Set(os.map((o) => `BIN-1${String(+o.id.replace(/\D/g, '') % 90).padStart(2, '0')}`))].slice(0, 6).join(', ') || '—'], ['Dock', appt ? `${appt.dock} · ${fT(appt.s)}` : `${docksOf(t.fc)[+t.id.replace(/\D/g, '') % docksOf(t.fc).length]} (planned; book in Dock management)`], ['Readiness time', readyAt]]} />
        </Sec>
        <Sec n="5" title="Scan reconciliation">
          <div className="mb-3 grid grid-cols-4 gap-2 text-center">
            {[[P.length, 'Expected'], [scanned, 'Scanned'], [missing, 'Missing', missing > 0], [x.unx.length, 'Unexpected', x.unx.length > 0]].map(([v, l, r]) => (
              <div key={l}><b className={`block text-2xl ${r ? 'text-accent' : ''}`}>{v}</b><small className="text-muted">{l}</small></div>
            ))}
          </div>
          {edit && (
            <div className="mb-2 flex flex-wrap gap-2">
              <input className={`${inputCls} min-w-0 flex-1 font-mono`} placeholder="Scan or type a package barcode" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan(code)} aria-label="Package barcode" />
              <Button onClick={() => scan(code)}>Scan</Button>
              {isAdmin && <Button onClick={scanAll} title="Administrator shortcut for the demo">Scan all available</Button>}
            </div>
          )}
          {x.rel && !done && <p className="mb-1 text-sm text-muted">Scanning is locked after the warehouse release.</p>}
          {msg && <p className={`text-sm font-semibold ${msg[0] ? 'text-ok' : 'text-accent'}`}>{msg[1]}</p>}
          {x.unx.length > 0 && <p className="text-sm">Unexpected: <span className="font-mono">{x.unx.join(', ')}</span></p>}
          {missing > 0 && <p className="max-h-24 overflow-auto text-sm">Missing: <span className="font-mono">{missingL.slice(0, 40).join(', ')}{missing > 40 ? ` +${missing - 40} more` : ''}</span></p>}
        </Sec>
      </Grid>
      <Grid>
        <Sec n="6" title="People and vehicle">
          <KV
            rows={[
              ['Warehouse operator', edit ? <input className={`${inputCls} !min-h-9`} value={x.op} onChange={(e) => { x.op = e.target.value; bump() }} placeholder="Operator name" aria-label="Warehouse operator" /> : x.op || '—'],
              ['Driver', `${t.drv} · ${crewId(t)}`],
              ['Driver crew ID check', !readOnly && !done ? <input className={`${inputCls} !min-h-9 font-mono`} value={x.drv} onChange={(e) => { x.drv = e.target.value; h.id = e.target.value.trim().toUpperCase() === crewId(t) ? 1 : 0; bump() }} placeholder={`From licence, e.g. ${crewId(t)}`} aria-label="Driver crew ID" /> : h.id ? 'Verified' : '—'],
              ['Custody signatures', !readOnly && !done ? <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-ink" checked={!!h.cu} onChange={(e) => { h.cu = e.target.checked ? Date.now() : 0; bump() }} />Supervisor and driver signed</label> : h.cu ? `Signed ${fT(h.cu)}` : '—'],
              ['Vehicle', `${t.veh} · ${t.vt}`],
              ['Timestamp', done ? fT(h.ok) : 'Recorded on custody acceptance'],
            ]}
          />
        </Sec>
        <Sec n="7" title="Discrepancies">
          {x.disc.length ? (
            <Table cols={['Type', 'Package', 'Note', 'By', 'Warehouse']}>
              {x.disc.map((d, i) => (
                <tr key={i}>
                  <Td>{d.ty}<br /><small className="font-mono text-muted">{d.hd}</small></Td><Td className="font-mono">{d.p}</Td><Td>{d.note}</Td><Td>{d.by}</Td>
                  <Td>{d.ack ? <Badge tone="g">Acknowledged · {d.ack.by}</Badge> : edit ? <Button small onClick={() => ack(d)}>Acknowledge</Button> : <Badge tone="y">Open</Badge>}</Td>
                </tr>
              ))}
            </Table>
          ) : (
            <p className="text-muted">No discrepancies recorded.</p>
          )}
          {edit && (
            <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] items-end gap-2">
              <select aria-label="Discrepancy type" className={inputCls} value={disc.ty} onChange={(e) => setDisc({ ...disc, ty: e.target.value })}>{Object.keys(DTY).map((d) => <option key={d}>{d}</option>)}</select>
              <select aria-label="Package" className={inputCls} value={disc.p || missingL[0] || P[0]?.[0] || ''} onChange={(e) => setDisc({ ...disc, p: e.target.value })}>
                {(disc.ty === 'Incorrect package' ? [...x.unx, ...P.map(([p]) => p)] : disc.ty === 'Quantity' ? (missingL.length ? missingL : P.map(([p]) => p)) : P.map(([p]) => p)).map((p) => <option key={p}>{p}</option>)}
              </select>
              <input className={inputCls} placeholder={disc.ty === 'Quantity' ? 'Note (optional)' : 'What was found'} value={disc.note} onChange={(e) => setDisc({ ...disc, note: e.target.value })} />
              <Button onClick={addD}>Record discrepancy</Button>
            </div>
          )}
        </Sec>
      </Grid>
      <Sec n="8" title="Final approval">
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-3">
          <span><b>Warehouse release</b><br /><small className="text-muted">{x.rel ? `${x.rel.by} · ${fT(x.rel.t)}` : 'WMS confirms packages leave warehouse stock'}</small></span>
          {!readOnly && !x.rel && !done && <Button small variant="primary" onClick={release}>Release from warehouse</Button>}
          {x.rel && <Badge tone="g">Released</Badge>}
        </div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <span><b>DMS custody acceptance</b><br /><small className="text-muted">{x.acc ? `${x.acc.by} · ${fT(x.acc.t)}` : done ? `Accepted ${fT(h.ok)}` : 'Driver and DMS accept physical custody'}</small></span>
          {!readOnly && !done && <Button small variant="yellow" disabled={!x.rel} onClick={accept}>Accept custody</Button>}
          {done && <Badge tone="g">Custody accepted</Badge>}
        </div>
        <ul className="mb-2 grid gap-0.5 text-[13px]">
          {checks.map(([l, ok, d]) => <li key={l}>{tick(ok)} <b>{l}</b> <span className="text-muted">· {d}</span></li>)}
        </ul>
        <p className="text-[13.5px] text-muted">Open discrepancies must be acknowledged by the warehouse before release.</p>
        <p className="mt-1 text-sm font-semibold">{done ? 'Handover complete; trip can start once dispatch readiness passes.' : 'Both approvals are required before dispatch.'}</p>
      </Sec>
    </>
  )
}
