import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle, ArrowRight, Check, CheckCircle2, ChevronLeft, CreditCard, Eye, EyeOff, KeyRound, Loader2, Lock, Mail,
  MapPinned, Phone, ScanLine, ShieldCheck, Truck, Wallet,
} from 'lucide-react'
import { maskedContact, needsTwoStep, useAuth } from '@/context/AuthContext.jsx'
import { USE_API } from '@/config/env.js'
import { DEMO_OTP, DEMO_PASSWORD, DUMMY_USERS } from '@/config/dummyUsers.js'
import BrandLogo from '@/components/common/BrandLogo.jsx'
import { findModuleByPath } from '@/config/modules.js'
import { permOf } from '@/config/permissions.js'

const FEATURES = [
  [ScanLine, 'Hub scanning, bagging and seal checks in one flow'],
  [Truck, 'Line-haul, feeders and last-mile run sheets'],
  [MapPinned, 'Live tracking with OTP and photo proof of delivery'],
  [Wallet, 'COD traced from rider to hub to bank'],
]
const STATS = [['34', 'Modules'], ['396', 'Screens'], ['13', 'Roles']]

const METHODS = [
  { id: 'employeeId', label: 'Employee ID', icon: CreditCard, type: 'text', placeholder: 'e.g. EMP-1001', auto: 'username', of: (u) => u.empId },
  { id: 'mobile', label: 'Mobile', icon: Phone, type: 'tel', placeholder: '98765 00001', auto: 'tel', of: (u) => u.phone },
  { id: 'email', label: 'Email', icon: Mail, type: 'email', placeholder: 'name@delivez.in', auto: 'email', of: (u) => u.email },
]

const OTP_LEN = 6
const RESEND_SECONDS = 30

function strength(p) {
  let s = 0
  if (p.length >= 8) s++
  if (/[A-Z]/.test(p)) s++
  if (/[a-z]/.test(p)) s++
  if (/\d/.test(p)) s++
  if (/[^A-Za-z0-9]/.test(p)) s++
  return s
}
const STRENGTH = [null, ['Very weak', 'bg-accent'], ['Weak', 'bg-orange-500'], ['Fair', 'bg-yellow-500'], ['Strong', 'bg-ok'], ['Very strong', 'bg-ok']]

