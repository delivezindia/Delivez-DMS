// Inbound receiving on live data (api mode): WMS vehicles reaching Delivez hubs.
// Same flow as the reference screen: vehicle first (trip seal), then its bags (bag seals), then shipments.
// Closing a trip marks what was not scanned as missing. Rules live on the server (Backend src/dms/services/hubReceiving.js).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { receivingApi } from '@/services/dmsApi.js'
import { stnBlocked } from '@/config/permissions.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useScanQueue } from '@/hooks/useScanQueue.js'
import { Badge, Button, Card, Field, Grid, LinkBtn, Modal, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { HT, Sub } from './parts.jsx'

const OPEN_MAX = 10 // open trips whose bags / shipments are listed
const norm = (s) => String(s || '').replace(/\s+/g, '').toUpperCase()
const keyOf = (t) => `${t.dispatchNo}@${t.hub.id}`

export default function LiveReceiving({ readOnly }) {
  const toast = useToast()
  const { user } = useAuth()
  // a trip still on the way is marked arrived here too (artifact: Arrive on every departed truck); not by station roles
  const canArrive = (t) => !readOnly && (t.wmsStatus === 'Arrived' || !stnBlocked(user?.role, 'arr'))
  const [data, setData] = useState(null) // { onWay, toReceive, receiving, counts, details: { key: detail } }
  const [err, setErr] = useState('')
  const [v, setV] = useState('')
  const [log, setLog] = useState([])
  const [arr, setArr] = useState(null) // { t, seal, warned, err }
  const [bag, setBag] = useState(null) // { t, b, seal, warned, err }
  const [dmg, setDmg] = useState(null) // { t, s, note, err }
  const [cls, setCls] = useState(null) // { t, pending, note, err }
  const busy = useRef(false)
  const seq = useRef(0)
  const scanQ = useScanQueue()

  const load = useCallback(async () => {
    const my = ++seq.current
    setErr('')
    try {
      const q = { pageSize: 50 }
      const [a, b, c] = await Promise.all([
        receivingApi.list({ ...q, view: 'on_the_way' }),
        receivingApi.list({ ...q, view: 'to_receive' }),
        receivingApi.list({ ...q, view: 'receiving' }),
      ])
      const open = c.rows.slice(0, OPEN_MAX)
      const ds = await Promise.all(open.map((t) => receivingApi.get(t.dispatchNo, t.hub.id).catch(() => null)))
      if (my !== seq.current) return
      const details = {}
      open.forEach((t, i) => { if (ds[i]) details[keyOf(t)] = ds[i] })
      setData({ onWay: a.rows, toReceive: b.rows, receiving: c.rows, counts: c.counts, inboundOrders: c.inboundOrders, details })
    } catch (e) {
      if (my === seq.current) setErr(e.message || 'Could not load inbound trips')
    }
  }, [])
  useEffect(() => { load() }, [load])

  const logIt = (ok, msg) => setLog((l) => [[ok, msg], ...l].slice(0, 8))
  // one action at a time (double clicks, scanner repeats)
  const run = async (fn) => {
    if (busy.current) return
    busy.current = true
    try { await fn() } finally { busy.current = false }
  }

  if (err) return (
    <>
      <PageHead title="Inbound receiving" />
      <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>
    </>
  )
  if (!data) return <><PageHead title="Inbound receiving" /><Card><p className="text-[14.5px] text-muted">Loading…</p></Card></>

  const trucks = [...data.toReceive, ...data.onWay]
  const open = data.receiving.map((t) => ({ t, d: data.details[keyOf(t)] })).filter((x) => x.d)
  const bags = open.flatMap(({ t, d }) => d.bags.filter((b) => !b.scan).map((b) => ({ t, d, b })))
  const inb = open.flatMap(({ t, d }) => d.shipments.filter((s) => s.state === 'pending').map((s) => ({ t, d, s })))
  // totals from the server (the tables below show the newest 50 of each)
  const due = inb.length + (data.inboundOrders || 0)
  const truckTotal = data.counts.to_receive + data.counts.on_the_way

  const receiveNow = async (t, s, condition = 'ok', note = '') => {
    try {
      const r = await receivingApi.shipment(t.dispatchNo, t.hub.id, { code: s.orderId, condition, note })
      const msg = r.foundLater ? `${r.orderId} found and received` : condition === 'damaged' ? `${r.orderId} received as damaged` : `${r.orderId} received`
      logIt(true, msg)
      toast(msg, condition === 'damaged')
      setDmg(null)
      await load()
    } catch (e) {
      setDmg((x) => x && { ...x, err: e.message })
      logIt(false, e.message)
      toast(e.message, true)
    }
  }
  const receive = (...a) => run(() => receiveNow(...a))

  const scanNow = async (raw) => {
    const c = norm(raw)
    if (!c) return
    const sameTrip = (t) => norm(t.dispatchNo) === c || norm(t.vehicleNo) === c
    const arrived = data.toReceive.find(sameTrip)
    if (arrived) {
      if (readOnly) return logIt(false, 'You can only view this menu.')
      return setArr({ t: arrived, seal: '', warned: false, err: '' })
    }
    const onWay = data.onWay.find(sameTrip)
    if (onWay) {
      if (!canArrive(onWay)) return logIt(false, readOnly ? 'You can only view this menu.' : `${onWay.dispatchNo} is still on the way: WMS has not marked it arrived.`)
      return setArr({ t: onWay, seal: '', warned: false, err: '' })
    }
    const openTrip = data.receiving.find(sameTrip)
    if (openTrip) return logIt(true, `${openTrip.dispatchNo} is being received: scan its bags, then shipments.`)
    const b = bags.find((x) => norm(x.b.bagNo) === c)
    if (b) return setBag({ t: b.t, b: b.b, seal: '', warned: false, err: '' })
    if (open.some(({ d }) => d.bags.some((x) => norm(x.bagNo) === c))) return logIt(false, `${raw.trim()} is already scanned.`)
    let hit = open.find(({ d }) => d.shipments.some((s) => norm(s.orderId) === c || norm(s.awb) === c))
    if (!hit) {
      // open trips whose bags / shipments are not listed (beyond OPEN_MAX, or not loaded): look there too
      for (const t of data.receiving.filter((x) => !data.details[keyOf(x)])) {
        const d = await receivingApi.get(t.dispatchNo, t.hub.id).catch(() => null)
        if (!d) continue
        const fb = d.bags.find((x) => norm(x.bagNo) === c)
        if (fb) return fb.scan ? logIt(false, `${raw.trim()} is already scanned.`) : setBag({ t, b: fb, seal: '', warned: false, err: '' })
        if (d.shipments.some((s) => norm(s.orderId) === c || norm(s.awb) === c)) { hit = { t, d }; break }
      }
    }
    if (!hit) {
      // a trip not in the tables (they show the newest 50): ask the server
      try {
        const q = { q: raw.trim(), pageSize: 5 }
        const [ta, tw] = await Promise.all([receivingApi.list({ ...q, view: 'to_receive' }), receivingApi.list({ ...q, view: 'on_the_way' })])
        const far = ta.rows.find(sameTrip)
        if (far) {
          if (readOnly) return logIt(false, 'You can only view this menu.')
          return setArr({ t: far, seal: '', warned: false, err: '' })
        }
        const farWay = tw.rows.find(sameTrip)
        if (farWay) {
          if (!canArrive(farWay)) return logIt(false, readOnly ? 'You can only view this menu.' : `${farWay.dispatchNo} is still on the way: WMS has not marked it arrived.`)
          return setArr({ t: farWay, seal: '', warned: false, err: '' })
        }
      } catch (e) {
        return logIt(false, e.message)
      }
    }
    const target = hit?.t || data.receiving[0]
    if (!target) return logIt(false, 'Vehicle first: scan the trip ID or vehicle number.')
    await receiveNow(target, { orderId: raw.trim() })
  }
  // a scanner sends the next code at once: queue every scan (none dropped, none run into the next one)
  scanQ.scan = scanNow
  scanQ.onError = (e) => logIt(false, e.message)
  const doScan = (raw) => {
    setV('')
    scanQ.push(raw)
  }

  const recordArrival = () => run(async () => {
    const s = arr.seal.trim().toUpperCase()
    if (!s) return setArr({ ...arr, err: 'Scan or type the seal number' })
    try {
      const r = await receivingApi.arrive(arr.t.dispatchNo, arr.t.hub.id, { seal: s, confirm: arr.warned })
      const msg = r.vehicleSealOk === false ? `${arr.t.dispatchNo} arrived with seal exception` : `${arr.t.dispatchNo} arrived, seal intact`
      setArr(null)
      logIt(r.vehicleSealOk !== false, msg)
      toast(msg, r.vehicleSealOk === false)
      await load()
    } catch (e) {
      if (e.status === 409 && e.data?.needsConfirm) return setArr((x) => ({ ...x, warned: true, err: e.message }))
      setArr((x) => ({ ...x, err: e.message }))
    }
  })

  const scanBag = () => run(async () => {
    const s = bag.seal.trim().toUpperCase()
    if (!s) return setBag({ ...bag, err: 'Scan or type the bag seal' })
    try {
      const r = await receivingApi.bag(bag.t.dispatchNo, bag.t.hub.id, { bagNo: bag.b.bagNo, seal: s, confirm: bag.warned })
      const ok = r.sealStatus === 'intact'
      const msg = ok ? `${r.bagNo} scanned, seal intact` : `${r.bagNo} scanned with seal exception`
      setBag(null)
      logIt(ok, msg)
      toast(msg, !ok)
      await load()
    } catch (e) {
      if (e.status === 409 && e.data?.needsConfirm) return setBag((x) => ({ ...x, warned: true, err: e.message }))
      setBag((x) => ({ ...x, err: e.message }))
    }
  })

  // the count of what is still unscanned comes fresh from the server; Close stays off until it is known
  const openClose = (t) => run(async () => {
    setCls({ t, pending: null, note: '', err: '' })
    try {
      const d = await receivingApi.get(t.dispatchNo, t.hub.id)
      setCls((x) => x && { ...x, pending: d.shipments.filter((s) => s.state === 'pending').length })
    } catch (e) {
      setCls((x) => x && { ...x, err: e.message || 'Could not load this trip' })
    }
  })

  const closeTrip = () => run(async () => {
    if (cls.pending == null) return
    try {
      const r = await receivingApi.close(cls.t.dispatchNo, cls.t.hub.id, { confirm: true, note: cls.note.trim() })
      const msg = r.counts.missing ? `${cls.t.dispatchNo} closed, ${r.counts.missing} missing` : `${cls.t.dispatchNo} closed, all received`
      setCls(null)
      logIt(!r.counts.missing, msg)
      toast(msg, r.counts.missing > 0)
      await load()
    } catch (e) {
      setCls((x) => ({ ...x, err: e.message }))
    }
  })

  return (
    <>
      <PageHead
        title={`${due} shipments due at stations, ${truckTotal} trucks inbound`}
        sub="Everything arriving: hub shuttles to stations, line-haul trucks to gateways and stock transfers to fulfilment centres."
        actions={<Link to="/lastmile-dispatch/manual-dispatch" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Open scanner</Link>}
      />
      <Card title="Arrival scans">
        <Sub>Vehicle arrival checks the trip seal, bag scans verify each bag seal, and shipment scans place parcels on sorting bays.</Sub>
        <label className="flex flex-col gap-1 text-[13.5px] text-muted">
          Scan a trip ID or vehicle number, a bag, or a shipment AWB
          <input className={`${inputCls} font-mono`} disabled={readOnly} autoComplete="off" placeholder="e.g. LH905 · KA 01 AB 1234 · BG3130 · DZ5020001652" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !readOnly && doScan(v)} aria-label="Arrival scan" />
        </label>
        <div className="mt-2 text-sm">
          {log.length ? log.map(([ok, m], i) => <div key={i} className={`border-b border-dashed border-line py-1 ${ok ? 'text-ok' : 'text-accent'}`}>{m}</div>) : <p className="text-[13.5px] text-muted">Vehicle first, then its bags, then shipments.</p>}
        </div>
      </Card>
      <Card title="Bags arrived, not yet scanned">
        <HT cols={['Bag', 'Trip', 'From', 'Seal', 'Shipments#', '']}>
          {bags.map(({ t, b }) => (
            <tr key={`${keyOf(t)}:${b.bagNo}`}><Td className="font-mono">{b.bagNo}</Td><Td className="font-mono">{t.dispatchNo}</Td><Td>{t.from}</Td><Td className="font-mono">{b.expectedSeal || '—'}</Td><Td num>{b.shipments}</Td><Td>{!readOnly && <Button small onClick={() => setBag({ t, b, seal: '', warned: false, err: '' })}>Scan bag</Button>}</Td></tr>
          ))}
        </HT>
      </Card>
      <Card title="Station inbound">
        <HT cols={['Shipment', 'Station', 'From', 'Since', '']}>
          {inb.map(({ t, s }) => (
            <tr key={`${keyOf(t)}:${s.orderId}`}>
              <Td><span className="font-mono">{s.orderId}</span>{s.awb && <div className="font-mono text-[12.5px] text-muted">{s.awb}</div>}</Td>
              <Td>{t.hub.name}</Td><Td>{t.from}</Td><Td>{t.arrivedAt ? fT(t.arrivedAt) : '—'}</Td>
              <Td>{!readOnly && <span className="flex flex-wrap gap-1.5"><Button small onClick={() => receive(t, s)}>Receive</Button><Button small onClick={() => setDmg({ t, s, note: '', err: '' })}>Damaged</Button></span>}</Td>
            </tr>
          ))}
        </HT>
      </Card>
      <Grid>
        <Card title="Trucks inbound">
          {truckTotal > trucks.length && <Sub>Showing the newest {trucks.length} of {truckTotal}. Scan a trip ID or vehicle number to find any other.</Sub>}
          <HT cols={['Trip', 'Lane', 'Vehicle', 'ETA', '']}>
            {trucks.map((t) => (
              <tr key={keyOf(t)}>
                <Td className="font-mono">{t.dispatchNo}</Td><Td>{t.from || 'Warehouse'} → {t.hub.name}</Td><Td className="font-mono">{t.vehicleNo || '—'}</Td>
                <Td>{t.wmsStatus === 'Arrived' ? <Badge tone="y">Arrived {t.arrivedAt ? fT(t.arrivedAt) : ''}</Badge> : <span className="text-muted">On the way{t.dispatchedAt ? ` · left ${fT(t.dispatchedAt)}` : ''}</span>}</Td>
                <Td>{canArrive(t) && <Button small variant="yellow" onClick={() => setArr({ t, seal: '', warned: false, err: '' })}>Arrive</Button>}</Td>
              </tr>
            ))}
          </HT>
        </Card>
        <Card title={`Receiving now${data.counts.done ? ` · ${data.counts.done} closed` : ''}`}>
          <HT cols={['Trip', 'Hub', 'Received', 'Damaged', '']}>
            {data.receiving.map((t) => {
              return (
                <tr key={keyOf(t)}>
                  <Td className="font-mono">{t.dispatchNo}</Td><Td>{t.hub.name}</Td>
                  <Td num>{t.receipt.received}/{t.receipt.expected}</Td><Td num>{t.receipt.damaged}</Td>
                  <Td>{!readOnly && <Button small onClick={() => openClose(t)}>Close</Button>}</Td>
                </tr>
              )
            })}
          </HT>
        </Card>
      </Grid>
      {arr && (
        <Modal title={`Arrival · ${arr.t.dispatchNo}`} onClose={() => setArr(null)} footer={<><Button onClick={() => setArr(null)}>Cancel</Button><Button variant="primary" onClick={recordArrival}>Record arrival</Button></>}>
          <p className="mb-3">{arr.t.vehicleNo || 'Vehicle'} from {arr.t.from || 'the warehouse'} with {plural(arr.t.bags, 'bag')}. Scan the vehicle seal before unloading.</p>
          <Field label={<>Seal scanned <ExpectedSeal t={arr.t} /></>}>
            <input className={`${inputCls} font-mono`} value={arr.seal} onChange={(e) => setArr({ ...arr, seal: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && recordArrival()} autoFocus aria-label="Seal scanned" />
          </Field>
          {arr.err && <p className="font-semibold text-accent">{arr.err}</p>}
        </Modal>
      )}
      {bag && (
        <Modal title={`Bag · ${bag.b.bagNo}`} onClose={() => setBag(null)} footer={<><Button onClick={() => setBag(null)}>Cancel</Button><Button variant="primary" onClick={scanBag}>Scan bag</Button></>}>
          <p className="mb-3">{plural(bag.b.shipments, 'shipment')} in this bag on {bag.t.dispatchNo}. Scan the bag seal before opening it.</p>
          <Field label={<>Seal scanned {bag.b.expectedSeal && <em className="not-italic text-muted">expected {bag.b.expectedSeal}</em>}</>}>
            <input className={`${inputCls} font-mono`} value={bag.seal} onChange={(e) => setBag({ ...bag, seal: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && scanBag()} autoFocus aria-label="Bag seal scanned" />
          </Field>
          {bag.err && <p className="font-semibold text-accent">{bag.err}</p>}
        </Modal>
      )}
      {dmg && (
        <Modal title={`Damaged · ${dmg.s.orderId}`} onClose={() => setDmg(null)} footer={<><Button onClick={() => setDmg(null)}>Cancel</Button><Button variant="primary" onClick={() => (dmg.note.trim().length < 3 ? setDmg({ ...dmg, err: 'Write what is damaged.' }) : receive(dmg.t, dmg.s, 'damaged', dmg.note.trim()))}>Receive as damaged</Button></>}>
          <Field label="What is damaged">
            <textarea className={`${inputCls} min-h-20`} maxLength={400} value={dmg.note} onChange={(e) => setDmg({ ...dmg, note: e.target.value, err: '' })} autoFocus aria-label="What is damaged" />
          </Field>
          {dmg.err && <p className="font-semibold text-accent">{dmg.err}</p>}
        </Modal>
      )}
      {cls && (
        <Modal title={`Close receiving · ${cls.t.dispatchNo}`} onClose={() => setCls(null)} footer={<><Button onClick={() => setCls(null)}>Cancel</Button><Button variant="primary" disabled={cls.pending == null} onClick={closeTrip}>Close receiving</Button></>}>
          <p className="mb-3">{cls.pending == null ? (cls.err ? '' : 'Loading…') : cls.pending ? `${plural(cls.pending, 'shipment')} not scanned. ${cls.pending === 1 ? 'It' : 'They'} will be marked missing and can still be received if found later.` : 'All shipments on this trip are scanned.'}</p>
          <Field label="Note (optional)">
            <input className={inputCls} maxLength={400} value={cls.note} onChange={(e) => setCls({ ...cls, note: e.target.value })} aria-label="Note" />
          </Field>
          {cls.err && <p className="font-semibold text-accent">{cls.err}</p>}
        </Modal>
      )}
    </>
  )
}

/* the vehicle seal WMS recorded at dispatch, shown as on the reference screen ("expected …") */
function ExpectedSeal({ t }) {
  const [s, setS] = useState(null)
  useEffect(() => {
    let on = true
    receivingApi.get(t.dispatchNo, t.hub.id).then((d) => on && setS(d.expectedVehicleSeal || ''), () => on && setS(''))
    return () => { on = false }
  }, [t.dispatchNo, t.hub.id])
  return s ? <em className="not-italic text-muted">expected {s}</em> : null
}
