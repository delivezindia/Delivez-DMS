import { STATIONS } from '@/config/scope.js'
import { PKFR, PKNX, addPickup, day0, nextPkId, nxParse, pkStat } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, PageHead, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { PickupBadge, usePickupDialogs, usePickups } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveFailedPickups } from './components/LivePickups.jsx'

const selCls = 'min-h-[42px] rounded-lg border-[1.5px] border-line bg-white px-2.5'

function SampleFailedPickups({ readOnly }) {
  const { pickups } = usePickups()
  const toast = useToast()
  const { openFail, modal } = usePickupDialogs()
  const rows = pickups.filter((p) => pkStat(p) === 'Missed')

  const retry = (p) => {
    const nx = p.nx || PKNX[2]
    const { off, win } = nxParse(nx)
    const n = addPickup({ id: nextPkId(6000), mer: p.mer, stn: p.stn, addr: p.addr, slot: win, win, pk: p.pk, ap: true, date: day0(off), cargo: p.cargo, wt: p.wt, retryOf: p.id })
    p.retry = n.id
    bump()
    toast(`Retry ${n.id} booked for ${nx}`)
  }
  const escalate = (p) => {
    p.esc = { t: Date.now(), to: `account manager for ${p.mer}` }
    bump()
    toast(`Escalated to the ${p.mer} account manager`)
  }

  return (
    <>
      <PageHead
        title={plural(rows.length, 'missed pickup')}
        sub="Failed pickups and pickups whose window has passed. Record the reason and next availability, then retry or escalate to the merchant’s account manager."
      />
      {rows.length ? (
        rows.map((p) => (
          <Card key={p.id}>
            <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-[19px] font-bold leading-tight"><span className="font-mono">{p.id}</span> · {p.mer}</h2>
                <p className="mt-0.5 text-[13.5px] text-muted">{STATIONS[p.stn].name} · {p.win} · {p.r || 'no crew'} · {plural(p.pk, 'package')}</p>
              </div>
              <PickupBadge p={p} />
            </div>
            {p.st === 'Assigned' ? (
              <>
                <p className="mb-2 text-[13.5px] text-muted">The pickup window has passed without a scan.</p>
                {!readOnly && <Button variant="primary" small onClick={() => openFail(p)}>Record failure</Button>}
              </>
            ) : (
              <>
                <div className="flex flex-wrap gap-3">
                  <label className="flex flex-col gap-1 text-[13.5px] text-muted">
                    Reason
                    <select className={selCls} value={p.why || PKFR[0]} disabled={readOnly} onChange={(e) => { p.why = e.target.value; bump() }}>{PKFR.map((x) => <option key={x}>{x}</option>)}</select>
                  </label>
                  <label className="flex flex-col gap-1 text-[13.5px] text-muted">
                    Next availability
                    <select className={selCls} value={p.nx || PKNX[2]} disabled={readOnly} onChange={(e) => { p.nx = e.target.value; bump() }}>{PKNX.map((x) => <option key={x}>{x}</option>)}</select>
                  </label>
                </div>
                <p className="mt-2 text-[13.5px] text-muted">Evidence: {p.evd?.length ? p.evd.join(' · ') : 'None recorded'}</p>
                {p.retry && <p className="text-sm font-semibold text-ok">Retry booked as {p.retry}</p>}
                {p.esc && <p className="text-[13.5px] text-muted">Escalated to {p.esc.to} at {fT(p.esc.t)}</p>}
                {!readOnly && (
                  <div className="mt-2 flex gap-2">
                    {!p.retry && <Button small variant="primary" onClick={() => retry(p)}>Retry</Button>}
                    {!p.esc && <Button small onClick={() => escalate(p)}>Escalate</Button>}
                  </div>
                )}
              </>
            )}
          </Card>
        ))
      ) : (
        <Empty>No missed pickups</Empty>
      )}
      {modal}
    </>
  )
}

// api mode: the same screen on the server's pickups
export default function FailedPickups(props) {
  return USE_API ? <LiveFailedPickups {...props} /> : <SampleFailedPickups {...props} />
}
