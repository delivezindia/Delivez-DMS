// Scheduled deliveries, Delivery slots and Address intelligence on live data (api mode). Same screens and wording
// as the reference; the rules (planned day and slot, capacity, blackouts, holds, address checks) live on the server
// (Backend src/dms/services/schedule.js).
import { useCallback, useEffect, useRef, useState } from 'react'
import { deliveryApi } from '@/services/dmsApi.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Meter, Modal, Note, PageHead, StatusBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, plural } from '@/utils/format.js'
import { once } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveLastMile.jsx'
import { CheckList } from './parts.jsx'

const ST = { received: 'DS', undelivered: 'DS', out_for_delivery: 'OFD', ndr: 'NDR', linehaul: 'LH', in_transit: 'LH' }
const ship = (o) => ({ id: o.orderId, awb: o.awb })
const dayMs = (d) => new Date(`${d}T00:00:00`).getTime()
const ymdLocal = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/* load once, reload on demand; an older answer never replaces a newer one */
function useLoad(fn) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const seq = useRef(0)
  const load = useCallback(() => {
    const my = ++seq.current
    setErr('')
    return fn().then((d) => my === seq.current && setData(d), (e) => my === seq.current && setErr(e.message || 'Could not load'))
  }, [fn])
  useEffect(() => { load() }, [load])
  return { data, err, load }
}
/* one action at a time; the server's message is the toast */
function useRun(load, toast) {
  const run = useRef(once()).current
  return (fn, after) => run(async () => {
    try {
      const r = await fn()
      after?.(r)
      await load()
      return r
    } catch (e) {
      toast(e.message || 'Could not save', true)
      if (e.status === 409 || e.status === 404) load()
    }
  })
}
const Failed = ({ head, err, load }) => <>{head}<Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card></>
const Loading = ({ head }) => <>{head}<Card><p className="text-[14.5px] text-muted">Loading…</p></Card></>

/* ── Scheduled deliveries ─────────────────────────────────────────────────────── */

