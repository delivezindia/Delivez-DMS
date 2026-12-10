import { useState } from 'react'
import { Link } from 'react-router-dom'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Chip, Empty, Kpis, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { ESC_WHO, SVSEL, SVX, act, ccOf, connMin, excursions, flSt, isLate, jobsOf, now, svCfg, svGate, svSteps, temps } from '../services/specialized.js'

const hm = (t) => new Date(t).toTimeString().slice(0, 5)

// Temperature sparkline: 0–12 °C axis with the in-range band.
export function Spark({ j, W = 600, H = 120 }) {
  const c = ccOf(j)
  const T = [...temps(j), ...c.sim].sort((a, b) => a[0] - b[0]).slice(-96)
  const y = (v) => H - 8 - (Math.max(0, Math.min(12, v)) / 12) * (H - 16)
  const x = (i) => (i / Math.max(1, T.length - 1)) * W
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg bg-[#16181c]" role="img" aria-label="Temperature history">
      <rect x="0" y={y(c.hi)} width={W} height={y(c.lo) - y(c.hi)} fill="rgba(67,209,143,.18)" />
      <polyline fill="none" stroke="#8ccdf0" strokeWidth="2" points={T.map(([, v], i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} />
      {T.map(([, v], i) => (v > c.hi || v < c.lo ? <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill="#ff6b6b" /> : null))}
      <text x="4" y={y(c.hi) - 4} fontSize="11" fill="#b9b9b2">{c.hi} °C</text>
      <text x="4" y={y(c.lo) + 12} fontSize="11" fill="#b9b9b2">{c.lo} °C</text>
    </svg>
  )
}

function CapPanel({ j, ci, cp, live, toast }) {
  const [ok, msg] = svGate(j, ci)
  const [scan, setScan] = useState('')
  const d = j.d
  const ro = !live
  let body = null
  if (cp.t === 'check')
    body = cp.items.map((it, i) => (
      <label key={it} className="flex items-center gap-2 py-0.5 text-[14px]"><input type="checkbox" className="size-4" disabled={ro} checked={(d.ck[ci] || []).includes(i)} onChange={(e) => act.check(j, ci, i, e.target.checked)} />{it}</label>
    ))
  else if (cp.t === 'fields')
    body = (
      <>
        {cp.fields.map(([k, l]) => (
          <label key={k} className="mb-1.5 flex flex-col gap-0.5 text-[13px] text-muted">{l}<input className={`${inputCls} min-h-9`} disabled={ro} value={d.f[ci]?.[k] ?? ''} onChange={(e) => act.field(j, ci, k, e.target.value)} /></label>
        ))}
        {live && <LinkBtn className="text-[13px]" onClick={() => act.fill(j, ci)}>Fill sample</LinkBtn>}
      </>
    )
  else if (cp.t === 'match')
    body = <label className="flex flex-col gap-0.5 text-[13px] text-muted">Seal number read now (applied: {d.f[cp.of]?.seal || '—'})<input className={`${inputCls} min-h-9 font-mono`} disabled={ro} value={d.f[ci]?.v ?? ''} onChange={(e) => act.field(j, ci, 'v', e.target.value)} /></label>
  else if (cp.t === 'scan')
    body = (
      <>
        {live && (
          <div className="mb-2 flex gap-2">
            <input className={`${inputCls} min-h-9 font-mono`} placeholder="Scan, then Enter" value={scan} onChange={(e) => setScan(e.target.value)} onKeyDown={(e) => { if (e.key !== 'Enter') return; const r = act.scan(j, ci, scan); if (r.err) toast(r.err, true); setScan('') }} />
            <Button small onClick={() => act.scanAll(j, ci)}>Scan all (demo)</Button>
          </div>
        )}
        <div className="flex flex-wrap gap-1">{(d.codes[ci] || []).map((c) => <span key={c} className={`rounded-md border px-1.5 font-mono text-[12px] ${(d.sc[ci] || []).includes(c) ? 'border-ok bg-[#e1f4ea] text-ok' : 'border-line'}`}>{c}</span>)}</div>
      </>
    )
  else if (cp.t === 'photo')
    body = (
      <>
        <div className="mb-2 flex flex-wrap gap-1">{(d.ph[ci] || []).map((p, i) => <Chip key={i}>Photo {i + 1} · {p}</Chip>)}</div>
        {live && (
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg border-[1.5px] border-line px-2.5 text-sm font-semibold hover:border-ink">Upload<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files[0] && act.photo(j, ci, e.target.files[0].name.slice(0, 24))} /></label>
            <Button small onClick={() => act.photo(j, ci)}>Capture (demo)</Button>
          </div>
        )}
      </>
    )
  else if (cp.t === 'verify')
    body = [['a', 'Staff ID 1'], ['b', 'Staff ID 2']].map(([k, l]) => (
      <label key={k} className="mb-1.5 flex flex-col gap-0.5 text-[13px] text-muted">{l}<input className={`${inputCls} min-h-9 font-mono`} disabled={ro} value={d.v[ci]?.[k] ?? ''} onChange={(e) => act.verify(j, ci, k, e.target.value)} /></label>
    ))
  else if (cp.t === 'sensor') {
    const c = ccOf(j)
    const T = temps(j)
    const v = (c.sim.at(-1) ?? T.at(-1))[1]
    body = (
      <>
        <p className="text-[14px]">Now <b className={v < c.lo || v > c.hi ? 'text-accent' : 'text-ok'}>{v} °C</b> · {T.length} readings every 15 min · logger LG-{c.sensor.slice(4)}</p>
        <Spark j={j} />
        {excursions(j).map((x) => (
          <p key={x.i} className="mt-1 text-[13.5px]">Excursion {hm(x.t)} · peak {x.mx} °C · {x.n * 15} min {d.ack[x.i] ? <span className="text-ok">· {d.ack[x.i]}</span> : live && <Button small className="ml-1" onClick={() => act.ack(j, x.i)}>Acknowledge</Button>}</p>
        ))}
      </>
    )
  } else if (cp.t === 'flight')
    body = d.fl ? (
      <Table cols={['Flight', 'Route', 'Departs', 'Arrives', 'Status']}>
        {d.fl.map((f) => <tr key={f.no + f.a}><Td className="font-mono">{f.no}</Td><Td>{f.a} → {f.b}</Td><Td>{hm(f.dep)}</Td><Td>{hm(f.arr)}{f.delay ? <small className="text-accent"> +{f.delay} min</small> : null}</Td><Td>{flSt(f)}</Td></tr>)}
      </Table>
    ) : live && <Button small onClick={() => act.book(j)}>Book on next available flight</Button>
  else if (cp.t === 'conn') {
    const m = connMin(j)
    const at = j.d.fl?.[0]?.b
    body = m == null ? <p className="text-muted">Book two legs first.</p> : (
      <p className={`text-[14px] ${m < 60 ? 'text-accent' : ''}`}>
        Connection at {at}: {m} min{m < 60 ? ' · at risk, rebooking on the next flight is advised' : ' · safe'}
        {m < 60 && live && <Button small className="ml-2" onClick={() => act.rebook(j)}>Rebook second leg</Button>}
      </p>
    )
  } else if (cp.t === 'esc') {
    const lv = j.d.esc || 0
    const used = Math.round(((now() - j.t) / (j.sla - j.t)) * 100)
    body = (
      <p className="text-[14px]">Level {lv} · {ESC_WHO[lv]} · {used}% of SLA used {live && lv < 3 && <Button small variant="red" className="ml-2" onClick={() => { act.escalate(j); toast('Escalated') }}>Escalate to level {lv + 1}</Button>}</p>
    )
  } else if (cp.t === 'down' && j.d.down) {
    const dn = j.d.down
    const hrs = ((dn.end || now()) - dn.since) / 36e5
    body = <p className="text-[14px]">{dn.machine} down for {hrs.toFixed(1)} h · loss {inr(dn.loss)}/h · so far <b className="text-accent">{inr(dn.loss * hrs)}</b>{dn.end ? ' · line restarted' : ''}</p>
  }
  return (
    <section className="rounded-lg border border-line p-3">
      <div className="mb-1 flex items-center justify-between gap-2"><b>{cp.l}</b><Badge tone={ok ? 'g' : 'y'}>{ok ? 'Done' : 'Open'}</Badge></div>
      {msg && <p className={`mb-2 text-[13px] ${ok ? 'text-muted' : 'text-[#b06000]'}`}>{msg}</p>}
      {body}
    </section>
  )
}

function JobCard({ j, readOnly, toast }) {
  const St = svSteps(j.svc)
  const caps = SVX[j.svc].caps
  const done = j.st === 'Done'
  const cfg = svCfg(j.svc)
  const live = !done && !readOnly
  return (
    <Card title={`${j.id} · ${j.cust}`}>
      <div className="mb-3 flex gap-1">{St.map((_, i) => <i key={i} className={`h-2 flex-1 rounded-full ${done || i < j.step ? 'bg-ok' : i === j.step ? 'bg-brand' : 'bg-panel-2'}`} />)}</div>
      <ol className="mb-3 flex flex-col gap-1.5">
        {St.map(([l, ci], i) => {
          const cur = !done && i === j.step
          const [ok, msg] = ci ? svGate(j, ci) : [1, '']
          const pass = ok || cfg.opt[i]
          return (
            <li key={i} className={`rounded-lg border p-2 text-[14px] ${cur ? 'border-ink bg-brand/10' : done || i < j.step ? 'border-line text-muted line-through decoration-ok' : 'border-line'}`}>
              <b>{i + 1}.</b> {l}{ci ? ` · ${caps[ci].l}` : ''}{cfg.opt[i] ? ' (optional)' : ''}
              {cur && !readOnly && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2 no-underline">
                  <Button small variant="yellow" disabled={!pass} onClick={() => { const r = act.step(j); if (r.err) toast(r.err, true) }}>Complete step</Button>
                  {!pass && <small className="text-accent">{msg}</small>}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {done && <p className="mb-3 font-semibold text-ok">All steps done · job closed</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {Object.entries(caps).map(([ci, cp]) => <CapPanel key={ci} j={j} ci={ci} cp={cp} live={live} toast={toast} />)}
      </div>
      <h3 className="mb-1 mt-4 font-display text-lg font-bold">Log</h3>
      <ul className="text-[13.5px]">{j.log.slice().reverse().map((l, i) => <li key={i}><span className="text-muted">{fT(l[0])}</span> · {l[1]}</li>)}</ul>
      <p className="mt-2 text-[13px] text-muted">AWB {j.awb} · {j.from} → {j.to} · due {fT(j.sla)}</p>
    </Card>
  )
}

export default function ServicePage({ k, readOnly }) {
  const toast = useToast()
  const c = SVX[k]
  const cfg = svCfg(k)
  const J = jobsOf(k).slice().reverse()
  const sel = J.find((j) => j.id === SVSEL[k]) ?? J.find((j) => j.st === 'Active') ?? J[0]
  const active = J.filter((j) => j.st === 'Active')

  return (
    <>
      <PageHead
        title={c.n}
        sub={`${c.d} · SLA ${cfg.sla} h`}
        actions={<>
          {cfg.on ? !readOnly && <Button variant="yellow" onClick={() => { const j = act.create(k); toast(`${j.id} created`) }}>New job</Button> : <Badge tone="r">Service disabled</Badge>}
          <Link to="/specialized-services/workflow-configuration" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-line bg-white px-3.5 font-semibold hover:border-ink">Configure workflow</Link>
        </>}
      />
      <Kpis items={[
        { v: active.length, l: 'Active' },
        { v: J.filter((j) => j.st === 'Done').length, l: 'Completed' },
        { v: J.filter(isLate).length, l: 'Past SLA', tone: 'r' },
        { v: Object.keys(c.caps).length, l: 'Capabilities' },
      ]} />
      <div className="grid items-stretch gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] [&>section]:mb-0">
        {sel ? <JobCard j={sel} readOnly={readOnly} toast={toast} /> : <Empty>No jobs yet</Empty>}
        <Card title="Jobs" sticky>
          <Table cols={['Job', 'Customer', 'Step', 'Status']}>
            {J.map((j) => {
              const St = svSteps(j.svc)
              return (
                <tr key={j.id} className={sel?.id === j.id ? '[&>td]:bg-brand/10' : ''}>
                  <Td><LinkBtn className="font-mono" onClick={() => { SVSEL[k] = j.id; bump() }}>{j.id}</LinkBtn></Td>
                  <Td>{j.cust}</Td>
                  <Td className="text-[13.5px]">{j.st === 'Done' ? 'All done' : St[j.step]?.[0]}</Td>
                  <Td><Badge tone={j.st === 'Done' ? 'g' : isLate(j) ? 'r' : 'y'}>{j.st === 'Done' ? 'Done' : isLate(j) ? 'Late' : 'Active'}</Badge></Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      </div>
    </>
  )
}
