import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { MERCHANT, PKCOND, day0, dayLabel } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, Grid, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { SignaturePad, usePickups } from './components/parts.jsx'

const SHORT = ['Merchant handed fewer packages', 'Packages not ready', 'Package rejected for damage']

export default function PickupVerification({ readOnly }) {
  const { pickups } = usePickups()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [code, setCode] = useState('')
  const [otp, setOtp] = useState('')
  const [short, setShort] = useState('')
  const [signer, setSigner] = useState('')
  const [sig, setSig] = useState('')
  const [err, setErr] = useState('')
  const inputRef = useRef(null)

  // Only pickups due today (or overdue): tomorrow's pickups cannot be collected yet.
  const rows = pickups.filter((p) => p.st === 'Assigned' && p.date < day0(1))
  const later = pickups.filter((p) => p.st === 'Assigned' && p.date >= day0(1)).length
  const p = rows.find((x) => x.id === params.get('id')) ?? rows[0]
  const head = <PageHead title="Pickup verification" sub="Scan each package at the merchant, record its condition, then the merchant signs and confirms the handover with their OTP." />
  if (!p) return <>{head}<Empty>No assigned pickups due today{later ? ` · ${plural(later, 'pickup')} assigned for later days` : ''}</Empty></>

  const all = Array.from({ length: p.pk }, (_, i) => `${p.id}-${i + 1}`)
  const scanned = p.sc.length
  const left = p.pk - scanned
  const notGood = p.sc.filter((b) => (p.cond[b] ?? 'Good') !== 'Good').length
  const held = !!MERCHANT.hold[p.mer]

  const reset = () => {
    setOtp('')
    setShort('')
    setSigner('')
    setSig('')
    setCode('')
    setErr('')
  }
  const scan = (raw) => {
    const b = raw.trim().toUpperCase()
    if (!b) return
    // Barcodes are '<pickup>-<n>'; '-01' and '-1' are the same package.
    const m = b.match(/^([A-Z]+\d+)-(\d+)$/)
    if (!m || m[1] !== p.id || +m[2] < 1 || +m[2] > p.pk) return toast(`${b} is not part of ${p.id}`, true)
    const key = `${p.id}-${+m[2]}`
    if (p.sc.includes(key)) return toast(`${key} already scanned`, true)
    p.sc.push(key)
    p.cond[key] = 'Good'
    bump()
    setCode('')
    inputRef.current?.focus()
  }
  const scanNext = () => {
    const b = all.find((x) => !p.sc.includes(x))
    if (!b) return toast('All packages already scanned', true)
    scan(b)
  }
  const unscan = (b) => {
    p.sc = p.sc.filter((x) => x !== b)
    delete p.cond[b]
    bump()
  }
  const confirm = () => {
    if (held) return setErr(`${p.mer} is on hold. Release the merchant in Merchant readiness first.`)
    if (!scanned) return setErr('Scan at least one package')
    if (left > 0 && !short) return setErr(`${plural(left, 'package')} not scanned. Choose a reason for the short pickup.`)
    if (!signer.trim()) return setErr('Enter the name of the person handing over')
    if (!sig) return setErr('The merchant must sign')
    if (otp.trim() !== p.otp) return setErr('Merchant OTP does not match')
    Object.assign(p, { st: 'Picked', got: scanned, vt: Date.now(), short: left > 0 ? short : '', dmg: notGood, sig: { name: signer.trim(), img: sig, t: Date.now() } })
    bump()
    reset()
    toast(`Handover confirmed: ${scanned}/${p.pk} packages from ${p.mer}${notGood ? ` · ${notGood} not in good condition` : ''}`)
  }

  return (
    <>
      {head}
      <Card>
        <Field label="Pickup">
          <select className={inputCls} value={p.id} onChange={(e) => { setParams({ id: e.target.value }); reset() }}>
            {rows.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.mer} · {x.r}</option>)}
          </select>
        </Field>
        {later > 0 && <p className="text-[13.5px] text-muted">{plural(later, 'pickup')} assigned for later days can be verified on the day.</p>}
      </Card>
      <Kpis
        items={[
          { v: p.pk, l: 'Expected' },
          { v: scanned, l: 'Scanned' },
          { v: left, l: 'Still to scan', tone: left > 0 ? 'r' : '' },
          { v: notGood, l: 'Not in good condition', tone: notGood ? 'r' : '' },
        ]}
      />
      <Grid>
        <Card title="Scan packages">
          <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">Duplicate and unknown barcodes are rejected.</p>
          {!readOnly && (
            <div className="mb-3 flex gap-2">
              <input ref={inputRef} className={`${inputCls} font-mono font-bold`} aria-label="Barcode" placeholder="Scan or type, then Enter" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan(code)} />
              <Button onClick={scanNext} disabled={!left}>Scan next package</Button>
            </div>
          )}
          <div className="-mr-2 max-h-[560px] overflow-auto pr-2">
            <Table cols={['Barcode', 'Scanned', 'Condition', '']}>
              {all.map((b) => {
                const on = p.sc.includes(b)
                return (
                  <tr key={b}>
                    <Td className="font-mono">{b}</Td>
                    <Td>{on ? <b className="text-ok">Yes</b> : '—'}</Td>
                    <Td>
                      {on && (
                        <select aria-label={`Condition of ${b}`} className="min-h-8 rounded-md border border-line px-1.5 text-sm" value={p.cond[b] ?? 'Good'} disabled={readOnly} onChange={(e) => { p.cond[b] = e.target.value; bump() }}>
                          {PKCOND.map((c) => <option key={c}>{c}</option>)}
                        </select>
                      )}
                    </Td>
                    <Td>{on && !readOnly && <button type="button" className="text-sm font-semibold text-info hover:underline" onClick={() => unscan(b)}>Undo</button>}</Td>
                  </tr>
                )
              })}
            </Table>
          </div>
        </Card>
        <Card title="Confirm handover">
          <dl className="mb-3 grid grid-cols-[100px_1fr] gap-y-1 text-[14.5px]">
            {[['Merchant', p.mer], ['Address', p.addr], ['Station', STATIONS[p.stn].name], ['Crew', p.r], ['Vehicle', p.v], ['Window', `${dayLabel(p.date)} ${p.win}`]].map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          {held && <p className="mb-2 font-semibold text-accent">{p.mer} is on hold. The handover cannot be confirmed.</p>}
          {left > 0 && (
            <Field label="Reason for short pickup">
              <select className={inputCls} value={short} disabled={readOnly} onChange={(e) => setShort(e.target.value)}>
                <option value="">Select</option>
                {SHORT.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          )}
          <Field label="Handed over by (merchant staff)">
            <input className={inputCls} placeholder="Full name" value={signer} disabled={readOnly} onChange={(e) => setSigner(e.target.value)} />
          </Field>
          <div className="mb-3">
            <p className="mb-1 text-[13.5px] font-semibold">Merchant signature</p>
            <SignaturePad value={sig} onChange={setSig} disabled={readOnly} />
          </div>
          <Field label="Merchant OTP">
            <input className={inputCls} inputMode="numeric" maxLength={4} placeholder="4 digits" value={otp} disabled={readOnly} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
          </Field>
          {!readOnly && <p className="mb-3 text-[13.5px] text-muted">Demo: the merchant app shows OTP <b>{p.otp}</b>.</p>}
          {err && <p className="mb-2 font-semibold text-accent">{err}</p>}
          {!readOnly && <Button variant="primary" onClick={confirm} disabled={held}>Confirm handover</Button>}
        </Card>
      </Grid>
    </>
  )
}
