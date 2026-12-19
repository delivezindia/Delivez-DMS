import { useState } from 'react'
import { Link } from 'react-router-dom'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Chip, Empty, Kpis, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { ESC_WHO, SVSEL, SVX, act, connMin, escLevel, excursions, flSt, hm, isLate, jobsOf, now, svCfg, svGate, svSteps, temps } from '../services/specialized.js'

// Workflow temperature sparkline (artifact spark): logger readings on a 0–12 °C axis with the service's range band.
function Spark({ j }) {
  const T = temps(j)
  const c = SVX[j.svc].caps.sensor
  const W = 600
  const H = 120
  const y = (v) => H - (v / 12) * H
  const x = (i) => (i / (T.length - 1)) * W
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg bg-panel-2" role="img" aria-label="Temperature history">
      <rect x="0" y={y(c.hi)} width={W} height={y(c.lo) - y(c.hi)} fill="rgba(67,209,143,.18)" />
      <polyline fill="none" stroke="currentColor" strokeWidth="2" points={T.map(([, v], i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} />
      {T.map(([, v], i) => (v > c.hi || v < c.lo ? <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill="#D40511" /> : null))}
      <text x="4" y={y(c.hi) - 4} fontSize="11" fill="currentColor">{c.hi} °C</text>
      <text x="4" y={y(c.lo) + 12} fontSize="11" fill="currentColor">{c.lo} °C</text>
    </svg>
  )
}

const lbl = 'mb-1.5 flex flex-col gap-0.5 text-[13px] text-muted'

// One capability panel (artifact capPanel). `live`: the job is open and the role may act on it.
function CapPanel({ j, ci, cp, live, toast }) {
  const [ok, msg] = svGate(j, ci)
  const [scan, setScan] = useState('')
  const d = j.d
  const ro = !live
  let body = null
  if (cp.t === 'check')
    body = cp.items.map((it, i) => (
      <label key={it} className="flex items-center gap-2 py-0.5 text-[14px]"><input type="checkbox" className="size-4" disabled={ro} checked={(d.ck[ci] || []).includes(i)} onChange={(e) => act.check(j, ci, i, e.target.checked)} /> {it}</label>
    ))
  else if (cp.t === 'fields' || cp.t === 'match') {
    const F = cp.t === 'match' ? [['v', `Seal number read now (applied: ${d.f[cp.of]?.seal || '—'})`]] : cp.fields
    body = (
      <>
        {F.map(([k, l]) => (
          <label key={k} className={lbl}><span>{l}</span><input className={`${inputCls} min-h-9`} disabled={ro} value={d.f[ci]?.[k] || ''} onChange={(e) => act.field(j, ci, k, e.target.value)} /></label>
        ))}
        {live && cp.t === 'fields' && <LinkBtn className="text-[13px]" onClick={() => act.fill(j, ci)}>Fill sample</LinkBtn>}
      </>
    )
  } else if (cp.t === 'scan') {
    const s = d.sc[ci] || []
    body = (
      <>
        {live && (
          <>
            <label className={lbl}><span>Scan</span><input className={`${inputCls} min-h-9 font-mono`} placeholder="Scan, then Enter" value={scan} onChange={(e) => setScan(e.target.value)} onKeyDown={(e) => { if (e.key !== 'Enter') return; const r = act.scan(j, ci, scan); if (r.err) return toast(r.err, true); setScan('') }} /></label>
            <LinkBtn className="text-[13px]" onClick={() => act.scanAll(j, ci)}>Scan all (demo)</LinkBtn>
          </>
        )}
        <div className="mt-1.5 flex flex-wrap gap-1">{(d.codes[ci] || []).map((c) => <span key={c} className={`rounded-md border px-1.5 font-mono text-[12px] ${s.includes(c) ? 'border-ok bg-[#e1f4ea] text-ok' : 'border-line'}`}>{c}</span>)}</div>
      </>
    )
  } else if (cp.t === 'photo')
    body = (
      <div className="flex flex-wrap items-center gap-2">
        {(d.ph[ci] || []).map((p, i) => <Chip key={i}>Photo {i + 1} · {p}</Chip>)}
        {live && (
          <>
            <label className="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg border-[1.5px] border-line bg-white px-2.5 text-sm font-semibold hover:border-ink">Upload<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files[0] && act.photo(j, ci, e.target.files[0].name.slice(0, 24))} /></label>
            <Button small onClick={() => act.photo(j, ci)}>Capture (demo)</Button>
          </>
        )}
      </div>
    )
  else if (cp.t === 'verify')
    body = [['a', 'Staff ID 1'], ['b', 'Staff ID 2']].map(([k, l]) => (
      <label key={k} className={lbl}><span>{l}</span><input className={`${inputCls} min-h-9`} disabled={ro} value={d.v[ci]?.[k] || ''} onChange={(e) => act.verify(j, ci, k, e.target.value)} onBlur={(e) => act.verify(j, ci, k, e.target.value.trim())} /></label>
    ))
  else if (cp.t === 'sensor') {
    const T = temps(j)
    const v = T.at(-1)[1]
    body = (
      <>
        <p className="mb-1.5 text-[14px]">Now <b className={v > cp.hi || v < cp.lo ? 'text-accent' : 'text-ok'}>{v} °C</b> · {T.length} readings every 15 min · logger LG-{j.id.slice(2)}</p>
        <Spark j={j} />
        {excursions(j).map((x) => (
          <div key={x.i} className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
            <span className="text-accent">Excursion {hm(x.t)} · peak {x.mx} °C · {x.n * 15} min</span>
            {d.ack[x.i] ? <span className="text-ok">{d.ack[x.i]}</span> : live && <Button small onClick={() => act.ack(j, x.i)}>Acknowledge</Button>}
          </div>
        ))}
      </>
    )
  } else if (cp.t === 'flight')
    body = d.fl ? (
      <Table cols={['Flight', 'Route', 'Departs', 'Arrives', 'Status']}>
        {d.fl.map((f, i) => <tr key={i}><Td className="font-mono">{f.no}</Td><Td>{f.a} → {f.b}</Td><Td>{fT(f.dep)}</Td><Td>{fT(f.arr + f.delay * 6e4)}{f.delay ? <span className="text-accent"> +{f.delay} min</span> : null}</Td><Td>{flSt(f)}</Td></tr>)}
      </Table>
    ) : live && <Button small onClick={() => act.book(j)}>Book on next available flight</Button>
  else if (cp.t === 'conn') {
    const m = connMin(j)
    body = m == null ? <p className="text-[13.5px] text-muted">Book two legs first.</p> : (
      <>
        <p className="text-[14px]">Connection at {d.fl[0].b}: <b className={m < 60 ? 'text-accent' : 'text-ok'}>{m} min</b>{m < 60 ? ' · at risk, rebooking on the next flight is advised' : ' · safe'}</p>
        {m < 60 && live && <Button small className="mt-1.5" onClick={() => act.rebook(j)}>Rebook second leg</Button>}
      </>
    )
  } else if (cp.t === 'esc') {
    const [lv, el] = escLevel(j)
    body = (
      <>
        <p className="text-[14px]">Level <b>{lv}</b> · {ESC_WHO[lv]} · {Math.round(el * 100)}% of SLA used</p>
        {live && lv < 3 && <Button small variant="red" className="mt-1.5" onClick={() => { act.escalate(j); toast('Escalated') }}>Escalate to level {lv + 1}</Button>}
      </>
    )
  } else if (cp.t === 'down') {
    const D = d.down
    const h = ((D.end || now()) - D.since) / 36e5
    body = <p className="text-[14px]">{D.machine} down for <b className={D.end ? '' : 'text-accent'}>{h.toFixed(1)} h</b> · loss {inr(D.loss)}/h · so far <b>{inr(D.loss * h)}</b>{D.end ? ' · line restarted' : ''}</p>
  }
  return (
    <section className="rounded-lg border border-line p-3">
      <h3 className="mb-1.5 font-semibold">{cp.l} <Badge tone={ok ? 'g' : 'y'}>{ok ? 'Done' : 'Open'}</Badge></h3>
      <p className="mb-2 text-[13px] text-muted">{msg}</p>
      {body}
    </section>
  )
}

