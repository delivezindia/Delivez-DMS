// Bank deposits and hub cash custody on live data (api mode). Same screens and wording as the reference; cash comes
// from closed run sheets and counter pickups, finance verifies on the server (Backend src/dms/services/codCash.js).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cashApi, trackingApi } from '@/services/dmsApi.js'
import { lcAgo } from '@/pages/OrderToDelivery/CourierBags/components/parts.jsx'
import { Bar, RED } from './parts.jsx'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { once } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveLastMile.jsx'

const ago = (t) => lcAgo(new Date(t).getTime())
const ST = { submitted: ['Pending credit', 'y'], verified: ['Credited', 'g'], rejected: ['Rejected', 'r'] }

const useLoad = (fn, label) => {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const seq = useRef(0)
  const load = useCallback(async () => {
    const my = ++seq.current
    setErr('')
    try {
      const d = await fn()
      if (my === seq.current) setData(d)
    } catch (e) { if (my === seq.current) setErr(e.message || `Could not load ${label}`) }
  }, [fn, label])
  useEffect(() => { load() }, [load])
  return { data, err, load }
}

const listDeposits = () => cashApi.deposits({ status: 'all' })

export function LiveBankDeposits({ readOnly }) {
  const toast = useToast()
  const { data, err, load } = useLoad(listDeposits, 'deposits')
  const [ref, setRef] = useState({})
  const [rej, setRej] = useState(null) // { x, reason, err }
  const run = useRef(once()).current
  const D = data?.rows || []
  const call = (fn, msg) => run(async () => {
    try {
      const r = await fn()
      toast(typeof msg === 'function' ? msg(r) : msg)
      await load()
      return true
    } catch (e) { toast(e.message, true); return false }
  })
  const saveRef = (x) => {
    const v = (ref[x.depositNo] ?? '').trim()
    if (!v || v.toUpperCase() === x.slipRef) return
    if (!/^[A-Za-z0-9\-/]{4,60}$/.test(v)) return toast('Enter the UTR or slip no. (letters, digits, - and /)', true)
    call(() => cashApi.reference(x.depositNo, { slipRef: v }), 'Bank reference saved')
  }
  const reject = () => run(async () => {
    if (rej.reason.trim().length < 3) return setRej({ ...rej, err: 'Write why the deposit is rejected' })
    try {
      await cashApi.decide(rej.x.depositNo, { decision: 'reject', reason: rej.reason.trim() })
      toast(`${rej.x.depositNo} rejected · cash is back in Ready to deposit`, true)
      setRej(null)
      await load()
    } catch (e) { setRej((r) => r && { ...r, err: e.message }) }
  })

  return (
    <>
      <PageHead title={`${inr(data?.waiting || 0)} cash waiting to be banked`} sub="Cash handed in by riders at closed run sheets, batched per station into bank deposits." />
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <Card title="Ready to deposit">
        <Table empty cols={['Station', 'Run sheets', 'Cash#', '']}>
          {(data?.ready || []).map((g) => (
            <tr key={g.hub.id}>
              <Td>{g.hub.name}{g.hub.city ? `, ${g.hub.city}` : ''}</Td>
              <Td className="font-mono text-[13px]">{g.sources.map((s) => s.ref).join(', ')}</Td>
              <Td num>{inr(g.amount)}</Td>
              <Td>{!readOnly && <Button small variant="primary" onClick={() => call(() => cashApi.create({ hubId: g.hub.id }), (r) => `${r.depositNo} created`)}>Create deposit</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Deposits">
        <Table empty cols={['Slip', 'Station', 'Amount#', 'Bank', 'Created', 'Status', '']}>
          {D.map((x) => (
            <tr key={x.depositNo}>
              <Td className="font-mono">{x.depositNo}<br /><small className="font-sans text-muted">{x.items}</small></Td><Td>{x.hub?.name}</Td><Td num>{inr(x.amount)}</Td><Td>{x.bankName || (x.method === 'cms_pickup' ? 'CMS pickup' : 'Bank branch')}</Td><Td>{fT(x.createdAt)}</Td>
              <Td><Badge tone={ST[x.status][1]}>{ST[x.status][0]}</Badge>{x.status === 'rejected' && <><br /><small className="text-muted">{x.rejectReason}</small></>}</Td>
              <Td className="whitespace-nowrap">{x.status === 'submitted' && !readOnly && <><Button small disabled={!x.slipRef} onClick={() => call(() => cashApi.decide(x.depositNo, { decision: 'verify' }), `${x.depositNo} verified`)}>Mark credited</Button> <Button small onClick={() => setRej({ x, reason: '', err: '' })}>Reject</Button></>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Deposit evidence and verification">
        {D.length ? (
          <Table cols={['Slip', 'Amount#', 'Bank reference', 'Receipt', 'Verification']}>
            {D.filter((x) => x.status !== 'rejected').map((x) => (
              <tr key={x.depositNo}>
                <Td className="font-mono">{x.depositNo}</Td><Td num>{inr(x.amount)}</Td>
                <Td>{x.slipRef && (x.status !== 'submitted' || readOnly) ? <span className="font-mono">{x.slipRef}</span> : readOnly ? '—' : <input className={`${inputCls} min-h-9 w-40`} placeholder="UTR or slip no." maxLength={60} aria-label={`Bank reference for ${x.depositNo}`} value={ref[x.depositNo] ?? x.slipRef ?? ''} onChange={(e) => setRef({ ...ref, [x.depositNo]: e.target.value })} onBlur={() => saveRef(x)} />}</Td>
                <Td>{x.slipRef ? <span className="text-ok">Slip no. recorded</span> : <small className="text-muted">Add the bank reference</small>}</Td>
                <Td>{x.status === 'verified' ? <span className="text-ok">Verified by {x.verifiedByName || 'finance'}</span> : !readOnly && <Button small variant="primary" disabled={!x.slipRef} onClick={() => call(() => cashApi.decide(x.depositNo, { decision: 'verify' }), `${x.depositNo} verified`)}>Verify</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No deposits yet</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">A deposit needs the bank reference before finance verifies it. The person who created a deposit can't verify it.</p>
      </Card>
      {rej && (
        <Modal title={`Reject ${rej.x.depositNo}`} onClose={() => setRej(null)} footer={<><Button onClick={() => setRej(null)}>Cancel</Button><Button variant="red" onClick={reject}>Reject deposit</Button></>}>
          <p className="mb-3 text-[14.5px]">{inr(rej.x.amount)} · {rej.x.hub?.name}. The cash goes back to Ready to deposit.</p>
          <Field label="Reason"><input className={inputCls} maxLength={200} value={rej.reason} onChange={(e) => setRej({ ...rej, reason: e.target.value, err: '' })} autoFocus /></Field>
          {rej.err && <p className="mt-2 text-[14px] font-semibold text-accent">{rej.err}</p>}
        </Modal>
      )}
    </>
  )
}

const listHubCash = () => cashApi.hubs()

export function LiveHubCash() {
  const { data, err, load } = useLoad(listHubCash, 'hub cash')
  const rows = data?.rows || []
  return (
    <>
      <PageHead title="Hub cash custody" sub="Each station cashier’s opening balance, receipts from riders and deposits to the bank." />
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      {!data ? <Card><p className="text-[14.5px] text-muted">Loading…</p></Card> : !rows.length ? <Empty>No COD cash at any station yet</Empty> : rows.map((h) => (
        <Card key={h.hub.id} title={`${h.hub.name}${h.hub.city ? `, ${h.hub.city}` : ''}`}>
          <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[['Opening balance', h.opening], ['Receipts today', h.received], ['Deposits today', h.deposited], ['Closing balance', h.closing]].map(([l, v]) => <div key={l}><small className="text-muted">{l}</small><b className="block font-display text-2xl">{inr(v)}</b></div>)}
          </div>
          {h.receipts.length ? (
            <Table cols={['Run sheet', 'Rider', 'Counted#', 'Acknowledgement']}>
              {h.receipts.map((d) => (
                <tr key={d.ref}>
                  <Td className="font-mono">{d.ref}</Td><Td>{d.rider}</Td>
                  <Td num>{inr(d.counted)}{d.counted !== d.expected && <><br /><small className="text-accent">due {inr(d.expected)}</small></>}</Td>
                  <Td><span className="text-ok">Counted by {d.by || 'station'}</span><br /><small className="text-muted">{fT(d.at)}</small></Td>
                </tr>
              ))}
            </Table>
          ) : <p className="text-muted">No run sheets closed today.</p>}
        </Card>
      ))}
    </>
  )
}

/* Crew cash custody: cash with riders (open run sheets) and in station safes (not yet banked), against limits */
const listCrewCash = () => trackingApi.crewCash()

export function LiveCrewCash({ readOnly }) {
  const toast = useToast()
  const { data, err, load } = useLoad(listCrewCash, 'cash custody')
  const RL = data?.riderLimit || 25000
  const SL = data?.stationLimit || 200000
  const riders = (data?.riders || []).filter((x) => x.amount > 0)
  const safes = data?.stations || []
  const old = (t) => t && Date.now() - new Date(t).getTime() > 24 * 3600e3
  return (
    <>
      <PageHead title="Cash custody" sub="Cash held right now by each rider and each station, against limits, and how long it has been held." />
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <Card title="Crew cash ledger">
        <Table empty cols={['Employee', 'Hub', 'Collected#', 'Handed over#', 'Outstanding#']}>
          {(data?.ledger || []).map((x) => (
            <tr key={`${x.code}${x.hub.id}`}><Td><b>{x.name}</b></Td><Td>{x.hub.name}</Td><Td num>{inr(x.collected)}</Td><Td num>{inr(x.handedOver)}</Td>
              <Td num className={x.short > 0 ? 'text-accent' : ''}>{inr(x.outstanding)}{x.short > 0 && <><br /><small>short {inr(x.short)}</small></>}</Td></tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Cash is the employee’s custody until a hub cashier counts and acknowledges it.</p>
      </Card>
      <Kpis items={[
        { v: inr(riders.reduce((a, x) => a + x.amount, 0)), l: 'With riders' }, { v: inr(safes.reduce((a, x) => a + x.amount, 0)), l: 'In station safes' },
        { v: riders.filter((x) => x.amount > x.limit).length, l: 'Riders over limit', tone: 'r' }, { v: safes.filter((x) => x.amount > SL || (x.amount > 0 && old(x.oldest))).length, l: 'Stations to bank today', tone: 'r' },
      ]} />
      <Card title="Riders">
        <Table empty cols={['Rider', 'Station', 'Cash held#', 'Collections#', 'Held since', 'Limit', '']}>
          {riders.map((x) => (
            <tr key={x.runNo} className={x.amount > x.limit ? RED : ''}>
              <Td><b>{x.name}</b><br /><small className="font-mono text-muted">{x.runNo}</small></Td><Td>{x.hub.name}</Td><Td num>{inr(x.amount)}</Td><Td num>{x.collections}</Td><Td>{x.heldSince ? ago(x.heldSince) : '—'}</Td><Td><Bar p={(x.amount / x.limit) * 100} /></Td>
              <Td>{x.amount > x.limit && !readOnly && <Button small onClick={() => toast(`${x.name} asked to return and hand in cash`)}>Call back to hand in</Button>}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Rider limit {inr(RL)}, or the rider’s own COD limit when set. Above it, the rider is asked to return and hand in before more COD drops.</p>
      </Card>
      <Card title="Stations">
        <Table empty cols={['Station', 'Cash in safe#', 'Run sheets#', 'Oldest', 'Vault limit', '']}>
          {safes.map((x) => (
            <tr key={x.hub.id} className={x.amount > SL ? RED : ''}>
              <Td>{x.hub.name}{x.hub.city ? `, ${x.hub.city}` : ''}</Td><Td num>{inr(x.amount)}</Td><Td num>{x.sources}</Td><Td>{x.oldest ? ago(x.oldest) : '—'}</Td><Td><Bar p={(x.amount / SL) * 100} /></Td>
              <Td>{x.amount > 0 && <Link to="/cod-finance/bank-deposits" className="font-semibold text-info">Bank it</Link>}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Vault limit {inr(SL)}. Cash older than 24 hours must be banked.</p>
      </Card>
    </>
  )
}
