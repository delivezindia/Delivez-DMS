/* Live Courier Bags screens on the hub side: Bag receiving (Inbound receiving's bag seal scan), Bag transfer
   (WMS trip load scans and driver custody) and Bag inventory (Hub inventory's reusable bags) and De-bagging (open a received bag, scan it out). Text follows the samples. */
import { useCallback, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { bagApi } from '@/services/dmsApi.js'
import { Badge, Button, Card, Empty, Field, Kpis, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { HT, Sub, beep } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { HubPick, NoHub, Waiting, useHubBoard, useLoad } from '@/pages/OrderToDelivery/HubOperations/components/LiveYard.jsx'
import { fT, plural } from '@/utils/format.js'
import { useScanQueue } from '@/hooks/useScanQueue.js'
import { UBar, lcAgo } from './parts.jsx'

/* ───────── Bag receiving ───────── */
const getRecv = (hubId) => bagApi.receiving(hubId)
const RCV_SUB = 'Expected bags against bags received at the hub, with the seal read and verified on every bag.'

export function LiveBagReceiving({ readOnly }) {
  const toast = useToast()
  const { data, err, load, pick } = useHubBoard('dms_bag_rcv_hub', getRecv)
  const [busy, setBusy] = useState(false)
  if (!data) return <Waiting title="Bag receiving" err={err} load={load} />
  if (!data.hub) return <NoHub title="Bag receiving" sub={RCV_SUB} />
  const B = data.bags
  const read = async (b, raw) => {
    const v = raw.trim().toUpperCase()
    if (!v || b.scan || busy) return
    if (readOnly) return toast('Not allowed for this role', true)
    setBusy(true)
    try {
      const r = await bagApi.readSeal({ dispatchNo: b.trip, hubId: data.hub.id, bagNo: b.bag, seal: v })
      const ok = r.sealStatus === 'intact'
      beep(ok)
      toast(ok ? `${b.bag} received · seal verified` : `Seal mismatch on ${b.bag} · investigation opened`, !ok)
    } catch (e) {
      beep(false)
      toast(e.message || 'Could not save', true)
    }
    await load()
    setBusy(false)
  }

  return (
    <>
      <PageHead title="Bag receiving" sub={RCV_SUB} actions={<HubPick bare hubs={data.hubs} value={data.hub.id} onPick={pick} />} />
      <Kpis items={[
        { v: B.length, l: 'Expected' },
        { v: B.filter((b) => b.scan).length, l: 'Received' },
        { v: B.filter((b) => b.st === 'Arrived' && !b.scan).length, l: 'Arrived, not scanned' },
        { v: B.filter((b) => b.scan && !b.scan.ok).length, l: 'Seal mismatch', tone: 'r' },
      ]} />
      <Card title="Expected bags">
        <Sub>A seal that does not match the manifest opens a tamper investigation automatically.</Sub>
        {B.length ? (
          <HT cols={['Bag', 'Trip', 'Vehicle status', 'Expected seal', 'Seal read', '']}>
            {B.map((b) => (
              <tr key={b.trip + b.bag} className={b.scan && !b.scan.ok ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{b.bag}<br /><small className="font-sans">{plural(b.shipments, 'shipment')}</small></Td>
                <Td className="font-mono">{b.trip}</Td>
                <Td>{b.st === 'Arrived' ? `Arrived ${b.arr ? fT(b.arr) : '—'}` : `Dispatched ${b.dep ? fT(b.dep) : '—'}`}</Td>
                <Td className="font-mono">{b.seal || '—'}</Td>
                <Td>
                  {b.scan ? (!b.scan.ok ? <span className="font-semibold text-accent">Mismatch: {b.scan.read || 'no seal'}</span> : <span className="font-semibold text-ok">Verified</span>)
                    : b.receipt === 'open' ? readOnly ? <small>Awaiting seal scan</small> : (
                      <input aria-label={`Seal for ${b.bag}`} placeholder="Scan seal" disabled={busy} className="min-h-9 w-[150px] rounded-md border-[1.5px] border-line px-2" onKeyDown={(e) => e.key === 'Enter' && read(b, e.currentTarget.value)} />
                    ) : b.st === 'Arrived' && !b.receipt ? <Link to="/hub-operations/inbound-receiving" className="text-sm font-semibold text-info">Record arrival first</Link>
                      : b.receipt === 'closed' ? <small>Receiving closed</small> : <small>In transit</small>}
                </Td>
                <Td>{b.scan && b.receipt === 'open' && !readOnly && <Link to="/courier-bags/de-bagging" state={{ bag: b.bag }} className="font-semibold text-info">De-bag</Link>}</Td>
              </tr>
            ))}
          </HT>
        ) : <Empty>No bags expected at this hub. Choose a delivery station or gateway hub.</Empty>}
      </Card>
    </>
  )
}

/* ───────── Bag transfer ───────── */
const getTransfer = () => bagApi.transfer()

export function LiveBagTransfer() {
  const { data, err, load } = useLoad(getTransfer)
  if (!data) return <Waiting title="Bag transfer" err={err} load={load} />
  return (
    <>
      <PageHead title="Bag transfer" sub="Dispatch scan of every bag onto the vehicle, with the vehicle, driver and the custody handover." />
      <Card title="Bags on vehicles">
        <Sub>Dispatch scans and driver custody are captured in Hub Operations › Inbound and outbound scanning.</Sub>
        {data.trips ? (
          <HT cols={['Bag', 'Trip', 'Vehicle', 'Driver', 'Dispatch scan', 'Custody']}>
            {data.rows.map((r) => (
              <tr key={r.trip + r.bag}>
                <Td className="font-mono">{r.bag}<br /><small>seal {r.seal || '—'}</small></Td>
                <Td className="font-mono">{r.trip}<br /><small className="font-sans">{r.st}</small></Td>
                <Td className="font-mono"><small>{r.veh || '—'}</small><br /><small>{r.vt}</small></Td>
                <Td>{r.drv || '—'}<br /><small className="font-mono">{r.crew}</small></Td>
                <Td>{r.scanned ? <><span className="font-semibold text-ok">Scanned</span>{r.scanAt && <><br /><small>{fT(r.scanAt)}</small></>}</> : <span className="font-semibold text-[#b26b00]">Not scanned</span>}</Td>
                <Td>{r.custody ? <span className="font-semibold text-ok">Accepted by driver</span> : r.planned ? <Link to="/hub-operations/inbound-and-outbound-scanning" className="font-semibold text-info">Scan and hand over</Link> : r.dep ? `Departed ${fT(r.dep)}` : '—'}</Td>
              </tr>
            ))}
          </HT>
        ) : <Empty>No bags on vehicles</Empty>}
      </Card>
    </>
  )
}

/* ───────── Bag inventory ───────── */
const getInv = () => bagApi.inventory()

export function LiveBagInventory({ readOnly }) {
  const toast = useToast()
  const { data, err, load } = useLoad(getInv)
  const [busy, setBusy] = useState(false)
  if (!data) return <Waiting title="Bag inventory" err={err} load={load} />
  const rows = data.sites
  const send = async (r) => {
    setBusy(true)
    try { const x = await bagApi.sendEmpty(r.hubId); toast(`${x.sent} empty bags dispatched to ${x.name}`) } catch (e) { toast(e.message || 'Could not save', true) }
    setBusy(false)
    load()
  }
  return (
    <>
      <PageHead title="Bag inventory" sub="Reusable bags across the network: available, in use and damaged at each facility, against the stock each site needs." />
      <Kpis items={[
        { v: rows.reduce((a, r) => a + r.av, 0), l: 'Available' },
        { v: rows.reduce((a, r) => a + r.use, 0), l: 'In use' },
        { v: rows.reduce((a, r) => a + r.dmg, 0), l: 'Damaged', tone: 'r' },
        { v: rows.filter((r) => r.av < r.par * 0.5).length, l: 'Sites short', tone: 'r' },
      ]} />
      <Card title="By facility">
        <Sub>Empty bags go back on the next feeder or backhaul.</Sub>
        <HT cols={['Facility', 'Available', 'In use#', 'Damaged#', 'Target#', '']}>
          {rows.map((r) => {
            const short = r.av < r.par * 0.5
            return (
              <tr key={r.hubId} className={short ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td>{r.name}</Td>
                <Td className="min-w-[130px]"><UBar u={r.par ? Math.round((r.av / r.par) * 100) : 0} /><small>{r.av}</small></Td>
                <Td num>{r.use}</Td><Td num>{r.dmg}</Td><Td num>{r.par}</Td>
                <Td>{r.req ? <small>{r.req} empty bags on the way</small> : short && !readOnly && <Button small disabled={busy} onClick={() => send(r)}>Send {r.par - r.av} empty bags</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title="Bags in use">
        <HT cols={['Asset', 'Type', 'Bag', 'Location', 'Since']}>
          {data.inUse.map((b) => <tr key={b.bag}><Td className="font-mono">—</Td><Td>{b.type || '—'}</Td><Td className="font-mono">{b.bag}</Td><Td>{b.loc || '—'}</Td><Td>{fT(b.at)}</Td></tr>)}
        </HT>
      </Card>
    </>
  )
}

/* ───────── De-bagging ───────── */
// A bag is listed once its seal is read in Bag receiving; it leaves the list when every shipment has a record.
const getDebag = () => bagApi.debag()
const DBG_KEY = 'dms_debag_bag'

export function LiveDebagging({ readOnly }) {
  const loc = useLocation()
  const [cur, setCur] = useState(() => (!readOnly && (loc.state?.bag || sessionStorage.getItem(DBG_KEY))) || '')
  const go = (no) => { if (no) sessionStorage.setItem(DBG_KEY, no); else sessionStorage.removeItem(DBG_KEY); setCur(no) }
  return cur ? <DebagBag key={cur} no={cur} back={() => go('')} readOnly={readOnly} /> : <DebagList open={go} readOnly={readOnly} />
}

function DebagList({ open, readOnly }) {
  const { data, err, load } = useLoad(getDebag)
  if (!data) return <Waiting title="De-bagging" err={err} load={load} />
  const R = data.bags
  return (
    <>
      <PageHead title={`${R.length} bags to de-bag`} sub="Bags received at a hub or station: verify the seal, open, and reconcile expected against actual shipments." />
      <Card title="Waiting">
        <HT cols={['Bag', 'Arrived on', 'At', 'Seal', 'Shipments#', 'Age', '']}>
          {R.map((x) => {
            const bad = x.tripSealOk === false
            const arr = x.arr ? new Date(x.arr).getTime() : 0
            return (
              <tr key={x.trip + x.bag} className={bad ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{x.bag}</Td><Td className="font-mono">{x.trip}</Td><Td>{x.at || '—'}</Td>
                <Td>{bad ? <span className="font-semibold text-accent">Trip seal exception</span> : x.seal || '—'}</Td>
                <Td num>{x.shipments}</Td>
                <Td className={arr && Date.now() - arr > 4 * 3600e3 ? 'font-semibold text-accent' : ''}>{arr ? lcAgo(arr) : '—'}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => open(x.bag)}>De-bag</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}

function DebagBag({ no, back, readOnly }) {
  const toast = useToast()
  const ref = useRef(null)
  const get = useCallback(() => bagApi.debagGet(no), [no])
  const { data: m, err, load } = useLoad(get)
  const [seal, setSeal] = useState(null)
  const [extra, setExtra] = useState([])
  const [busy, setBusy] = useState(false)
  // the extras as the last queued scan left them (Complete waits for the queue, then reads this)
  const extraRef = useRef(extra)
  extraRef.current = extra
  const refocus = () => setTimeout(() => ref.current?.focus(), 0)
  // a scanner sends the next AWB at once: every scan is queued and runs in order, none dropped
  const scanQ = useScanQueue()
  scanQ.scan = async (v) => {
    try {
      const r = await bagApi.debagScan(no, v)
      beep(r.inBag)
      if (!r.inBag) setExtra((x) => (x.includes(v) ? x : [...x, v]))
      await load()
    } catch (e) {
      beep(false)
      if (e.status === 404) setExtra((x) => (x.includes(v) ? x : [...x, v]))
      else toast(e.message || 'Could not save', true)
    }
    refocus()
  }
  if (!m) return <><Waiting title={`De-bag ${no}`} err={err} load={load} />{err && <Button onClick={back}>Back</Button>}</>
  const S = seal ?? (m.read || '').toUpperCase()
  const found = (o) => o.state !== 'pending' && o.state !== 'missing'
  const n = m.shipments.filter(found).length
  const scan = (raw) => {
    const v = raw.trim().toUpperCase()
    if (v) scanQ.push(v)
  }
  const done = async () => {
    setBusy(true)
    try {
      await scanQ.idle()
      await new Promise((go) => setTimeout(go, 0)) // the last scan's render
      const r = await bagApi.debagDone(no, seal ?? '')
      const ok = !r.missing && !extraRef.current.length && r.sealOk
      toast(ok ? `${r.bag} de-bagged · all ${r.shipments} shipments found` : `${r.bag}: discrepancy · case opened`, !ok)
      setBusy(false)
      back()
    } catch (e) {
      toast(e.message || 'Could not save', true)
      setBusy(false)
    }
  }
  return (
    <>
      <PageHead title={`De-bag ${m.bag}`} sub="Check the seal, scan every shipment inside, then complete. Anything missing, extra or tampered opens an investigation." actions={<Button onClick={back}>Back</Button>} />
      <Card title="1. Seal check">
        <Field label={`Read seal on ${m.bag}`}><input className={inputCls} placeholder="Seal number" defaultValue={S} key={S} onBlur={(e) => setSeal(e.target.value.trim().toUpperCase())} onKeyDown={(e) => { if (e.key === 'Enter') setSeal(e.currentTarget.value.trim().toUpperCase()) }} /></Field>
        {S ? (S === (m.seal || '').toUpperCase() ? <p className="font-semibold text-ok">Seal matches manifest</p> : <p className="font-semibold text-accent">Tamper alert: expected {m.seal || '—'}</p>)
          : <p className="text-[13.5px] text-muted">Manifest seal: {m.seal || '—'}</p>}
      </Card>
      <Card title={`2. Scan shipments · ${n} of ${m.shipments.length}`}>
        {m.open ? (
          <Field label="Scan AWB"><input ref={ref} className={inputCls} autoComplete="off" placeholder="Scan, then Enter" disabled={readOnly} onKeyDown={(e) => { if (e.key === 'Enter') { scan(e.currentTarget.value); e.currentTarget.value = '' } }} /></Field>
        ) : <p className="mb-2 text-[13.5px] text-muted">Receiving for this trip is closed.</p>}
        <HT cols={['Shipment', 'Destination', 'Scan']}>
          {m.shipments.map((o) => (
            <tr key={o.orderId}>
              <Td><Link to={`/delivery-management/all-deliveries/${encodeURIComponent(o.orderId)}`} className="whitespace-nowrap font-mono text-[.88em] font-semibold text-info hover:underline">{o.awb || o.orderId}</Link></Td>
              <Td>{o.dest || '—'}</Td>
              <Td>{found(o) ? <Badge tone="g">Found</Badge> : o.state === 'missing' ? <Badge tone="r">Missing</Badge> : <Badge>Not yet</Badge>}</Td>
            </tr>
          ))}
          {extra.map((x) => <tr key={x} className="[&>td]:bg-[#fde8ea]"><Td className="font-mono">{x}</Td><Td colSpan={2} className="font-semibold text-accent">Not on this bag&apos;s manifest · misroute</Td></tr>)}
        </HT>
      </Card>
      {!readOnly && m.open && <Button variant="yellow" disabled={busy} onClick={done}>Complete de-bag</Button>}
    </>
  )
}