export default function Login() {
  const { user, isAuthenticated, checkCredentials, verifyOtp, resendCode, forgotPassword, startSession, resetPassword } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  // Back to the page that asked for sign-in (path, query and hash), unless the signed-in role cannot open it.
  const dest = (role) => {
    const f = location.state?.from
    const mod = f?.pathname && findModuleByPath(f.pathname)
    if (!f?.pathname || (mod && permOf(role, mod.id) === 'none')) return '/'
    return `${f.pathname}${f.search ?? ''}${f.hash ?? ''}`
  }

  const [step, setStep] = useState('credentials') // credentials | otp | forgot | reset
  const [purpose, setPurpose] = useState('signin') // what the OTP step is for: signin | reset
  const [method, setMethod] = useState('employeeId')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [showPwd, setShowPwd] = useState(false)
  const [otp, setOtp] = useState('')
  const [newPwd, setNewPwd] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [account, setAccount] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [resendIn, setResendIn] = useState(0)

  useEffect(() => {
    if (resendIn <= 0) return
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendIn])

  // Demo mode, and api mode while the server auto-fills sign-in codes (as in the inventory panel): the code arrives a
  // moment after it is sent and fills the boxes,
  // the way the phone's one-time-code autofill does. `sentAt` changes on every send and resend.
  const [sentAt, setSentAt] = useState(0)
  const autoCode = USE_API ? account?.otpAutofill : DEMO_OTP
  useEffect(() => {
    if (step !== 'otp' || !sentAt || !autoCode) return
    const t = setTimeout(() => {
      setOtp(autoCode)
      setError('')
      setNotice('Code filled in from SMS.')
    }, 1100)
    return () => clearTimeout(t)
  }, [step, sentAt, autoCode])

  if (isAuthenticated) return <Navigate to={dest(user?.role)} replace />

  const m = METHODS.find((x) => x.id === method)
  const go = (next) => {
    setError('')
    setNotice('')
    setStep(next)
  }
  const run = async (fn) => {
    setError('')
    setLoading(true)
    try {
      await fn()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }
  const openOtp = (acc, why) => {
    setAccount(acc)
    setPurpose(why)
    setOtp('')
    setResendIn(acc?.resendIn ?? RESEND_SECONDS)
    setSentAt(Date.now())
    go('otp')
  }
  const resend = () =>
    run(async () => {
      const next = await resendCode(account, purpose).catch((e) => {
        if (e?.data?.resendIn) setResendIn(e.data.resendIn) // too early: count down what the server says
        throw e
      })
      setAccount(next)
      setOtp('')
      setResendIn(next?.resendIn ?? RESEND_SECONDS)
      setSentAt(Date.now())
      setNotice('A new code has been sent.')
    })

  const signIn = (e) => {
    e.preventDefault()
    if (!identifier.trim() || !password) return setError(`Enter your ${m.label.toLowerCase()} and password`)
    run(async () => {
      const acc = await checkCredentials({ method, identifier, password })
      if (needsTwoStep(acc)) return openOtp(acc, 'signin')
      startSession(acc, remember)
      navigate(dest(acc.role), { replace: true })
    })
  }

  const confirmOtp = (e) => {
    e.preventDefault()
    if (otp.length !== OTP_LEN) return setError(`Enter the ${OTP_LEN}-digit code`)
    run(async () => {
      const done = await verifyOtp(otp, account, purpose, remember)
      if (purpose === 'reset') {
        setAccount(done)
        setNewPwd('')
        setConfirmPwd('')
        return go('reset')
      }
      const signed = startSession(done, remember)
      navigate(dest(signed.role), { replace: true })
    })
  }

  const sendReset = (e) => {
    e.preventDefault()
    if (!identifier.trim()) return setError(`Enter your ${m.label.toLowerCase()}`)
    run(async () => openOtp(await forgotPassword({ method, identifier }), 'reset'))
  }

  const saveNewPassword = (e) => {
    e.preventDefault()
    if (strength(newPwd) < 3 || newPwd.length < 8) return setError('Use at least 8 characters with upper and lower case letters and a number')
    if (newPwd !== confirmPwd) return setError('The two passwords do not match')
    run(async () => {
      await resetPassword(account, newPwd)
      setPassword('')
      go('credentials')
      setNotice('Password changed. Sign in with your new password.')
    })
  }

  const fillDemo = (u) => {
    setIdentifier(m.of(u))
    if (step === 'credentials') setPassword(DEMO_PASSWORD)
    setError('')
  }

  return (
    <div className="flex min-h-screen bg-[#f4f4f2]">
      <BrandPanel />

      <main className="flex flex-1 flex-col items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[440px]">
          <div className="mb-6 lg:hidden">
            <BrandLogo />
          </div>

          <div className="rounded-lg border border-[#e2e2e2] border-t-4 border-t-brand bg-white p-6 shadow-[0_10px_30px_rgba(0,0,0,0.06)] sm:p-9">
            {step === 'credentials' && (
              <form onSubmit={signIn} noValidate>
                <CardTitle a="Welcome" b="back" sub="Sign in to the Delivez delivery management panel." />

                <div role="tablist" aria-label="Sign in with" className="mb-5 flex gap-1 rounded-md border border-[#e2e2e2] bg-[#f4f4f2] p-1">
                  {METHODS.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={method === id}
                      onClick={() => {
                        setMethod(id)
                        setIdentifier('')
                        setError('')
                      }}
                      className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded px-1.5 py-2 text-[12px] font-bold transition ${
                        method === id ? 'bg-ink text-brand shadow-sm' : 'text-[#686868] hover:text-ink'
                      }`}
                    >
                      <Icon className="size-3.5" />
                      {label}
                    </button>
                  ))}
                </div>

                <Field label={m.label} icon={m.icon}>
                  <input
                    type={m.type}
                    autoComplete={m.auto}
                    inputMode={method === 'mobile' ? 'numeric' : undefined}
                    placeholder={m.placeholder}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className={inputCls}
                  />
                </Field>

                <Field label="Password" icon={Lock}>
                  <input
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputCls} pr-11`}
                  />
                  <EyeToggle shown={showPwd} onClick={() => setShowPwd((s) => !s)} />
                </Field>

                <div className="mb-5 mt-1 flex items-center justify-between">
                  <Checkbox checked={remember} onChange={setRemember}>
                    Keep me signed in
                  </Checkbox>
                  <button type="button" onClick={() => go('forgot')} className="text-[12px] font-bold text-accent hover:underline">
                    Forgot password?
                  </button>
                </div>

                <Alerts error={error} notice={notice} />
                <PrimaryButton loading={loading} busy="Signing in…">
                  Sign in <ArrowRight className="size-4 text-brand" />
                </PrimaryButton>
              </form>
            )}

            {step === 'otp' && (
              <form onSubmit={confirmOtp} noValidate>
                <BackButton onClick={() => go(purpose === 'reset' ? 'forgot' : 'credentials')} />
                <div className="mb-6 text-center">
                  <span className="mx-auto mb-3 grid size-12 place-items-center rounded-lg bg-ink text-brand">
                    <ShieldCheck className="size-6" />
                  </span>
                  <CardTitle a={purpose === 'reset' ? 'Reset' : 'Verify'} b={purpose === 'reset' ? 'password' : 'identity'} center />
                  <p className="text-[13px] font-medium text-[#686868]">
                    Enter the {OTP_LEN}-digit code sent to <b className="text-ink">{maskedContact(account)}</b>
                  </p>
                </div>

                <OtpInput value={otp} onChange={setOtp} />

                <div className="mb-5 mt-3 text-center text-[12px] font-semibold text-[#686868]">
                  {resendIn > 0 ? (
                    <>Resend code in {Math.floor(resendIn / 60)}:{String(resendIn % 60).padStart(2, '0')}</>
                  ) : (
                    <button
                      type="button"
                      onClick={resend}
                      disabled={loading}
                      className="font-bold text-accent hover:underline"
                    >
                      Resend code
                    </button>
                  )}
                </div>

                <Alerts error={error} notice={notice} />
                <PrimaryButton loading={loading} busy="Verifying…">
                  {purpose === 'reset' ? 'Verify and continue' : 'Verify and sign in'} <CheckCircle2 className="size-4 text-brand" />
                </PrimaryButton>
              </form>
            )}

            {step === 'forgot' && (
              <form onSubmit={sendReset} noValidate>
                <BackButton onClick={() => go('credentials')} />
                <div className="mb-6 text-center">
                  <span className="mx-auto mb-3 grid size-12 place-items-center rounded-lg bg-ink text-brand">
                    <KeyRound className="size-6" />
                  </span>
                  <CardTitle a="Forgot" b="password" center />
                  <p className="text-[13px] font-medium text-[#686868]">
                    Enter your {m.label.toLowerCase()}. We will send a code to your registered {USE_API ? 'email' : 'mobile number'}.
                  </p>
                </div>
                <Field label={m.label} icon={m.icon}>
                  <input
                    type={m.type}
                    autoComplete={m.auto}
                    placeholder={m.placeholder}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className={inputCls}
                    autoFocus
                  />
                </Field>
                <Alerts error={error} notice={notice} />
                <PrimaryButton loading={loading} busy="Sending code…">
                  Send code <ArrowRight className="size-4 text-brand" />
                </PrimaryButton>
              </form>
            )}

            {step === 'reset' && (
              <form onSubmit={saveNewPassword} noValidate>
                <div className="mb-6 text-center">
                  <span className="mx-auto mb-3 grid size-12 place-items-center rounded-lg bg-ink text-brand">
                    <Lock className="size-6" />
                  </span>
                  <CardTitle a="New" b="password" center />
                  <p className="text-[13px] font-medium text-[#686868]">
                    For <b className="text-ink">{account?.name ?? identifier}</b>. Use at least 8 characters.
                  </p>
                </div>
                <Field label="New password" icon={Lock}>
                  <input
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    className={`${inputCls} pr-11`}
                    autoFocus
                  />
                  <EyeToggle shown={showPwd} onClick={() => setShowPwd((s) => !s)} />
                </Field>
                {newPwd && <StrengthMeter value={strength(newPwd)} />}
                <Field label="Confirm password" icon={Lock}>
                  <input
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    className={inputCls}
                  />
                </Field>
                <Alerts error={error} notice={notice} />
                <PrimaryButton loading={loading} busy="Saving…">
                  Save password <Check className="size-4 text-brand" />
                </PrimaryButton>
              </form>
            )}

            <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-[#eeeeee] pt-4 text-[11px] font-medium text-[#8a8a8a]">
              <ShieldCheck className="size-3.5" />
              {USE_API ? 'Two-step sign-in for every account' : 'Two-step sign-in for administrators'} · <span className="font-bold text-accent">Delivez DMS</span>
            </div>
          </div>

          {!USE_API && (step === 'credentials' || step === 'forgot') && <DemoAccounts method={m} selected={identifier} onPick={fillDemo} />}
          {step === 'otp' && !USE_API && (
            <p className="mt-4 text-center text-[12px] text-[#8a8a8a]">
              Demo code: <span className="font-mono font-semibold text-ink">{DEMO_OTP}</span>
            </p>
          )}
        </div>
      </main>
    </div>
  )
}

/* ── Left brand panel ─────────────────────────────────────────────── */
function BrandPanel() {
  return (
    <aside className="relative hidden w-1/2 shrink-0 items-center justify-center overflow-hidden bg-[linear-gradient(150deg,#111_0%,#1a1a1a_65%,#0b0b0b_100%)] text-white lg:flex">
      <div className="pointer-events-none absolute -left-20 -top-20 size-[360px] rounded-full bg-[radial-gradient(circle,rgba(255,204,0,0.14)_0%,transparent_70%)]" />
      <div className="pointer-events-none absolute -bottom-16 -right-10 size-[280px] rounded-full bg-[radial-gradient(circle,rgba(212,5,17,0.14)_0%,transparent_70%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(255,255,255,0.045)_1px,transparent_1px)] bg-[length:26px_26px]" />

      <div className="relative w-full max-w-[540px] px-12">
        <div className="mb-10">
          <BrandLogo dark />
        </div>
        <span className="mb-6 inline-flex items-center gap-2 rounded border border-brand/35 bg-brand/10 px-3 py-1.5">
          <span className="size-[7px] rounded-full bg-brand shadow-[0_0_6px_rgba(255,204,0,0.8)]" />
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Delivery management system</span>
        </span>
        <h1 className="mb-4 font-display text-[clamp(32px,3vw,46px)] font-extrabold uppercase leading-[1.04]">
          <span className="block whitespace-nowrap">Every shipment,</span>
          <span className="block whitespace-nowrap text-brand">handover to proof.</span>
        </h1>
        <p className="mb-9 text-[14px] font-medium leading-relaxed text-[#a3a3a3]">
          Hubs, bags, line-haul, last mile, POD and COD for every Delivez business, in one panel.
        </p>
        <ul className="mb-10 space-y-3.5">
          {FEATURES.map(([Icon, text]) => (
            <li key={text} className="flex items-center gap-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-md border border-brand/30 bg-brand/[0.08]">
                <Icon className="size-4 text-brand" />
              </span>
              <span className="text-[14px] font-medium text-[#d4d4d4]">{text}</span>
            </li>
          ))}
        </ul>
        <div className="flex gap-10 border-t border-white/10 pt-7">
          {STATS.map(([v, l]) => (
            <div key={l}>
              <div className="font-display text-[26px] font-extrabold leading-none text-brand">{v}</div>
              <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8a8a8a]">{l}</div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  )
}

/* ── Demo accounts (dummy phase only) ─────────────────────────────── */
function DemoAccounts({ method, selected, onPick }) {
  return (
    <div className="mt-4 rounded-lg border border-dashed border-[#d6d6d6] bg-white/60 px-4 py-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 text-[11px] text-[#8a8a8a]">
        <span className="font-bold uppercase tracking-[0.1em]">Demo accounts</span>
        <span>
          Password <span className="font-mono font-semibold text-ink">{DEMO_PASSWORD}</span> · OTP{' '}
          <span className="font-mono font-semibold text-ink">{DEMO_OTP}</span>
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {DUMMY_USERS.map((u) => {
          const on = selected && method.of(u) === selected
          return (
            <button
              key={u.id}
              type="button"
              onClick={() => onPick(u)}
              title={method.of(u)}
              className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition ${
                on ? 'border-ink bg-ink text-brand' : 'border-[#e2e2e2] bg-white text-[#333] hover:border-ink'
              }`}
            >
              {u.roleLabel}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ── Small parts ──────────────────────────────────────────────────── */
const inputCls =
  'w-full rounded-md border-[1.5px] border-[#e2e2e2] bg-white py-[11px] pl-[42px] pr-3.5 text-[14px] font-semibold text-ink outline-none transition placeholder:font-medium placeholder:text-[#a3a3a3] focus:border-ink focus:shadow-[0_0_0_3px_rgba(255,204,0,0.35)]'

function CardTitle({ a, b, sub, center }) {
  return (
    <div className={center ? 'mb-2' : 'mb-6'}>
      <h2 className={`font-display text-[32px] font-extrabold uppercase leading-[1.05] text-ink ${center ? 'text-center' : ''}`}>
        {a} <span className="text-accent">{b}</span>
      </h2>
      {sub && <p className="mt-1 text-[13px] font-medium text-[#686868]">{sub}</p>}
    </div>
  )
}

function Field({ label, icon: Icon, children }) {
  return (
    <label className="mb-4 block">
      <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.06em] text-[#333]">{label}</span>
      <span className="relative block">
        <Icon className="pointer-events-none absolute left-[13px] top-1/2 size-4 -translate-y-1/2 text-[#8a8a8a]" />
        {children}
      </span>
    </label>
  )
}

function EyeToggle({ shown, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={shown ? 'Hide password' : 'Show password'}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8a8a8a] hover:text-ink"
    >
      {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  )
}

function Checkbox({ checked, onChange, children }) {
  return (
    <label className="flex cursor-pointer select-none items-center gap-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        className={`grid size-4 place-items-center rounded border-2 transition peer-focus-visible:ring-2 peer-focus-visible:ring-brand ${
          checked ? 'border-ink bg-ink' : 'border-[#c9c9c9] bg-white'
        }`}
      >
        {checked && <Check className="size-2.5 text-brand" strokeWidth={3} />}
      </span>
      <span className="text-[12px] font-semibold text-[#333]">{children}</span>
    </label>
  )
}

function Alerts({ error, notice }) {
  if (error)
    return (
      <div role="alert" className="mb-4 flex items-center gap-2 rounded-md border border-[#f6c7ca] bg-[#FDE6E7] px-3 py-2.5 text-[12px] font-medium text-accent">
        <AlertCircle className="size-4 shrink-0" />
        {error}
      </div>
    )
  if (notice)
    return (
      <div role="status" className="mb-4 flex items-center gap-2 rounded-md border border-ok/30 bg-ok/10 px-3 py-2.5 text-[12px] font-medium text-ok">
        <CheckCircle2 className="size-4 shrink-0" />
        {notice}
      </div>
    )
  return null
}

function PrimaryButton({ loading, busy, children }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="flex w-full items-center justify-center gap-2 rounded-md bg-ink py-[13px] text-[13px] font-extrabold uppercase tracking-[0.12em] text-white transition hover:bg-black disabled:opacity-60"
    >
      {loading ? (
        <>
          <Loader2 className="size-4 animate-spin" /> {busy}
        </>
      ) : (
        children
      )}
    </button>
  )
}

function BackButton({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="mb-4 inline-flex items-center gap-1 text-[12px] font-bold text-[#686868] hover:text-ink">
      <ChevronLeft className="size-4" /> Back
    </button>
  )
}

function StrengthMeter({ value }) {
  const [label, color] = STRENGTH[value] ?? STRENGTH[1]
  return (
    <div className="-mt-2 mb-4">
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i <= value ? color : 'bg-[#e2e2e2]'}`} />
        ))}
      </div>
      <p className="mt-1 text-[11px] font-semibold text-[#686868]">{label}</p>
    </div>
  )
}

function OtpInput({ value, onChange }) {
  const refs = useRef([])
  const chars = Array.from({ length: OTP_LEN }, (_, i) => value[i] ?? '')
  useEffect(() => refs.current[0]?.focus(), [])

  const set = (i, ch) => {
    const next = chars.slice()
    next[i] = ch
    onChange(next.join('').slice(0, OTP_LEN))
  }
  return (
    <div
      className="flex justify-center gap-2"
      onPaste={(e) => {
        const d = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LEN)
        if (!d) return
        e.preventDefault()
        onChange(d)
        refs.current[Math.min(d.length, OTP_LEN - 1)]?.focus()
      }}
    >
      {chars.map((ch, i) => (
        <input
          key={i}
          ref={(el) => (refs.current[i] = el)}
          value={ch}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          aria-label={`Digit ${i + 1}`}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, '').slice(-1)
            set(i, d)
            if (d) refs.current[i + 1]?.focus()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !ch) refs.current[i - 1]?.focus()
            if (e.key === 'ArrowLeft') refs.current[i - 1]?.focus()
            if (e.key === 'ArrowRight') refs.current[i + 1]?.focus()
          }}
          className="size-11 rounded-md border-[1.5px] border-[#e2e2e2] text-center font-mono text-[18px] font-bold text-ink outline-none transition focus:border-ink focus:shadow-[0_0_0_3px_rgba(255,204,0,0.35)] sm:size-12"
        />
      ))}
    </div>
  )
}
