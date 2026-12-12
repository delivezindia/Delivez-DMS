import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { CFG } from '@/data/admin.js'
import { MFS, bagOf, dest, fo, gm, mfDest, tripOrders } from '@/data/hub.js'
import { NETWORK } from '@/data/network.js'
import { UI_STATE, bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Grid, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, fT, inr, plural } from '@/utils/format.js'
import { log } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { Segment, Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { CARR, CBK, CSTK, RA_UI, VOIDED, book, cbBags, quote } from './services/resource.js'
import { KV, Pipeline, useRA } from './components/parts.jsx'

const VOID = ['Label damaged', 'Order cancelled', 'Wrong service', 'Duplicate AWB']

export default function CarrierBooking({ readOnly }) {
  const { T, orders, cityOK } = useRA()
  const { user } = useAuth()
  const toast = useToast()
  const [mf, setMf] = useState(null)
  const [vd, setVd] = useState(null)
  const [why, setWhy] = useState(VOID[0])
  const who = user?.roleLabel ?? 'Ops user'
  const B = cbBags(cityOK)
  const sel = RA_UI.cbs.filter((id) => B.some((m) => m.id === id))
  const ms = sel.map((id) => MFS.find((m) => m.id === id))
  const Q = ms.length ? CARR.map((c) => quote(c, ms)).sort((a, b) => a.hard.length - b.hard.length || a.cost - b.cost) : []
  const tab = RA_UI.cbt
  const setTab = (v) => { RA_UI.cbt = v; bump() }

  const doBook = (q) => {
    if (q.hard.length) return toast(q.hard[0], true)
    const b = book(q.c, ms, who)
    RA_UI.cbs = []
    RA_UI.cbt = 'list'
    bump()
    toast(`${b.id} booked with ${q.c.n}: AWB ${b.mawb}`)
  }
  const setSt = (b, st, ost, note, loc) => {
    b.st = st
    b[st === 'Handed over' ? 'ht' : 'dt'] = Date.now()
    b.bags.map((id) => MFS.find((m) => m.id === id)).forEach((m) => (m.st = st === 'Handed over' ? 'In transit' : 'Received'))
    b.hawb.map(fo).filter(Boolean).forEach((o) => { o.st = ost; log(o, loc(o), note) })
    bump()
  }

  let body
  if (tab === 'list')
    body = (
      <Card title="Carrier bookings">
        {CBK.length ? (
          <Table cols={['Booking', 'Carrier', 'Carrier AWB', 'Bags#', 'Shipments#', 'Chargeable#', 'Cost#', 'ETA', 'Status', '']}>
            {CBK.slice().reverse().map((b) => (
              <tr key={b.id}>
                <Td className="font-mono">{b.id}</Td><Td>{b.cn}<br /><small>{b.m}</small></Td><Td className="font-mono">{b.mawb}</Td><Td num>{b.bags.length}</Td><Td num>{b.hawb.length}</Td><Td num>{b.ch} kg</Td><Td num>{inr(b.cost)}</Td><Td>{fT(b.eta)}</Td>
                <Td><Badge tone={b.st === 'Delivered to hub' ? 'g' : b.st === 'Cancelled' ? 'n' : 'y'}>{b.st}</Badge></Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!readOnly && b.st === 'Booked' && (
                      <>
                        <Button small variant="primary" onClick={() => { setSt(b, 'Handed over', 'LH', `Handed to ${b.cn} on AWB ${b.mawb}`, (o) => FCS[o.fc].name); toast(`${b.id} handed to ${b.cn}`) }}>Hand over</Button>
                        <LinkBtn onClick={() => { b.bags.map((id) => MFS.find((m) => m.id === id)).forEach((m) => { delete m.cb; m.st = 'Closed' }); b.st = 'Cancelled'; bump(); toast(`${b.id} cancelled; bags back in the queue`) }}>Cancel</LinkBtn>
                      </>
                    )}
                    {!readOnly && b.st === 'Handed over' && <Button small onClick={() => { setSt(b, 'Delivered to hub', 'INB', `Delivered by ${b.cn} (AWB ${b.mawb}) · inbound due`, () => dest(b.to)); toast(`${b.id} received at ${dest(b.to)}`) }}>Delivered to hub</Button>}
                    <LinkBtn onClick={() => setMf(b)}>Manifest</LinkBtn>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No carrier bookings yet</Empty>}
      </Card>
    )
  else if (tab === 'awb') {
    const R = orders.filter((o) => o.st === 'RTD' && o.awb && !o.mf)
    body = (
      <>
        <Grid>
          <Card title="Delivez AWB series">
            <KV rows={[['Prefix', <span className="font-mono">{CFG.awb || 'DZ'}</span>], ['Last issued', <span className="font-mono">{CFG.awb || 'DZ'}{UI_STATE.seq.awb}</span>], ['Issued today', orders.filter((o) => o.awb && o.ev.some((e) => /AWB .* generated/.test(e.note) && e.t >= new Date().setHours(0, 0, 0, 0))).length], ['Format', 'Prefix + running number + check digit (mod 7)']]} />
          </Card>
          <Card title="Carrier AWB stock">
            <Sub>Request more stock when fewer than 100 numbers remain.</Sub>
            <Table cols={['Carrier', 'Series from', 'Used#', 'Remaining#', '']}>
              {CARR.map((c) => {
                const s = CSTK[c.k]
                const rem = s.size - s.used
                return <tr key={c.k} className={rem < 100 ? '[&>td]:bg-[#fde8ea]' : ''}><Td>{c.n}</Td><Td className="font-mono">{c.px}{s.from}</Td><Td num>{s.used}</Td><Td num className={rem < 100 ? 'text-accent' : ''}>{rem}</Td><Td>{!readOnly && rem < 100 && <Button small onClick={() => { s.size += 500; bump(); toast('500 more numbers allocated') }}>Request stock</Button>}</Td></tr>
              })}
            </Table>
          </Card>
        </Grid>
        <Card title="AWBs issued but not yet bagged">
          <Sub>Voiding returns the order to intake; the number is never reused.</Sub>
          {R.length ? (
            <Table cols={['AWB', 'Shipment', 'Issued', 'Destination', '']}>
              {R.map((o) => <tr key={o.id}><Td className="font-mono">{o.awb}</Td><Td><AwbLink o={o} /></Td><Td>{fT(o.ev.find((e) => e.s === 'RTD')?.t || o.created)}</Td><Td>{dest(mfDest(o))}</Td><Td><Link to="/delivery-management/labels-and-documents" className="font-semibold text-info hover:underline">Reprint label</Link>{!readOnly && <> · <LinkBtn onClick={() => { setWhy(VOID[0]); setVd(o) }}>Void</LinkBtn></>}</Td></tr>)}
            </Table>
          ) : <Empty>Every issued AWB is bagged</Empty>}
        </Card>
      </>
    )
  } else if (tab === 'mf') {
    const inS = new Set(orders.map((o) => o.id))
    const TR = NETWORK.trips.filter((t) => (t.mfs || []).some((id) => gm(id)?.ids.some((x) => inS.has(x))))
    const M = [...TR.filter((t) => t.st !== 'Arrived').map((t) => ({ id: t.id, k: 'Own line-haul', to: dest(t.to), n: t.mfs.length, s: tripOrders(t).length, st: t.st, own: true })), ...CBK.filter((b) => b.st !== 'Cancelled').map((b) => ({ id: b.id, k: b.cn, to: dest(b.to), n: b.bags.length, s: b.hawb.length, st: b.st, b }))]
    body = (
      <Card title="Manifests">
        <Sub>Own line-haul manifests open in the trip manifest workspace.</Sub>
        {M.length ? (
          <Table cols={['Manifest', 'Carrier', 'Destination', 'Bags#', 'Shipments#', 'Status', '']}>
            {M.map((m) => <tr key={m.id}><Td className="font-mono">{m.id}</Td><Td>{m.k}</Td><Td>{m.to}</Td><Td num>{m.n}</Td><Td num>{m.s}</Td><Td>{m.st}</Td><Td>{m.own ? <Link to={`/hub-operations/trip-manifest?trip=${m.id}`} className="font-semibold text-info hover:underline">Open</Link> : <LinkBtn onClick={() => setMf(m.b)}>Open</LinkBtn>}</Td></tr>)}
          </Table>
        ) : <Empty>No open manifests</Empty>}
      </Card>
    )
  } else
    body = (
      <Grid cols="g21">
        <Card title="Sealed bags for other cities">
          <Sub>Select bags to compare carriers.</Sub>
          {B.length ? (
            <Table cols={['', 'Bag', 'From', 'To', 'Shipments#', 'Weight#']}>
              {B.map((m) => <tr key={m.id}><Td><input type="checkbox" className="size-4 accent-ink" aria-label={`Select ${bagOf(m)}`} checked={sel.includes(m.id)} onChange={(e) => { RA_UI.cbs = e.target.checked ? [...sel, m.id] : sel.filter((x) => x !== m.id); bump() }} /></Td><Td className="font-mono">{bagOf(m)}</Td><Td>{FCS[m.fc].name}</Td><Td>{dest(m.to)}</Td><Td num>{m.ids.length}</Td><Td num>{m.wt} kg</Td></tr>)}
            </Table>
          ) : <Empty>No sealed line-haul bags waiting. Bags for delivery stations go on our own feeders.</Empty>}
        </Card>
        <Card title="Carrier quotes">
          {ms.length ? (
            <>
              <Table cols={['Carrier', 'Mode', 'Chargeable#', 'Cost#', 'Cut-off', 'Arrives', '']}>
                {Q.map((q, i) => <tr key={q.c.k} className={q.hard.length ? '[&>td]:bg-[#fde8ea]' : ''}><Td><b>{q.c.n}</b>{q.hard.length > 0 && <><br /><small className="text-accent">{q.hard[0]}</small></>}</Td><Td>{q.c.m}</Td><Td num>{q.ch} kg{q.c.air && q.vol > q.act && <><br /><small>volumetric</small></>}</Td><Td num>{inr(q.cost)}</Td><Td>{fT(q.cutT)}{q.late && <><br /><small>next day</small></>}</Td><Td>{fD(q.eta)}</Td><Td>{!readOnly && !q.hard.length && <Button small variant={i === 0 ? 'primary' : 'default'} onClick={() => doBook(q)}>Book</Button>}</Td></tr>)}
              </Table>
              <p className="mt-2 text-[13.5px] text-muted">{plural(ms.length, 'bag')} · {Q[0].act} kg actual · {Q[0].vol} kg volumetric. Air carriers charge the higher of the two.</p>
            </>
          ) : <p className="text-[13.5px] text-muted">Select one or more bags to see quotes.</p>}
        </Card>
      </Grid>
    )

  return (
    <>
      <PageHead title="AWB and carrier booking" sub="Send bags with partner carriers when it is faster or cheaper than our own line-haul. Each booking gets a carrier AWB, house AWBs for every shipment, and a carrier manifest." />
      <Pipeline T={T} cur="awb-carrier-booking" />
      <Segment value={tab} onChange={setTab} items={[['book', 'Book a carrier'], ['list', 'Bookings'], ['awb', 'AWB management'], ['mf', 'Manifest management']]} />
      {body}
      {mf && (
        <Modal title={`Carrier manifest · ${mf.id}`} onClose={() => setMf(null)} footer={<><Button onClick={() => window.print()}>Print</Button><Button variant="primary" onClick={() => setMf(null)}>Close</Button></>}>
          <KV rows={[['Carrier', `${mf.cn} · ${mf.m}`], ['Carrier AWB', <span className="font-mono">{mf.mawb}</span>], ['Destination', dest(mf.to)], ['Chargeable weight', `${mf.ch} kg`], ['Booked', `${fT(mf.t)} by ${mf.by}`]]} />
          <Table cols={['House AWB', 'Bag', 'Pieces#', 'Weight#']}>
            {mf.hawb.map(fo).filter(Boolean).map((o) => <tr key={o.id}><Td className="font-mono">{o.awb || o.id}</Td><Td className="font-mono">{bagOf(MFS.find((m) => m.id === o.mf) ?? { id: 'MF0' })}</Td><Td num>{o.pcs}</Td><Td num>{o.wt} kg</Td></tr>)}
          </Table>
        </Modal>
      )}
      {vd && (
        <Modal title={`Void AWB ${vd.awb}?`} onClose={() => setVd(null)} footer={<><Button variant="primary" onClick={() => { const old = vd.awb; VOIDED.push({ awb: old, o: vd.id, r: why, t: Date.now(), by: who }); vd.awb = ''; vd.st = 'NEW'; log(vd, FCS[vd.fc].name, `AWB ${old} voided: ${why}`); setVd(null); bump(); toast(`${old} voided; order back in intake`) }}>Void</Button><Button onClick={() => setVd(null)}>Cancel</Button></>}>
          <Field label="Reason"><select className={inputCls} value={why} onChange={(e) => setWhy(e.target.value)}>{VOID.map((v) => <option key={v}>{v}</option>)}</select></Field>
        </Modal>
      )}
    </>
  )
}