// Selected job (artifact svJob inside cardH): step bar, steps with the current step's action, capability panels, log.
function JobCard({ j, readOnly, toast }) {
  const k = j.svc
  const St = svSteps(k)
  const caps = SVX[k].caps
  const cfg = svCfg(k)
  const done = j.st === 'Done'
  const cls = (i) => (i < j.step || done ? 'd' : i === j.step ? 'c' : '')
  return (
    <Card title={`${j.id} · ${j.cust}`}>
      <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">AWB {j.awb} · {j.from} → {j.to} · due {fT(j.sla)}</p>
      <div className="mb-1.5 flex gap-1">{St.map((_, i) => <i key={i} className={`h-2 flex-1 rounded-full ${cls(i) === 'd' ? 'bg-ok' : cls(i) === 'c' ? 'bg-brand' : 'bg-panel-2'}`} />)}</div>
      <ol className="mb-3 flex flex-col gap-1.5">
        {St.map(([l, ci], i) => {
          const g = ci && !cfg.opt[i] ? svGate(j, ci) : [1, '']
          return (
            <li key={i} className={`rounded-lg border p-2 text-[14px] ${cls(i) === 'c' ? 'border-ink bg-brand/10' : cls(i) === 'd' ? 'border-line text-muted' : 'border-line'}`}>
              <b>{l}</b>{ci && <small className="text-muted"> · {caps[ci].l}{cfg.opt[i] ? ' (optional)' : ''}</small>}
              {i === j.step && !done && !readOnly && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Button variant={g[0] ? 'yellow' : 'default'} disabled={!g[0]} onClick={() => { const r = act.step(j); if (r.err) toast(r.err, true) }}>Complete step</Button>
                  {!g[0] && <small className="text-accent">{g[1]}</small>}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <div className="grid gap-3 md:grid-cols-2">
        {Object.entries(caps).map(([ci, cp]) => <CapPanel key={ci} j={j} ci={ci} cp={cp} live={!done && !readOnly} toast={toast} />)}
      </div>
      <h3 className="mb-1.5 mt-3.5 font-semibold">Log</h3>
      <ul className="text-[13.5px]">{j.log.slice().reverse().map(([t, l], i) => <li key={i}><small className="text-muted">{fT(t)}</small> {l}</li>)}</ul>
    </Card>
  )
}

// One specialised service (artifact svView): header with New job, KPI tiles, selected job and the jobs list.
export default function ServicePage({ k, readOnly }) {
  const toast = useToast()
  const c = SVX[k]
  const cfg = svCfg(k)
  const J = jobsOf(k).slice().reverse()
  const sel = J.find((j) => j.id === SVSEL[k]) ?? J.find((j) => j.st === 'Active') ?? J[0]
  if (sel) SVSEL[k] = sel.id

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
        { v: J.filter((j) => j.st === 'Active').length, l: 'Active' },
        { v: J.filter((j) => j.st === 'Done').length, l: 'Completed' },
        { v: J.filter(isLate).length, l: 'Past SLA', tone: 'r' },
        { v: Object.keys(c.caps).length, l: 'Capabilities' },
      ]} />
      <div className="grid items-stretch gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] [&>section]:mb-0">
        {sel ? <JobCard j={sel} readOnly={readOnly} toast={toast} /> : <Empty>No jobs yet</Empty>}
        <Card title="Jobs" sticky>
            <Table cols={['Job', 'Customer', 'Step', 'Status']} empty>
              {J.map((j) => (
                <tr key={j.id} className={j.id === SVSEL[k] ? '[&>td]:bg-brand/10' : ''}>
                  <Td><LinkBtn className="font-mono" onClick={() => { SVSEL[k] = j.id; bump() }}>{j.id}</LinkBtn></Td>
                  <Td>{j.cust}</Td>
                  <Td><small>{j.st === 'Done' ? 'All done' : svSteps(k)[j.step][0]}</small></Td>
                  <Td><Badge tone={j.st === 'Done' ? 'g' : now() > j.sla ? 'r' : 'y'}>{j.st === 'Done' ? 'Done' : now() > j.sla ? 'Late' : 'Active'}</Badge></Td>
                </tr>
              ))}
            </Table>
        </Card>
      </div>
    </>
  )
}
