import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react'
import { useAuth } from '@/context/AuthContext.jsx'
import { DEMO_PASSWORD, DUMMY_USERS } from '@/config/dummyUsers.js'
import BrandLogo from '@/components/common/BrandLogo.jsx'

const HIGHLIGHTS = [
  ['34', 'modules'],
  ['7', 'menu groups'],
  ['6', 'businesses'],
]

export default function Login() {
  const { login, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from?.pathname ?? '/control-tower'

  const [form, setForm] = useState({ email: '', password: '', remember: true })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (isAuthenticated) return <Navigate to={from} replace />

  const update = (key) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.email || !form.password) return setError('Enter your email and password')
    setLoading(true)
    try {
      await login(form)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err.message)
      setLoading(false)
    }
  }

  const fillDemo = (email) => {
    setForm((f) => ({ ...f, email, password: DEMO_PASSWORD }))
    setError('')
  }

  return (
    <div className="flex min-h-screen">
      {/* Brand panel */}
      <aside className="relative hidden w-[44%] flex-col justify-between overflow-hidden bg-ink p-12 text-white lg:flex">
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-brand/10" />
        <div className="absolute -bottom-32 -left-20 size-96 rounded-full bg-accent/15" />
        <BrandLogo dark />
        <div className="relative">
          <h1 className="font-display text-5xl font-bold leading-tight tracking-wide">
            Every shipment,
            <br />
            <span className="text-brand">from handover to proof.</span>
          </h1>
          <p className="mt-4 max-w-md text-gray-400">
            Delivez DMS runs every physical movement of a shipment — hubs, bags, line-haul, last mile, POD and COD —
            in one place.
          </p>
          <div className="mt-10 flex gap-10">
            {HIGHLIGHTS.map(([n, label]) => (
              <div key={label}>
                <div className="font-display text-4xl font-bold text-brand">{n}</div>
                <div className="text-sm text-gray-400">{label}</div>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-gray-500">© {new Date().getFullYear()} Delivez. Delivery Management System.</p>
      </aside>

      {/* Form */}
      <main className="flex flex-1 items-center justify-center bg-gray-50 px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo />
          </div>
          <h2 className="font-display text-3xl font-bold tracking-wide">Sign in</h2>
          <p className="mt-1 text-sm text-gray-500">Use your Delivez account to open the DMS panel.</p>

          <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
            <Field label="Email" icon={Mail}>
              <input
                type="email"
                autoComplete="username"
                placeholder="name@delivez.in"
                value={form.email}
                onChange={update('email')}
                className="w-full bg-transparent py-2.5 outline-none"
              />
            </Field>

            <Field label="Password" icon={Lock}>
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="••••••••"
                value={form.password}
                onChange={update('password')}
                className="w-full bg-transparent py-2.5 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="text-gray-400 hover:text-gray-600"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </Field>

            <div className="flex items-center justify-between text-sm">
              <label className="flex cursor-pointer items-center gap-2 text-gray-600">
                <input type="checkbox" checked={form.remember} onChange={update('remember')} className="accent-accent" />
                Keep me signed in
              </label>
              <button type="button" className="font-medium text-accent hover:underline">
                Forgot password?
              </button>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-accent">{error}</div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand py-3 font-semibold text-ink transition hover:brightness-95 disabled:opacity-60"
            >
              {loading && <Loader2 className="size-4 animate-spin" />}
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          {/* Demo accounts */}
          <div className="mt-8 rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Demo accounts</p>
              <p className="text-xs text-gray-400">
                Password: <span className="font-mono text-gray-600">{DEMO_PASSWORD}</span>
              </p>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {DUMMY_USERS.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => fillDemo(u.email)}
                  className={`rounded-lg border px-3 py-2 text-left text-sm transition hover:border-brand hover:bg-brand-soft ${
                    form.email === u.email ? 'border-brand bg-brand-soft' : 'border-gray-200'
                  }`}
                >
                  <div className="font-medium">{u.roleLabel}</div>
                  <div className="truncate text-xs text-gray-500">{u.email}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

function Field({ label, icon: Icon, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-gray-700">{label}</span>
      <div className="flex items-center gap-2.5 rounded-lg border border-gray-300 bg-white px-3 focus-within:border-ink focus-within:ring-2 focus-within:ring-brand/50">
        <Icon className="size-4 shrink-0 text-gray-400" />
        {children}
      </div>
    </label>
  )
}