export function LiveScheduledDeliveries({ readOnly }) {
  const toast = useToast()
  const { data, err, load } = useLoad(deliveryApi.scheduled)
  const run = useRun(load, toast)
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({ slot: '', day: 0 })
  const sub = 'Customer-chosen slots, B2B appointments and re-attempts booked after a failed delivery, grouped by date and slot.'
  if (err && !data) return <Failed head={<PageHead title="Scheduled deliveries" sub={sub} />} err={err} load={load} />
  if (!data) return <Loading head={<PageHead title="Scheduled deliveries" sub={sub} />} />

  const L = data.rows
  const SLOTS = data.slots
  const groups = {}
  L.forEach((o) => (groups[`${fD(dayMs(o.day))} · ${o.slot || 'Any time'}`] ??= []).push(o))
  // the shipment's station's own extra slots are offered too
  const slotsFor = (o) => [...SLOTS, ...((data.extra || []).find((x) => x.hub?.id === o?.hub?.id)?.slots || []).filter((x) => !SLOTS.includes(x))]
  const open = (o) => { const L2 = slotsFor(o); setF({ slot: L2.includes(o.slot) ? o.slot : L2[0], day: 0 }); setDlg(o) }
  const save = () => run(() => deliveryApi.reschedule(dlg.orderId, { slot: f.slot, day: f.day }), () => { setDlg(null); toast('Rescheduled') })

  return (
    <>
      <PageHead title={`${L.length} scheduled deliveries`} sub={sub} />
      {L.length ? (
        Object.entries(groups).map(([g, os]) => (
          <Card key={g} title={g}>
            <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">{plural(os.length, 'shipment')}</p>
            <Table cols={['Shipment', 'Customer', 'Service', 'Station', 'Status', '']}>
              {os.map((o) => (
                <tr key={o.orderId}>
                  <Td className="w-[18%]"><AwbLink o={ship(o)} /></Td>
                  <Td className="w-[24%]">{o.customer}<br /><small className="text-muted">{o.phoneMasked}</small></Td>
                  <Td className="w-[18%]">{o.service}</Td>
                  <Td className="w-[20%]">{o.hub?.name}</Td>
                  <Td className="w-[12%]"><StatusBadge st={ST[o.stage] || o.stage} /></Td>
                  <Td className="text-right">{!readOnly && !['out_for_delivery', 'ndr'].includes(o.stage) && <Button small onClick={() => open(o)}>Reschedule</Button>}</Td>
                </tr>
              ))}
            </Table>
          </Card>
        ))
      ) : (
        <Empty>No scheduled deliveries in this scope</Empty>
      )}
      {dlg && (
        <Modal title={`Reschedule ${dlg.awb || dlg.orderId}`} onClose={() => setDlg(null)} footer={<Button variant="primary" onClick={save}>Save</Button>}>
          <Field label="New slot">
            <select className={inputCls} value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}>{slotsFor(dlg).map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          <Field label="Day">
            <select className={inputCls} value={f.day} onChange={(e) => setF({ ...f, day: +e.target.value })}>{data.days.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
          </Field>
        </Modal>
      )}
    </>
  )
}

/* ── Delivery slots ───────────────────────────────────────────────────────────── */

const NEW_SLOTS = ['07:00–10:00', '21:00–23:00', '12:00–14:00 (lunch)']

export function LiveSlotManagement({ readOnly }) {
  const toast = useToast()
  const [dayIdx, setDayIdx] = useState(0)
  const fetchDay = useCallback(() => deliveryApi.slots(dayIdx), [dayIdx])
  const { data, err, load } = useLoad(fetchDay)
  const run = useRun(load, toast)
  const [form, setForm] = useState({ stn: '', slot: NEW_SLOTS[0], bd: ymdLocal(Date.now() + 2 * 864e5), br: 'City marathon road closures' })

  // Checkout holds expire after 15 minutes: refresh while any are live.
  const anyHolds = (data?.holds || 0) > 0
  useEffect(() => {
    if (!anyHolds) return
    const id = setInterval(load, 30e3)
    return () => clearInterval(id)
  }, [anyHolds, load])

  const head = <PageHead title="Delivery slots" sub="Bookable time windows per station with capacity, bookings and checkout reservations. Close a slot or change its capacity." />
  if (err && !data) return <Failed head={head} err={err} load={load} />
  if (!data) return <Loading head={head} />
  const stations = data.stations
  if (!stations.length) return <>{head}<Empty>No delivery station in the current scope. Choose a city or a delivery station in the header.</Empty></>

  const stn = stations.some((s) => String(s.hub.id) === form.stn) ? Number(form.stn) : stations[0].hub.id // never act on a station outside the scope
  // msg '' = a quiet change (capacity, close / reopen, remove), as on the reference screen
  const act = (body, msg) => run(() => deliveryApi.slotAction(body), (r) => msg !== '' && toast(msg ?? r?.message ?? 'Saved'))

  return (
    <>
      {head}
      <Card title="Create, release and black out slots">
        <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">A blackout closes every slot at that station for the day; customers are offered the next open slot.</p>
        {!readOnly && (
          <>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-3">
              <Field label="Station">
                <select className={inputCls} value={stn} onChange={(e) => setForm({ ...form, stn: e.target.value })}>
                  {stations.map((s) => <option key={s.hub.id} value={s.hub.id}>{s.hub.name}</option>)}
                </select>
              </Field>
              <Field label="New slot">
                <select className={inputCls} value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>
                  {NEW_SLOTS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
            </div>
            <div className="mb-2 flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => act({ action: 'create', hubId: stn, slot: form.slot })}>Create slot</Button>
              <Button onClick={() => act({ action: 'release' })}>Release held reservations</Button>
            </div>
          </>
        )}
        <h3 className="mb-1.5 mt-3.5 font-display text-lg font-bold">Blackout periods</h3>
        <Table cols={['Station', 'Date', 'Reason', '']}>
          {data.blackouts.length ? (
            data.blackouts.map((b) => (
              <tr key={`${b.hub.id}|${b.date}`}>
                <Td>{b.hub.name}</Td>
                <Td>{fD(dayMs(b.date))}</Td>
                <Td>{b.reason}</Td>
                <Td>{!readOnly && <button className="font-semibold text-info" onClick={() => act({ action: 'unblackout', hubId: b.hub.id, date: b.date }, '')}>Remove</button>}</Td>
              </tr>
            ))
          ) : (
            <tr><td colSpan={4}><Empty>Nothing to show in this scope</Empty></td></tr>
          )}
        </Table>
        {!readOnly && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input type="date" aria-label="Blackout date" className={`${inputCls} max-w-[180px]`} value={form.bd} onChange={(e) => setForm({ ...form, bd: e.target.value })} />
            <input aria-label="Blackout reason" className={`${inputCls} max-w-[260px]`} value={form.br} onChange={(e) => setForm({ ...form, br: e.target.value })} />
            <Button small onClick={() => act({ action: 'blackout', hubId: stn, date: form.bd, reason: form.br }, 'Blackout added')}>Add blackout for selected station</Button>
          </div>
        )}
        {data.extra.length > 0 && <p className="mt-2 text-[13.5px] text-muted">Extra slots: {data.extra.map((x) => `${x.hub.name}: ${x.slots.join(', ')}`).join(' · ')}</p>}
      </Card>

      <div className="mb-4 flex gap-1 border-b-[1.5px] border-line">
        {[0, 1, 2].map((i) => (
          <button key={i} onClick={() => setDayIdx(i)} className={`-mb-[1.5px] border-b-[3px] px-3.5 py-2.5 font-semibold ${dayIdx === i ? 'border-brand' : 'border-transparent text-muted'}`}>
            {i === 0 ? 'Today' : fD(dayMs(data.days[i]))}
          </button>
        ))}
      </div>

      {stations.map((st) => (
        <Card key={st.hub.id} title={`${st.hub.name}${st.hub.city ? `, ${st.hub.city}` : ''}`}>
          <Table cols={['Slot', 'Booked', 'Capacity', 'Reserved at checkout#', 'Status', '']}>
            {st.slots.map((s) => {
              const u = s.booked + s.held
              const c = s.cap
              return (
                <tr key={s.slot}>
                  <Td className="w-[16%]"><b>{s.slot}</b></Td>
                  <Td className="w-[22%] min-w-[150px]"><Meter value={c ? Math.round((u / c) * 100) : 100} warn={s.full} /><small className="text-muted">{u} of {c}</small></Td>
                  <Td className="w-[18%]">
                    <div className="flex items-center gap-1.5">
                      {!readOnly && <Button small onClick={() => act({ action: 'capacity', hubId: st.hub.id, slot: s.slot, capacity: Math.max(0, c - 2) }, '')} aria-label="Less">−</Button>}
                      <b className="w-8 text-center">{c}</b>
                      {!readOnly && <Button small onClick={() => act({ action: 'capacity', hubId: st.hub.id, slot: s.slot, capacity: c + 2 }, '')} aria-label="More">+</Button>}
                    </div>
                  </Td>
                  <Td num className="w-[12%]">{s.held}</Td>
                  <Td className="w-[12%]">{s.past ? <Badge>Past</Badge> : s.closed ? <Badge tone="r">Closed</Badge> : s.full ? <Badge tone="r">Full</Badge> : <Badge tone="g">Open</Badge>}</Td>
                  <Td>
                    {!s.past && !readOnly && (
                      <div className="flex gap-1.5">
                        <Button small disabled={s.closed || s.full} onClick={() => act({ action: 'reserve', hubId: st.hub.id, slot: s.slot, day: dayIdx })}>Reserve</Button>
                        <Button small onClick={() => act({ action: s.closed ? 'reopen' : 'close', hubId: st.hub.id, slot: s.slot, day: dayIdx }, '')}>{s.closed ? 'Reopen' : 'Close'}</Button>
                      </div>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      ))}
      <Note>Checkout reservations hold a slot for 15 minutes while the customer pays in OMS.</Note>
    </>
  )
}

/* ── Address intelligence ─────────────────────────────────────────────────────── */

const none = (n) => <tr><td colSpan={n}><Empty>Nothing to show in this scope</Empty></td></tr>

export function LiveAddressIntelligence({ readOnly }) {
  const toast = useToast()
  const { data, err, load } = useLoad(deliveryApi.addresses)
  const run = useRun(load, toast)
  const [test, setTest] = useState('')
  const [tq, setTq] = useState(null)

  // the score of the typed address comes from the server (its live PIN list), a moment after typing stops
  useEffect(() => {
    if (!test.trim()) { setTq(null); return }
    let live = true
    const id = setTimeout(() => deliveryApi.checkAddress(test.slice(0, 300)).then((r) => live && setTq(r), () => live && setTq(null)), 300)
    return () => { live = false; clearTimeout(id) }
  }, [test])

  const head = <PageHead title="Address intelligence" sub="Validates and scores every open address, geocodes it, and flags duplicates before a rider wastes a trip." />
  if (err && !data) return <Failed head={head} err={err} load={load} />
  if (!data) return <Loading head={head} />
  const { kpis: k, attention: low, duplicates: D } = data

  const confirm = (o) => run(() => deliveryApi.confirmAddress(o.orderId), (r) => toast(r?.message || `${o.awb || o.orderId}: address confirmed`))
  const notDup = (g) => run(() => deliveryApi.notDuplicate(g.shipments.map((o) => o.orderId)))

  return (
    <>
      {head}
      <Kpis
        items={[
          { v: k.open, l: 'Open addresses' },
          { v: k.high, l: 'High confidence', tone: 'g' },
          { v: k.attention, l: 'Need attention', tone: k.attention ? 'r' : '' },
          { v: k.duplicates, l: 'Duplicate groups', tone: k.duplicates ? 'r' : '' },
        ]}
      />
      <Card title="Test an address">
        <label className="flex flex-col gap-1 text-[13.5px] text-muted">
          Address with PIN code
          <input className={inputCls} value={test} maxLength={300} onChange={(e) => setTest(e.target.value)} placeholder="e.g. 42, 5th Cross, Koramangala 5th Block 560034" />
        </label>
        {test && tq && (
          <>
            <CheckList items={tq.checks.map(([l, ok]) => [l, ok, ''])} />
            <p className="mt-1.5 text-sm"><b>Score {tq.score}/100</b> · {tq.conf}{tq.hub ? ` · ${tq.hub.name}` : ''}</p>
          </>
        )}
      </Card>
      <Card title="Needs attention">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Confirmation sends a WhatsApp location request; the reply updates the address and pins the location.</p>
        <Table cols={['Shipment', 'Address', 'Score', 'Geocode', 'Missing', '']}>
          {low.length
            ? low.map((o) => (
                <tr key={o.orderId}>
                  <Td><AwbLink o={ship(o)} /><br /><small className="text-muted">{o.customer}</small></Td>
                  <Td><small>{o.address}{o.pincode ? `, ${o.pincode}` : ''}</small></Td>
                  <Td><Badge tone={o.score >= 50 ? 'y' : 'r'}>{o.score}</Badge></Td>
                  <Td className="whitespace-nowrap"><small className="font-mono">{o.geo ? `${o.geo.lat}, ${o.geo.lng}` : '—'}</small><br /><small>{o.conf}</small></Td>
                  <Td><small>{o.missing.join(', ')}</small></Td>
                  <Td>{!readOnly && <Button small onClick={() => confirm(o)}>Confirm with customer</Button>}</Td>
                </tr>
              ))
            : none(6)}
        </Table>
      </Card>
      <Card title="Possible duplicates">
        <Table cols={['Pattern', 'Shipments', '']}>
          {D.length
            ? D.map((g) => (
                <tr key={`${g.pattern}|${g.shipments.map((o) => o.orderId).join(',')}`}>
                  <Td>{g.pattern}</Td>
                  <Td>{g.shipments.map((o) => <div key={o.orderId}><AwbLink o={ship(o)} /> <small>{o.customer} · {o.address}</small></div>)}</Td>
                  <Td>{!readOnly && <Button small onClick={() => notDup(g)}>Not a duplicate</Button>}</Td>
                </tr>
              ))
            : none(3)}
        </Table>
      </Card>
    </>
  )
}
