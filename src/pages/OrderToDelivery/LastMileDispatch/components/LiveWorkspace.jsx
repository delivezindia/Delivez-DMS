/* Live Dispatch workspace (api mode): one station's queue, crew and vehicles, the best rider for a selection, batches
   by PIN code and the manual overrides (Backend src/dms/services/dispatchWorkspace.js). Same screen and wording as the
   reference; an override needs a reason and the station supervisor, and is kept in the audit log. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { lastMileApi } from '@/services/dmsApi.js'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { HubSel, once, useHubs } from './LiveLastMile.jsx'
import { SlaL, UBar, ago } from './parts.jsx'

const S = 18 // px per km on the map
const P = (xy) => [150 + xy[0] * S, 150 - xy[1] * S]
const TITLE = 'Dispatch workspace'
const SUB = 'Unassigned deliveries on the left, crews and vehicles in the middle, recommendations and the route map on the right. Select shipments, review the match, then dispatch.'
const ST_TONE = { Available: 'g', 'On run': 'b', Full: 'y' }
const crewSt = (r, rule) => (r.stopped ? ['Stopped', 'r'] : ['Absent', 'On leave', 'Weekly off'].includes(r.att) ? [r.att, 'r'] : r.vehicle && r.vehicle.st !== 'active' ? ['Vehicle unavailable', 'r'] : r.today >= rule.maxDrops ? ['Full', 'y'] : r.out ? ['On run', 'b'] : ['Available', 'g'])
const asOrder = (o) => ({ id: o.orderId, awb: o.awb })

function Head({ hubs, k, pick }) {
  return <PageHead title={TITLE} sub={SUB} actions={hubs?.length ? <HubSel hubs={hubs} k={k} onPick={pick} /> : null} />
}

export function LiveDispatchWorkspace({ readOnly }) {
  const { hubs, err: hErr, load: hLoad, k, pick } = useHubs()
  if (!hubs) return <><Head /><Card><p className="text-[14.5px] text-muted">{hErr ? <>{hErr} <LinkBtn onClick={hLoad}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
  if (!k) return <><Head /><Empty>No delivery stations in this scope</Empty></>
  return <Station key={k} hubs={hubs} k={k} pick={pick} readOnly={readOnly} />
}

function Station({ hubs, k, pick, readOnly }) {
  const toast = useToast()
  const run = useRef(once()).current
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [sel, setSel] = useState([])
  const [m, setM] = useState(null)
  const [chosen, setChosen] = useState('')
  const [ovr, setOvr] = useState(null)
  const [f, setF] = useState({})
  const [oErr, setOErr] = useState('')
  const load = useCallback(() => {
    setErr('')
    return lastMileApi.workspace(k).then(setData, (e) => setErr(e.message || 'Could not load'))
  }, [k])
  useEffect(() => { load() }, [load])
  // the ranked riders for the selection (the last answer wins)
  const seq = useRef(0)
  const key = sel.join(',')
  useEffect(() => {
    const my = ++seq.current
    setM(null)
    if (!key) return
    lastMileApi.wsMatch(+k, key.split(',')).then((x) => my === seq.current && setM(x), (e) => my === seq.current && setM({ err: e.message || 'Could not load' }))
  }, [key, k])
  // a fresh queue drops from the selection what is no longer waiting free
  useEffect(() => {
    if (!data) return
    const ok = new Set(data.queue.filter((o) => !o.request && !o.blocked).map((o) => o.orderId))
    setSel((s) => (s.every((id) => ok.has(id)) ? s : s.filter((id) => ok.has(id))))
  }, [data])
  if (!data) return <><Head hubs={hubs} k={k} pick={pick} /><Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>

  const Q = data.queue
  const un = Q.filter((o) => !o.request && !o.blocked)
  const os = sel.map((id) => un.find((o) => o.orderId === id)).filter(Boolean)
  const add = os.reduce((a, o) => a + o.wt, 0)
  const C = m?.cands || []
  const best = C.find((c) => c.code === m?.best) || null
  const need = m?.need || []
  const R = data.crew
  const cur = chosen && R.some((r) => r.code === chosen) ? chosen : best?.code || ''
  const curR = R.find((r) => r.code === cur)
  const toggle = (id, on) => { setSel(on ? [...sel, id] : sel.filter((x) => x !== id)); setChosen('') }

  const send = (c, o = null) => run(async () => {
    try {
      const r = await lastMileApi.wsDispatch({ hubId: +k, riderCode: c.code, orderIds: os.map((x) => x.orderId), ...(o ? { reason: o.why, supervisor: o.sup } : {}) })
      toast(r.request ? `${r.request.reqNo} sent for approval` : o ? `Override recorded · dispatched to ${r.rider.name} on ${r.runNo}` : `${plural(r.added, 'shipment')} dispatched to ${r.rider.name} on ${r.runNo}`)
      setOvr(null)
      setSel([])
      setChosen('')
      await load()
    } catch (e) {
      // the server found another rider ranked as high (a tie, or the queue moved): this is an override after all
      if (!o && e.status === 422 && /reason/i.test(e.message || '')) {
        setOvr(c)
        setF({ why: '', sup: data.supervisors[0] || '' })
        setOErr('')
        return
      }
      if (o) setOErr(e.message || 'Could not save')
      else toast(e.message || 'Could not save', true)
      // what changed meanwhile (a shipment gone, a rider full) shows, and the selection keeps only what can still go
      await load()
    }
  })
  const ovrGo = () => {
    if (!f.why) return setOErr('Choose a reason')
    if (!f.sup) return setOErr('Choose the authorising supervisor')
    send(ovr, f)
  }

  const disp = R.filter((r) => ['Available', 'On run'].includes(crewSt(r, data.rule)[0])).length
  const pins = data.batches
  const mineXY = curR ? curR.stops : []
  const route = (() => {
    const pts = [...mineXY, ...os.map((o) => o.xy)].filter(Boolean)
    const out = []
    let p = [0, 0]
    const left = [...pts]
    while (left.length) {
      left.sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1]))
      p = left.shift()
      out.push(p)
    }
    return out
  })()
  const noGeo = os.some((o) => !o.xy)

  return (
    <>
      <Head hubs={hubs} k={k} pick={pick} />
      <Kpis items={[
        { v: un.length, l: 'Unassigned' },
        { v: un.filter((o) => o.urgency === 'Critical').length, l: 'Critical', tone: un.some((o) => o.urgency === 'Critical') ? 'r' : undefined },
        { v: Q.filter((o) => o.request).length, l: 'Awaiting approval', tone: 'y', to: '/lastmile-dispatch/dispatch-approval' },
        { v: `${disp} of ${R.length}`, l: 'Crew dispatchable' },
        { v: os.length, l: 'Selected', tone: 'b' },
      ]} />
      <div className="mb-4 grid items-stretch gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)] [&>section]:mb-0">
        <Card title="Assignment queue" scroll action={os.length > 0 && <Button small onClick={() => setSel([])}>Clear {os.length}</Button>}>
          {Q.length ? (
            <Table cols={['', 'Shipment', 'Urgency', 'Cargo', 'SLA']}>
              {Q.map((o) => (
                <tr key={o.orderId} className={sel.includes(o.orderId) ? '[&>td]:bg-[#fff2bd]' : ''}>
                  <Td>{!o.request && !o.blocked && !readOnly && <input type="checkbox" className="size-4" aria-label={`Select ${o.awb || o.orderId}`} checked={sel.includes(o.orderId)} onChange={(e) => toggle(o.orderId, e.target.checked)} />}</Td>
                  <Td><AwbLink o={asOrder(o)} /><br /><small className="text-muted">{o.pincode || '—'}{o.slot ? ` · ${o.slot}` : ''} · waiting {o.since ? ago(new Date(o.since).getTime()) : '—'}</small></Td>
                  <Td><Badge tone={o.tone}>{o.urgency}</Badge>{o.request && <><br /><small>Awaiting approval</small></>}{o.blocked && <><br /><small>Can&apos;t go out yet</small></>}</Td>
                  <Td className="text-[13.5px]">{o.wt} kg{o.cod ? ` · COD ${inr(o.cod)}` : ''}{o.value >= 50000 ? ' · high value' : ''}</Td>
                  <Td className="whitespace-nowrap">{o.dueAt ? <SlaL o={{ sla: new Date(o.dueAt).getTime() }} /> : '—'}</Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>Nothing waiting at this station</Empty>}
        </Card>

        <Card title="Crew" scroll>
          <div className="flex flex-col gap-2">
            {R.length ? R.map((r) => {
              const [st, tone] = crewSt(r, data.rule)
              return (
                <button key={r.code} onClick={() => setChosen(r.code)} className={`rounded-lg border p-2.5 text-left ${cur === r.code ? 'border-ink bg-brand/10' : 'border-line bg-white hover:border-ink'}`}>
                  <div className="flex items-center justify-between gap-2"><b>{r.name}</b><Badge tone={tone ?? ST_TONE[st]}>{st}</Badge></div>
                  <small className="block text-muted">{r.shift || '—'} · {r.code}</small>
                  <small className="block">{plural(r.out, 'active job')} · {r.today} drops today</small>
                </button>
              )
            }) : <Empty>No riders at this station</Empty>}
          </div>
          <h3 className="mb-2 mt-4 font-display text-lg font-bold">Vehicles</h3>
          <div className="flex flex-col gap-2">
            {!R.some((r) => r.vehicle) && !data.vans.length && <Empty>No vehicles at this station</Empty>}
            {[...R.filter((r) => r.vehicle).map((r) => [{ ...r.vehicle, cap: r.cap }, r]), ...data.vans.map((v) => [v, null])].map(([v, r]) => {
              const used = r ? r.used : 0
              const u = v.cap ? Math.round((used / v.cap) * 100) : 0
              return (
                <div key={`${v.id}|${r ? r.code : ''}`} className="rounded-lg border border-line p-2.5 text-[13.5px]">
                  <div className="flex items-center justify-between gap-2"><b className="font-mono">{v.id}</b><Badge tone={v.st === 'active' ? 'g' : 'r'}>{v.st === 'active' ? 'Active' : v.st}</Badge></div>
                  <span className="text-muted">{v.t || '—'} · {r ? r.name : 'station pool, free'} · {used.toFixed(1)} of {v.cap ?? '—'} kg</span>
                  {v.cap ? <UBar u={u} /> : null}
                  {os.length > 0 && v.cap && (v.st !== 'active' ? <small className="text-muted">Not available</small> : used + add <= v.cap ? <small className="text-ok">Fits the selection</small> : <small className="text-accent">Over by {(used + add - v.cap).toFixed(1)} kg</small>)}
                </div>
              )
            })}
          </div>
        </Card>

        <Card title="Recommendation" sticky>
          {os.length ? (m?.err ? <p className="text-[14px] text-accent">{m.err}</p> : !m ? <p className="text-[14px] text-muted">Loading…</p> : (
            <>
              <p className="mb-2 text-[13.5px] text-muted">{plural(os.length, 'shipment')} · {add.toFixed(1)} kg</p>
              {need.length > 0 && <p className="mb-2 text-[13.5px] text-muted"><Badge tone="y">Needs dispatch approval</Badge> {need.join(' · ')}</p>}
              <div className="flex flex-col gap-2">
                {C.map((c) => (
                  <div key={c.code} className={`rounded-lg border p-2.5 text-[13.5px] ${c === best ? 'border-ok bg-[#e1f4ea]' : c.hard.length ? 'border-line opacity-70' : 'border-line'}`}>
                    <div className="flex items-center justify-between gap-2"><span><b className="text-[15px]">{c.r}</b>{c === best && <> <Badge tone="g">Recommended</Badge></>}</span><b className="font-display text-2xl">{c.hard.length ? '—' : c.score}</b></div>
                    <small className="block"><span className="font-mono">{c.v || '—'}</span></small>
                    <small className="block text-muted">{c.eta ? `ETA ${fT(c.eta).split(', ').pop()} · +${c.km.toFixed(1)} km · est. cost ${inr(c.cost)}` : 'ETA — · distance needs the delivery location'}{c.late ? <> · <span className="text-accent">{c.late} late</span></> : ''}</small>
                    {c.hard.length > 0 && <small className="block text-accent">Blocked: {c.hard.join('; ')}</small>}
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {!readOnly && !c.hard.length && (c === best
                        ? <Button small variant="primary" onClick={() => send(c)}>{need.length ? 'Send for approval' : 'Dispatch'}</Button>
                        : <Button small onClick={() => { setOvr(c); setF({ why: '', sup: data.supervisors[0] || '' }); setOErr('') }}>Override and assign</Button>)}
                      <Button small onClick={() => setChosen(c.code)}>Show route</Button>
                    </div>
                  </div>
                ))}
              </div>
              {!best && <p className="mt-2 text-[13.5px] text-accent">No rider meets every rule. A supervisor can override soft rules; hard constraints cannot be overridden.</p>}
            </>
          )) : <p className="text-[14px] text-muted">Select shipments in the queue, or pick a batch below, to see the best crew match.</p>}
          <h3 className="mb-2 mt-4 font-display text-lg font-bold">Route map</h3>
          <svg viewBox="0 0 300 300" className="w-full rounded-lg border border-line bg-panel" role="img" aria-label="Dispatch map">
            {[40, 80, 120].map((r) => <circle key={r} cx="150" cy="150" r={r} fill="none" stroke="#e5e2d8" strokeDasharray="2 4" />)}
            {route.length > 0 && <polyline points={[[0, 0], ...route, [0, 0]].map((xy) => P(xy).join(',')).join(' ')} fill="none" stroke="#1f4fd1" strokeWidth="2.5" strokeDasharray="6 4" />}
            {un.filter((o) => o.xy && !sel.includes(o.orderId)).map((o) => { const [x, y] = P(o.xy); return <circle key={o.orderId} cx={x} cy={y} r="5" fill="#9aa3b2"><title>{`${o.awb || o.orderId} waiting`}</title></circle> })}
            {mineXY.map((xy, i) => { const [x, y] = P(xy); return <circle key={i} cx={x} cy={y} r="7" fill="#1f4fd1"><title>{`On ${curR?.name}'s run`}</title></circle> })}
            {os.filter((o) => o.xy).map((o) => { const [x, y] = P(o.xy); return <circle key={o.orderId} cx={x} cy={y} r="9" fill="#FFCC00" stroke="#111" strokeWidth="2"><title>{`${o.awb || o.orderId} selected`}</title></circle> })}
            <rect x="141" y="141" width="18" height="18" rx="4" fill="#111" stroke="#FFCC00" strokeWidth="2.5" />
          </svg>
          <p className="mt-2 text-[12.5px] text-muted">
            <i className="mr-1 inline-block size-3 rounded-full bg-brand align-middle" />Selected{' '}
            <i className="mr-1 inline-block size-3 rounded-full bg-[#1f4fd1] align-middle" />{curR ? `${curR.name}’s stops` : 'Rider stops'}{' '}
            <i className="mr-1 inline-block size-3 rounded-full bg-[#9aa3b2] align-middle" />Waiting{' '}
            <i className="mr-1 inline-block size-3 bg-ink align-middle" />Station
          </p>
          {noGeo && <p className="mt-1 text-[12.5px] text-muted">Shipments without a delivery location are not on the map.</p>}
        </Card>
      </div>

      <Card title="Batch planner">
        <p className="mb-2 text-[13.5px] text-muted">Shipments grouped by PIN code. Compatible crew can take the whole batch without breaking a hard constraint.</p>
        {pins.length ? (
          <Table cols={['PIN code', 'Shipments#', 'Weight#', 'COD#', 'Urgency', 'Compatible crew', '']}>
            {pins.map((b) => (
              <tr key={b.pin}>
                <Td className="font-mono">{b.pin}</Td><Td num>{b.n}</Td><Td num>{b.wt.toFixed(1)} kg</Td><Td num>{inr(b.cod)}</Td>
                <Td>{b.urgency.map(([u, n]) => `${n} ${u.toLowerCase()}`).join(', ')}</Td>
                <Td>{b.crew.length ? b.crew.join(', ') : <span className="text-accent">None — split the batch</span>}</Td>
                <Td>{!readOnly && <Button small onClick={() => { setSel(b.orderIds); setChosen('') }}>Select batch</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No unassigned shipments</Empty>}
      </Card>

      <Card title="Manual overrides">
        <p className="mb-2 text-[13.5px] text-muted">Every override is kept in the audit log with the reason and the supervisor who authorised it.</p>
        {data.overrides.length ? (
          <Table cols={['Time', 'Shipments', 'Recommended', 'Assigned to', 'Reason', 'Authorised by']}>
            {data.overrides.map((x, i) => (
              <tr key={x.at + i}>
                <Td className="whitespace-nowrap">{fT(x.at)}</Td><Td num>{x.n}</Td><Td>{x.rec || 'None'}</Td><Td><b>{x.r}</b></Td><Td>{x.why}</Td>
                <Td>{x.sup}<br /><small className="text-muted">{x.by}</small></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No overrides at this station</Empty>}
      </Card>

      {ovr && (
        <Modal title={`Override: assign to ${ovr.r}`} onClose={() => setOvr(null)} footer={<><Button onClick={() => setOvr(null)}>Cancel</Button><Button variant="primary" onClick={ovrGo}>Authorise and assign</Button></>}>
          <p className="mb-3 text-[14px] text-muted">{plural(os.length, 'shipment')} · match score {ovr.score}</p>
          <Field label="Reason"><select className={inputCls} value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })}><option value="">Select</option>{data.reasons.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Authorising supervisor">
            {data.supervisors.length
              ? <select className={inputCls} value={f.sup} onChange={(e) => setF({ ...f, sup: e.target.value })}>{data.supervisors.map((x) => <option key={x}>{x}</option>)}</select>
              : <p className="text-[14px] text-accent">No supervisor at this station. Add one in Crew management.</p>}
          </Field>
          <p className="text-[13px] text-muted">Hard constraints such as vehicle capacity and skills cannot be overridden.</p>
          {oErr && <p className="mt-2 text-[14px] font-semibold text-accent">{oErr}</p>}
        </Modal>
      )}
    </>
  )
}
