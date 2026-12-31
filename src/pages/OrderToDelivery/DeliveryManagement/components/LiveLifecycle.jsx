// Delivery lifecycle on live data (api mode, read-only): every shipment in scope placed at one of the 9 stages, with the
// same stage rule as Shipment details (Backend src/dms/services/lifecycle.js). Each stage's work is done on its own
// live screen, so where the reference has an action this board links to that screen.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { deliveryApi } from '@/services/dmsApi.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Chip, Empty, Kpis, LinkBtn, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { LC, ago } from '../services/lifecycle.js'
import { BulkBar, CheckList } from './parts.jsx'

const sm = (t) => <small className="text-muted">{t}</small>
const od = '[&>td]:bg-[#fde8ea]'
const SubHead = ({ children }) => <h3 className="mb-2 mt-4 font-display text-lg font-bold first:mt-1.5">{children}</h3>
const none = (n) => <tr><td colSpan={n}><Empty>Nothing to show in this scope</Empty></td></tr>
const ms = (v) => (v ? new Date(v).getTime() : 0)
const since = (v) => (v ? ago(ms(v)) : '—')
const Go = ({ to, children, primary }) => (
  <Link to={to} className={`inline-flex items-center whitespace-nowrap rounded-lg border-[1.5px] px-2.5 py-1 text-sm font-semibold ${primary ? 'border-ink bg-ink text-white' : 'border-line'}`}>{children}</Link>
)
const BarLink = ({ to, children }) => <Link to={to} className="inline-flex items-center rounded-lg border-[1.5px] border-[#444] bg-[#222] px-2.5 py-1 text-sm font-semibold text-white">{children}</Link>

// a shipment: the drawer when it is on the Delivez network, else its order number
const Ship = ({ o, sub }) => (
  <>
    {o.awb ? <AwbLink o={{ id: o.id, awb: o.awb }} /> : <span className="font-mono text-[.88em] font-semibold">{o.id}</span>}
    {sub ? <><br />{sm(sub)}</> : null}
  </>
)
const Sla = ({ o }) => {
  if (!o.slaDue) return sm('—')
  const h = (ms(o.slaDue) - Date.now()) / 36e5
  const d = (x) => (x < 1 ? `${Math.max(1, Math.round(x * 60))} min` : `${Math.round(x)} h`)
  return <span className={h < 0 ? 'font-semibold text-accent' : ''}>{h < 0 ? `${d(-h)} late` : `${d(h)} left`}</span>
}
const Service = ({ o }) => <>{[o.service, o.business].filter(Boolean).map((x) => <Chip key={x}>{x}</Chip>)}</>

const HEAD = (act) => (
  <PageHead
    title="Delivery lifecycle"
    sub="Every shipment in scope, placed at its stage from OMS order to closure. Each stage checks what it needs before a shipment can move on."
    actions={act}
  />
)

