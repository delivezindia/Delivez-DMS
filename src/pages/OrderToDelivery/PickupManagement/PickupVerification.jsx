import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { PKCOND } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, Grid, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { usePickups } from './components/parts.jsx'

const SHORT = ['Merchant handed fewer packages', 'Packages not ready', 'Package rejected for damage']

export default function PickupVerification({ readOnly }) {
  const { pickups } = usePickups()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [code, setCode] = useState('')
  const [otp, setOtp] = useState('')
  const [short, setShort] = useState('')
  const [err, setErr] = useState('')
  const inputRef = useRef(null)

  const rows = pickups.filter((p) => p.st === 'Assigned')
  const p = rows.find((x) => x.id === params.get('id')) ?? rows[0]
  const head = <PageHead title="Pickup verification" sub="Scan each package at the merchant, record its condition and confirm handover with the merchant’s OTP." />
  if (!p) return <>{head}<Empty>No assigned pickups to verify</Empty></>

  const all = Array.from({ length: p.pk }, (_, i) => `${p.id}-${i + 1}`)
  const scanned = p.sc.length
  const notGood = p.sc.filter((b) => (p.cond[b] ?? 'Good') !== 'Good').length

  const scan = (raw) => {
    const b = raw.trim().toUpperCase()
    if (!b) return
    const n = +b.slice(p.id.length + 1)
    if (!b.startsWith(`${p.id}-`) || !(n >= 1 && n <= p.pk)) return toast(`${b} is not part of ${p.id}`, true)
    if (p.sc.includes(b)) return toast(`${b} already scanned`, true)
    p.sc.push(b)
    p.cond[b] = 'Good'
    bump()
    setCode('')
    inputRef.current?.focus()
  }
  const scanNext = () => {
    const b = all.find((x) => !p.sc.includes(x))
    if (!b) return toast('All packages already scanned', true)
    scan(b)
  }
  const confirm = () => {
    if (!scanned) return setErr('Scan at least one package')
    if (scanned < p.pk && !short) return setErr(`${p.pk - scanned} packages not scanned. Choose a reason for the short pickup.`)
    if (otp.trim() !== p.otp) return setErr('Merchant OTP does not match')
    Object.assign(p, { st: 'Picked', got: scanned, vt: Date.now(), short: scanned < p.pk ? short : '', dmg: notGood })
    bump()
    setErr('')
    setOtp('')
    setShort('')
    toast(`Handover confirmed: ${scanned}/${p.pk} packages from ${p.mer}${notGood ? ` · ${notGood} not in good condition` : ''}`)
  }

  return (
    <>
      {head}
      <Card>
        <Field label="Pickup">
          <select className={inputCls} value={p.id} onChange={(e) => { setParams({ id: e.target.value }); setOtp(''); setShort(''); setErr('') }}>
            {rows.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.mer} · {x.r}</option>)}
          </select>
        </Field>
      </Card>
      <Kpis
        items={[
          { v: p.pk, l: 'Expected' },
          { v: scanned, l: 'Scanned' },
          { v: p.pk - scanned, l: 'Still to scan', tone: p.pk - scanned > 0 ? 'r' : '' },
          { v: notGood, l: 'Not in good condition', tone: notGood ? 'r' : '' },
        ]}
      />
      <Grid>
        <Card title="Scan packages">
          <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">Duplicate and unknown barcodes are rejected.</p>
          {!readOnly && (
            <div className="mb-3 flex gap-2">
              <input ref={inputRef} className={`${inputCls} font-mono font-bold`} aria-label="Barcode" placeholder="Scan or type, then Enter" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan(code)} />
              <Button onClick={scanNext}>Scan next package</Button>
            </div>
          )}
          <Table cols={['Barcode', 'Scanned', 'Condition']}>
            {all.map((b) => {
              const on = p.sc.includes(b)
              return (
                <tr key={b}>
                  <Td className="font-mono">{b}</Td>
                  <Td>{on ? <b className="text-ok">Yes</b> : '—'}</Td>
                  <Td>
                    {on && (
                      <select className="min-h-8 rounded-md border border-line px-1.5 text-sm" value={p.cond[b] ?? 'Good'} disabled={readOnly} onChange={(e) => { p.cond[b] = e.target.value; bump() }}>
                        {PKCOND.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        </Card>
        <Card title="Confirm handover">
          <dl className="mb-3 grid grid-cols-[100px_1fr] gap-y-1 text-[14.5px]">
            {[['Merchant', p.mer], ['Address', p.addr], ['Station', STATIONS[p.stn].name], ['Crew', p.r], ['Vehicle', p.v], ['Window', p.win]].map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          <Field label="Merchant OTP">
            <input className={inputCls} inputMode="numeric" maxLength={4} placeholder="4 digits" value={otp} onChange={(e) => setOtp(e.target.value)} />
          </Field>
          {scanned < p.pk && (
            <Field label="Reason for short pickup">
              <select className={inputCls} value={short} onChange={(e) => setShort(e.target.value)}>
                <option value="">Select</option>
                {SHORT.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          )}
          <p className="mb-3 text-[13.5px] text-muted">Demo: the merchant app shows OTP <b>{p.otp}</b>.</p>
          {err && <p className="mb-2 font-semibold text-accent">{err}</p>}
          {!readOnly && <Button variant="primary" onClick={confirm}>Confirm handover</Button>}
        </Card>
      </Grid>
    </>
  )
}
