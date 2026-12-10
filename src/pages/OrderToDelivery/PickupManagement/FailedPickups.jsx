import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { MERCHANT, PICKUPS, PKFR, addPickup, day0, dayLabel, nextPkId, nxOptions, nxParse, pkStat } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, PageHead, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { PickupBadge, usePickupDialogs, usePickups } from './components/parts.jsx'

const selCls = 'min-h-[42px] rounded-lg border-[1.5px] border-line bg-white px-2.5'

export default function FailedPickups({ readOnly }) {
  const { pickups } = usePickups()
  const toast = useToast()
  const { openFail, modal } = usePickupDialogs()
  const [showDone, setShowDone] = useState(false)
  const rows = pickups.filter((p) => pkStat(p) === 'Missed')
  const done = pickups.filter((p) => pkStat(p) === 'Rescheduled')
  const opts = nxOptions()

  const retry = (p) => {
    if (MERCHANT.hold[p.mer]) return toast(`${p.mer} is on hold. Release the merchant before booking a retry.`, true)
    // A next availability that has since ended falls back to the first one still open.
    const nx = opts.includes(p.nx) ? p.nx : opts[0]
    if (!nx) return toast('No open window to retry in. Choose a next availability first.', true)
    const { off, win } = nxParse(nx)
    // Retries are packed already (the merchant only needs to be there), so no new readiness check.
    const n = addPickup({ id: nextPkId(6000), mer: p.mer, stn: p.stn, addr: p.addr, slot: win, win, pk: p.pk, ap: true, ready: p.why !== 'Packages not packed' && p.why !== 'Merchant not ready', date: day0(off), cargo: p.cargo, wt: p.wt, retryOf: p.id })
    p.nx = nx
    p.retry = n.id
    bump()
    toast(`Retry ${n.id} booked for ${nx}`)
  }
  const escalate = (p) => {
    p.esc = { t: Date.now(), to: `account manager for ${p.mer}` }
    bump()
    toast(`Escalated to the ${p.mer} account manager`)
  }

  const card = (p) => {
    const retried = p.retry && PICKUPS.find((x) => x.id === p.retry)
    return (
      <Card key={p.id} title={`${p.id} · ${p.mer}`} action={<PickupBadge p={p} />}>
        <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">{STATIONS[p.stn].name} · {dayLabel(p.date)} {p.win} · {p.r || 'no crew'} · {plural(p.pk, 'package')}</p>
        {p.st === 'Assigned' ? (
          <>
            <p className="mb-2 text-sm">The pickup window has passed without a scan.</p>
            {!readOnly && <Button variant="red" small onClick={() => openFail(p)}>Record failure</Button>}
          </>
        ) : (
          <>
            <div className="mb-2 flex flex-wrap gap-3">
              <label className="flex flex-col gap-1 text-[13.5px] text-muted">
                Reason
                <select className={selCls} value={p.why || PKFR[0]} disabled={readOnly} onChange={(e) => { p.why = e.target.value; bump() }}>{PKFR.map((x) => <option key={x}>{x}</option>)}</select>
              </label>
              <label className="flex flex-col gap-1 text-[13.5px] text-muted">
                Next availability
                {p.retry ? (
                  <span className={`${selCls} flex items-center bg-panel-2 text-ink`}>{p.nx}</span>
                ) : (
                  <select className={selCls} value={opts.includes(p.nx) ? p.nx : opts[0]} disabled={readOnly} onChange={(e) => { p.nx = e.target.value; bump() }}>{opts.map((x) => <option key={x}>{x}</option>)}</select>
                )}
              </label>
            </div>
            <p className="text-[13.5px] text-muted">Evidence: {p.evd?.length ? p.evd.join(' · ') : 'None recorded'}</p>
            {p.retry && <p className="text-sm font-semibold text-ok">Retry booked as {p.retry}{retried ? ` · ${pkStat(retried).toLowerCase()}` : ''}</p>}
            {p.esc && <p className="text-sm font-semibold">Escalated to {p.esc.to} at {fT(p.esc.t)}</p>}
            {!readOnly && (!p.retry || !p.esc) && (
              <div className="mt-2 flex gap-2">
                {!p.retry && <Button small variant="primary" onClick={() => retry(p)}>Retry</Button>}
                {!p.esc && <Button small onClick={() => escalate(p)}>Escalate</Button>}
              </div>
            )}
          </>
        )}
      </Card>
    )
  }

  return (
    <>
      <PageHead
        title={plural(rows.length, 'missed pickup')}
        sub="Failed pickups and pickups whose window has passed. Record the reason and next availability, then retry or escalate to the merchant’s account manager."
      />
      {rows.length ? rows.map(card) : <Empty>No missed pickups</Empty>}
      {done.length > 0 && (
        <div className="mt-4">
          <Button small onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} {plural(done.length, 'retried pickup')}</Button>
          {showDone && <div className="mt-3">{done.map(card)}</div>}
        </div>
      )}
      {modal}
    </>
  )
}