export function LiveDeliveryLifecycle() {
  const toast = useToast()
  const [stage, setStage] = useState(0)
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)
  const load = useCallback(() => {
    const my = ++seq.current
    setErr('')
    return deliveryApi.lifecycle().then((d) => { if (my === seq.current) setData(d); return d }, (e) => { if (my === seq.current) setErr(e.message || 'Could not load'); return null })
  }, [])
  useEffect(() => { load() }, [load])
  // the reference pulls new orders from OMS / WMS; live they arrive by themselves, so this reloads the board
  const pull = async () => {
    if (busy) return
    setBusy(true)
    const before = data?.tiles.inScope ?? 0
    const d = await load()
    setBusy(false)
    if (!d) return toast('Could not reach OMS / WMS. Try again.', true)
    const n = Math.max(0, d.tiles.inScope - before)
    toast(n ? `${n} new orders received from OMS and WMS` : 'No new orders from OMS and WMS since the last refresh')
  }
  const act = <Button onClick={pull} disabled={busy}>Receive new orders from OMS / WMS</Button>

  if (err && !data) return <>{HEAD(act)}<Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card></>
  if (!data) return <>{HEAD(act)}<Card><p className="text-[14.5px] text-muted">Loading…</p></Card></>

  const { tiles: tl, stages: S, rows: R, lanes, trips } = data
  const rows = R[stage] || []
  const tiles = [
    { v: tl.inScope, l: 'Shipments in scope' },
    { v: tl.open, l: 'Open in the lifecycle' },
    { v: tl.pastSla, l: 'Past SLA', tone: 'r' },
    { v: tl.waiting, l: 'Waiting for closure' },
    { v: tl.closed, l: 'Closed' },
  ]
  const more = (shown, n) => n > shown && <p className="mt-2 text-[13.5px] text-muted">Showing the {shown} oldest of {n}; the rest are on the stage's own screen.</p>

  let body
  if (stage === 0) {
    const cols = ['Order', 'Source', 'Service', 'Payment', 'Checks', 'Waiting']
    body = (
      <>
        <Table cols={cols}>
          {rows.length ? rows.map((o) => {
            const bad = o.checks.filter((c) => !c.ok)
            return (
              <tr key={o.id} className={bad.length ? od : ''}>
                <Td><Ship o={o} sub={o.customer} /></Td>
                <Td>{o.source}{o.channel ? ` · ${o.channel}` : ''}{o.ref && <><br />{sm(o.ref)}</>}</Td>
                <Td><Service o={o} /></Td>
                <Td>{o.payment}{o.cod > 0 && <><br />{sm(inr(o.cod))}</>}</Td>
                <Td>
                  {bad.length ? (
                    <>
                      {bad.map((c) => <span key={c.k} title={c.why} className="mr-0.5 inline-block rounded-md bg-[#fde8ea] px-1.5 text-xs font-semibold text-accent">{c.k}</span>)}
                      <br />
                      {sm(bad.map((c) => c.why).join('; '))}
                    </>
                  ) : sm('All checks passed · waiting for the warehouse to allocate')}
                </Td>
                <Td>{since(o.created)}</Td>
              </tr>
            )
          }) : none(cols.length)}
        </Table>
        {more(rows.length, S[0].count)}
      </>
    )
  } else if (stage === 1) {
    const cols = ['Order', 'Readiness from', 'Progress', 'Waiting', '']
    body = (
      <>
        <Table cols={cols}>
          {rows.length ? rows.map((o) => (
            <tr key={o.id} className={o.ready.failed ? od : ''}>
              <Td><Ship o={o} sub={o.customer} /></Td>
              <Td>{o.ready.from}{o.ready.slot && <><br />{sm(o.ready.slot)}</>}{o.ready.failed && <><br /><small className="font-semibold text-accent">{o.ready.failed}</small></>}</Td>
              <Td>
                {o.ready.steps.map((s, k) => (
                  <span key={s} className={`mb-0.5 mr-0.5 inline-block rounded-md border px-1.5 text-xs font-semibold ${k < o.ready.done ? 'border-transparent bg-[#e1f4ea]' : 'border-line'}`}>
                    {k < o.ready.done ? '✓ ' : ''}{s}
                  </span>
                ))}
              </Td>
              <Td>{since(o.lastAt || o.created)}</Td>
              <Td>{o.ready.from.startsWith('Merchant') ? <Go to="/pickup-management/pickup-requests" primary>Open pickup</Go> : sm('In WMS')}</Td>
            </tr>
          )) : none(cols.length)}
        </Table>
        {more(rows.length, S[1].count)}
      </>
    )
  } else if (stage === 2) {
    const cols = ['Order', 'Delivery tasks to create', 'Service', 'SLA', '']
    body = (
      <>
        <Table cols={cols}>
          {rows.length ? rows.map((o) => (
            <tr key={o.id}>
              <Td><Ship o={o} sub={`${o.pieces} pcs · ${o.kg} kg`} /></Td>
              <Td>{(o.tasks || []).map((t) => <Chip key={t}>{t}</Chip>)}</Td>
              <Td><Service o={o} /></Td>
              <Td><Sla o={o} /></Td>
              <Td>{sm('AWB and labels are made in WMS at packing')}</Td>
            </tr>
          )) : none(cols.length)}
        </Table>
        {more(rows.length, S[2].count)}
      </>
    )
  } else if (stage === 3) {
    const cols = ['Shipment', 'Origin hub → destination hub', 'Movement legs', 'SLA', '']
    body = (
      <>
        {rows.length > 0 && <BulkBar><span>{plural(S[3].count, 'shipment')} to bag and manifest</span><BarLink to="/courier-bags/build-board">Open build board</BarLink></BulkBar>}
        <Table cols={cols}>
          {rows.length ? rows.map((o) => (
            <tr key={o.id}>
              <Td><Ship o={o} sub={o.customer} /></Td>
              <Td><b>{o.route?.from}</b> → <b>{o.route?.to}</b>{(o.bag || o.manifestNo) && <><br />{sm([o.bag && `Bag ${o.bag}`, o.manifestNo && `manifest ${o.manifestNo}`].filter(Boolean).join(' · '))}</>}</Td>
              <Td>{(o.legs || []).map(([a, b, k], i) => <small key={k} className="block">{i + 1}. {k}: {a} → {b}</small>)}</Td>
              <Td><Sla o={o} /></Td>
              <Td><Go to="/courier-bags/build-board" primary>Bag & manifest</Go></Td>
            </tr>
          )) : none(cols.length)}
        </Table>
        {more(rows.length, S[3].count)}
      </>
    )
  } else if (stage === 4) {
    const rCols = ['Shipment', 'Station', 'Skills needed', 'Suggested rider', 'SLA', '']
    body = (
      <>
        {(lanes.length > 0 || rows.length > 0) && (
          <BulkBar>
            <span>{plural(lanes.length, 'lane')} need a vehicle · {plural(rows.length, 'shipment')} need a rider</span>
            <BarLink to="/lastmile-dispatch/auto-dispatch">Assign by capacity, skills and SLA</BarLink>
          </BulkBar>
        )}
        <SubHead>Vehicles for line-haul and feeder</SubHead>
        <Table cols={['Lane', 'Manifests', 'Load#', '']}>
          {lanes.length ? lanes.map((l) => (
            <tr key={`${l.kind}${l.from}${l.to}`}>
              <Td><b>{l.from}</b> → {l.to}<br />{sm(l.kind)}</Td>
              <Td>{l.manifests.length ? <span className="font-mono">{l.manifests.join(', ')}</span> : sm('Station line-haul')}<br />{sm(plural(l.shipments, 'shipment'))}</Td>
              <Td num>{l.kg ? `${l.kg} kg` : plural(l.shipments, 'shipment')}</Td>
              <Td><Go to={l.link} primary>Assign vehicle</Go></Td>
            </tr>
          )) : none(4)}
        </Table>
        <SubHead>Riders for last mile</SubHead>
        <Table cols={rCols}>
          {rows.length ? rows.map((o) => (
            <tr key={o.id}>
              <Td><Ship o={o} sub={o.pincode} /></Td>
              <Td>{o.hub?.name || '—'}{o.pincode && <><br />{sm(`Bay B${String((Number(String(o.pincode).slice(-2)) % 12) + 1).padStart(2, '0')}`)}</>}</Td>
              <Td>{o.skills?.length ? o.skills.map((k) => <Chip key={k}>{k.startsWith('COD ') ? `COD ${inr(Number(k.slice(4)))}` : k}</Chip>) : sm('Standard')}</Td>
              <Td>{sm('Chosen at dispatch by drops, COD cap and skills')}</Td>
              <Td><Sla o={o} /></Td>
              <Td><Go to="/lastmile-dispatch/manual-dispatch" primary>Assign rider</Go></Td>
            </tr>
          )) : none(rCols.length)}
        </Table>
        {more(rows.length, S[4].count - lanes.reduce((n, l) => n + l.shipments, 0))}
      </>
    )
  } else if (stage === 5) {
    const V = trips[5] || []
    body = (
      <>
        {V.length > 0 && <BulkBar><span>{plural(V.length, 'trip')} loaded and waiting</span><BarLink to="/hub-operations/warehouse-handover">Open warehouse handover</BarLink></BulkBar>}
        <Table cols={['Trip', 'Lane', 'Vehicle & driver', 'Handover checks', 'ETD', '']}>
          {V.length ? V.map((t) => (
            <tr key={t.no}>
              <Td className="font-mono">{t.no}<br /><small className="font-sans text-muted">{t.kind}</small></Td>
              <Td>{t.from} → {t.to}</Td>
              <Td>{[t.vehicle, t.vehicleType].filter(Boolean).join(' · ') || '—'}<br />{sm(t.driver || 'Driver not set')}</Td>
              <Td><CheckList items={[['Shipments loaded', t.shipments > 0, plural(t.shipments, 'shipment')], ['Vehicle sealed', t.sealed, t.sealed ? 'Sealed' : 'Not sealed yet'], ['Handover', null, t.status]]} /></Td>
              <Td>—</Td>
              <Td><Go to={t.kind === 'Feeder' ? `/hub-operations/warehouse-handover?trip=${encodeURIComponent(t.no)}` : '/hub-operations/hub-transfer'} primary>{t.kind === 'Feeder' ? 'Open handover' : 'Open transfer'}</Go></Td>
            </tr>
          )) : none(6)}
        </Table>
      </>
    )
  } else if (stage === 6) {
    const V = trips[6] || []
    body = (
      <>
        {(V.length > 0 || rows.length > 0) && (
          <BulkBar>
            <span>{plural(V.length, 'trip')} moving · {plural(rows.length, 'shipment')} awaiting station scan</span>
            <BarLink to="/hub-operations/inbound-receiving">Record arrivals and scans</BarLink>
          </BulkBar>
        )}
        <SubHead>Trips on the road</SubHead>
        <Table cols={['Trip', 'Lane', 'GPS', 'ETA', 'Exceptions', 'Shipments#', '']}>
          {V.length ? V.map((t) => (
            <tr key={t.no} className={t.late ? od : ''}>
              <Td className="font-mono">{t.no}<br /><small className="font-sans text-muted">{t.vehicle}</small></Td>
              <Td>{t.from} → {t.to}</Td>
              <Td>{sm(t.departed ? `Departed ${fT(t.departed)} · on the road ${since(t.departed)}` : 'Not departed')}</Td>
              <Td>—</Td>
              <Td>{t.late > 0 ? <Chip>{plural(t.late, 'shipment')} past SLA</Chip> : sm('None')}</Td>
              <Td num>{t.shipments}</Td>
              <Td><Go to={t.kind === 'Feeder' ? '/hub-operations/inbound-receiving' : '/hub-operations/hub-transfer'} primary>Mark arrived</Go></Td>
            </tr>
          )) : none(7)}
        </Table>
        <SubHead>Arrived, waiting for station inbound scan</SubHead>
        <Table cols={['Shipment', 'Last scan', 'Station', 'Seal', '']}>
          {rows.length ? rows.map((o) => (
            <tr key={o.id}>
              <Td><Ship o={o} /></Td>
              <Td>{o.inbound?.trip ? `Arrived on ${o.inbound.trip}` : 'Arrived'}<br />{sm(`${since(o.inbound?.arrived || o.lastAt)} ago`)}</Td>
              <Td>{o.hub?.name || '—'}</Td>
              <Td>{sm('Read at receiving')}</Td>
              <Td><Go to={o.inbound?.trip?.startsWith('HT') ? '/hub-operations/hub-transfer' : '/hub-operations/inbound-receiving'} primary>Inbound scan</Go></Td>
            </tr>
          )) : none(5)}
        </Table>
        {more(rows.length, S[6].count - V.reduce((n, t) => n + t.shipments, 0))}
      </>
    )
  } else if (stage === 7) {
    const cols = ['Shipment', 'Status', 'With', 'POD required', 'Attempts', '']
    body = (
      <>
        <Table cols={cols}>
          {rows.length ? rows.map((o) => (
            <tr key={o.id} className={o.st === 'NDR' ? od : ''}>
              <Td><Ship o={o} sub={o.customer} /></Td>
              <Td><StatusBadge st={o.st} />{o.ndr && <><br />{sm(o.ndr)}</>}</Td>
              <Td>{o.with || '—'}{o.runNo && <> · <span className="font-mono text-[.88em]">{o.runNo}</span></>}<br />{sm(o.hub?.name || '')}</Td>
              <Td>{o.pod.map((p) => <Chip key={p}>{p}</Chip>)}</Td>
              <Td num>{o.attempts} / {o.maxAttempts}</Td>
              <Td>
                {o.st === 'NDR' ? <Go to="/exceptions-ndr/failed-deliveries">Resolve NDR</Go>
                  : o.st === 'HOLD' ? <Go to="/lastmile-dispatch/manual-dispatch" primary>Hand over</Go>
                    : <Go to="/lastmile-dispatch/riders-on-run" primary>Record POD</Go>}
              </Td>
            </tr>
          )) : none(cols.length)}
        </Table>
        {more(rows.length, S[7].count)}
      </>
    )
  } else {
    const cols = ['Shipment', 'Outcome', 'Reconciliation checks', '']
    body = (
      <>
        <Table cols={cols}>
          {rows.length ? rows.map((o) => (
            <tr key={o.id} className={od}>
              <Td><Ship o={o} sub={`${o.source} · ${o.payment}`} /></Td>
              <Td><StatusBadge st={o.st} /><br />{sm(`${since(o.lastAt)} ago`)}</Td>
              <Td><CheckList items={o.checks.map((c) => [c.k, c.ok, c.why])} /></Td>
              <Td>
                {o.next === 'rto' ? <Link to="/returns-rto/wms-handover" className="font-semibold text-info">Warehouse handover</Link>
                  : o.next === 'reconcile' ? <Link to="/cod-finance/reconciliation" className="font-semibold text-info">Reconciliation</Link>
                    : <Link to="/lastmile-dispatch/riders-on-run" className="font-semibold text-info">Close run sheet</Link>}
              </Td>
            </tr>
          )) : none(cols.length)}
        </Table>
        {more(rows.length, S[8].count)}
      </>
    )
  }

  return (
    <>
      {HEAD(act)}
      <Kpis items={tiles} />

      <div className="mb-3 grid snap-x grid-cols-[repeat(9,minmax(112px,1fr))] gap-2 overflow-x-auto pb-2" role="list">
        {LC.map(([name], i) => {
          const x = S[i]
          const on = i === stage
          return (
            <button key={name} role="listitem" onClick={() => setStage(i)} className={`flex snap-start flex-col items-start justify-start rounded-lg border-[1.5px] p-2.5 text-left ${on ? 'border-ink bg-brand text-ink' : 'border-line bg-panel hover:border-ink'}`}>
              <i className={`font-mono text-[11.5px] font-bold not-italic ${on ? 'text-[#333]' : 'text-muted'}`}>{String(i + 1).padStart(2, '0')}</i>
              <b className="my-1.5 block font-display text-[32px] font-extrabold leading-none">{x.count}</b>
              <span className="block text-[13.5px] font-bold leading-tight">{name}</span>
              <small className={`mt-1 block text-xs ${on ? 'text-[#333]' : 'text-muted'}`}>
                {x.count ? <>oldest {since(x.oldest)}{x.late > 0 && <em className="font-bold not-italic text-accent"> · {x.late} past SLA</em>}</> : 'clear'}
              </small>
            </button>
          )
        })}
      </div>

      <Card title={`${stage + 1}. ${LC[stage][0]} · ${plural(S[stage].count, 'shipment')}`}>
        <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">{LC[stage][1]}</p>
        {body}
      </Card>
    </>
  )
}
