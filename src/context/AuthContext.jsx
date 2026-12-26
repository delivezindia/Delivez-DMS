import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { DEMO_OTP, DEMO_PASSWORD, TWO_STEP_ROLES } from '@/config/dummyUsers.js'
import { USE_API } from '@/config/env.js'
import { ALL_MODULES } from '@/config/modules.js'
import { PERM_OVR, permDefault, registerRole } from '@/config/permissions.js'
import { audit, signIn } from '@/data/security.js'
import { USERS, USTAT, canSignIn, ustOf } from '@/data/admin.js'
import { bump, useStoreVersion } from '@/data/store.js'
import { REFRESH_KEY, USER_KEY as API_USER_KEY, authApi, clearSession, dropAccess, onSessionEnd, saveSession, saveUser, storedRefresh } from '@/services/dmsApi.js'
import { resetUserData } from '@/services/userReset.js'

/* Sign-in has two modes (src/config/env.js AUTH_MODE):
   - api  (default): the DMS backend — password, then a one-time code for every account, then /me.
   - demo: the dummy accounts of the frontend-only phase (no backend). */
const USER_KEY = 'dms_user'
const TOKEN_KEY = 'dms_token'
const SCOPE_KEY = 'dms_scope'

// Passwords changed through "Forgot password" (demo mode: kept for this browser session only).
const PWD = {}
const pwdOf = (u) => PWD[u.email.toLowerCase()] ?? DEMO_PASSWORD

export const AuthContext = createContext(null)

// A session needs both the account and its token (api: refresh token), kept in the same storage.
// This tab's own session (sessionStorage) wins over a "Keep me signed in" one shared by every tab.
function readStoredUser() {
  try {
    // api: this tab's own session first; demo: as before (remembered first)
    for (const s of USE_API ? [sessionStorage, localStorage] : [localStorage, sessionStorage]) {
      const u = JSON.parse(s.getItem(USE_API ? API_USER_KEY : USER_KEY))
      if (u && s.getItem(USE_API ? REFRESH_KEY : TOKEN_KEY)) return u
    }
  } catch {
    /* unreadable storage = no session */
  }
  return null
}

export const hasSession = () => !!readStoredUser()

// Set by Sign out: the next sign-in starts fresh instead of returning to the previous user's page.
let signedOut = false
export const wasSignedOut = () => signedOut

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const digits = (s) => String(s ?? '').replace(/\D/g, '').slice(-10)

// Finds an account by employee ID, mobile number or email (demo mode).
export function findAccount(method, identifier) {
  const v = String(identifier ?? '').trim().toLowerCase()
  if (!v) return null
  if (method === 'employeeId') return USERS.find((u) => u.empId?.toLowerCase() === v) ?? null
  if (method === 'mobile') return digits(v).length === 10 ? USERS.find((u) => digits(u.phone) === digits(v)) ?? null : null
  return USERS.find((u) => u.email.toLowerCase() === v) ?? null
}

// api mode: every account confirms a code; demo mode: only the two-step roles.
export const needsTwoStep = (u) => USE_API || TWO_STEP_ROLES.includes(u.role)
export const maskedContact = (u) => {
  if (USE_API) return u?.destination || 'your registered email'
  return u.phone ? `+91 ••••• ••${u.phone.slice(-3)}` : u.email.replace(/^(.).*(@.*)$/, '$1•••$2')
}

/* ---------- api mode helpers ---------- */
// The identifier the backend expects: e-mail as typed, employee ID upper case, mobile as 10 digits.
const apiIdentifier = (method, identifier) => {
  const v = String(identifier ?? '').trim()
  if (method === 'mobile') return digits(v)
  if (method === 'employeeId') return v.toUpperCase()
  return v
}
// scope lists are null for "all"; an empty list means nothing of that kind is assigned
const scopeLabel = (s) => {
  if (!s || (!s.cities && !s.hubs && !s.businesses)) return 'All cities'
  const part = (list, all) => (list ? list.join(', ') : all)
  return [part(s.cities, 'All cities'), s.hubs && part(s.hubs), s.businesses && part(s.businesses)].filter(Boolean).join(' · ') || 'No scope assigned'
}
/** /me → the user object the screens use */
export const userFromMe = (me) => ({
  id: me.user.id,
  name: me.user.name || me.user.email || `User ${me.user.id}`,
  email: me.user.email ?? '',
  empId: me.user.employeeId ?? '',
  phone: '',
  phoneMasked: me.user.mobileMasked ?? '',
  role: me.role.key,
  roleLabel: me.role.name,
  tier: me.role.tier,
  scope: scopeLabel(me.scope),
  scopeDetail: me.scope,
  permissions: me.permissions,
})
/** the server's levels for the signed-in role become the overrides permOf() reads */
export function applyPermissions(role, perms, u) {
  if (!role || !perms) return
  // a custom role (made in Administration) gets its name and data tier from the server
  if (u) registerRole({ key: role, name: u.roleLabel, tier: u.tier })
  for (const m of ALL_MODULES) {
    const lvl = perms[m.id]
    if (!lvl || lvl === permDefault(role, m.id)) delete PERM_OVR[`${role}|${m.id}`]
    else PERM_OVR[`${role}|${m.id}`] = lvl
  }
  bump()
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const u = readStoredUser()
    if (USE_API && u) applyPermissions(u.role, u.permissions, u)
    return u
  })

  const userRef = useRef(user)
  useEffect(() => {
    userRef.current = user
  }, [user])

  // Bumped on sign-out so per-user state (header scope) starts fresh for the next user.
  const [session, setSession] = useState(0)
  const dropLocal = useCallback(() => {
    if (USE_API) {
      clearSession()
      // the next person starts from the built-in levels until their /me arrives
      for (const k of Object.keys(PERM_OVR)) delete PERM_OVR[k]
    } else {
      for (const s of [localStorage, sessionStorage]) {
        s.removeItem(USER_KEY)
        s.removeItem(TOKEN_KEY)
      }
    }
    localStorage.removeItem(SCOPE_KEY)
    resetUserData() // badges, inbox, hub picks, captured proofs and tab drafts of the user signing out
    setUser(null)
    setSession((n) => n + 1)
  }, [])

  // Step 1: identifier + password. demo: returns the account. api: returns the code challenge.
  const checkCredentials = useCallback(async ({ method = 'email', identifier, password }) => {
    if (USE_API) return authApi.login(apiIdentifier(method, identifier), password)
    await wait(500)
    const match = findAccount(method, identifier)
    if (!match || password !== pwdOf(match)) {
      signIn(identifier, match ? 'Failed: wrong password' : 'Failed: no such user')
      throw new Error('The ID or password is incorrect')
    }
    // Administration › User management: suspended and deactivated accounts cannot sign in.
    if (!canSignIn(match.email)) {
      signIn(match.email, `Failed: account ${ustOf(match.email).toLowerCase()}`)
      throw new Error(`This account is ${ustOf(match.email).toLowerCase()}. Ask an administrator.`)
    }
    return match
  }, [])

  // Step 2: the one-time code. api: signin → { tokens, me } for startSession; reset → the challenge with its resetToken.
  // remember ("Keep me signed in") asks the server for the longer session (it outlasts a night or a weekend)
  const verifyOtp = useCallback(async (otp, challenge, purpose = 'signin', remember = false) => {
    if (USE_API) {
      if (purpose === 'reset') {
        const r = await authApi.forgotVerify(challenge.challengeId, otp)
        return { ...challenge, resetToken: r.resetToken }
      }
      return authApi.verify(challenge.challengeId, otp, remember)
    }
    await wait(400)
    if (otp !== DEMO_OTP) throw new Error('The code is incorrect or has expired')
    return challenge
  }, [])

  // A new code for the same sign-in or reset. api: a new challenge replaces the old one.
  const resendCode = useCallback(async (challenge, purpose = 'signin') => {
    if (!USE_API) return challenge
    return purpose === 'reset' ? authApi.forgotResend(challenge.challengeId) : authApi.resend(challenge.challengeId)
  }, [])

  // Forgot password, step 1. demo: finds the account. api: asks for a reset code (same answer for unknown accounts).
  const forgotPassword = useCallback(async ({ method = 'email', identifier }) => {
    if (USE_API) return authApi.forgot(apiIdentifier(method, identifier))
    await wait(400)
    const acc = findAccount(method, identifier)
    if (!acc) throw new Error(`No account uses this ${method === 'employeeId' ? 'employee id' : method}`)
    return acc
  }, [])

  const startSession = useCallback((match, remember) => {
    signedOut = false
    if (USE_API) {
      const u = userFromMe(match.me)
      saveSession(match, remember, u)
      applyPermissions(u.role, u.permissions, u)
      setUser(u)
      return u
    }
    // First sign-in accepts the invitation.
    if (ustOf(match.email) === 'Invited') {
      delete USTAT[match.email.toLowerCase()]
      audit(match.name, 'Invitation accepted', match.email, 'User management')
    }
    signIn(match.email, 'Success')
    const store = remember ? localStorage : sessionStorage
    store.setItem(USER_KEY, JSON.stringify(match))
    store.setItem(TOKEN_KEY, `dummy-token-${match.id}`)
    setUser(match)
    return match
  }, [])

  // One-call sign-in for accounts without two-step (demo mode only).
  const login = useCallback(
    async ({ method = 'email', identifier, email, password, remember }) =>
      startSession(await checkCredentials({ method, identifier: identifier ?? email, password }), remember),
    [checkCredentials, startSession],
  )

  const resetPassword = useCallback(async (match, password) => {
    if (USE_API) return authApi.reset(match.resetToken, password)
    await wait(500)
    PWD[match.email.toLowerCase()] = password
    audit(match.name, 'Password reset', match.email, 'Session')
  }, [])

  const logout = useCallback(() => {
    const u = readStoredUser()
    if (USE_API) authApi.logout()
    else if (u) audit(u.name, 'Signed out', u.email, 'Session')
    signedOut = true
    dropLocal()
  }, [dropLocal])

  // api: the business rules of Administration › Rules ("ops.rules") are the server's, the same on every device:
  // loaded once per signed-in user, before the screens that use them (dispatch, planning, POD checks) need them
  const uid = user?.id
  useEffect(() => {
    if (!USE_API || uid == null) return
    import('@/pages/System/Administration/services/opsRules.js')
      .then((m) => m.syncOpsRules())
      .catch(() => {
        /* offline or no access yet: the built-in values stay until the next sign-in or Rules visit */
      })
  }, [uid])

  // api: the server ended the session (expired, signed out elsewhere, access removed) → back to sign-in.
  useEffect(() => (USE_API ? onSessionEnd(() => dropLocal()) : undefined), [dropLocal])

  // api: on load, renew the token and re-read role, menus and scope (a role change applies at the next load).
  useEffect(() => {
    if (!USE_API || !storedRefresh()) return
    let live = true
    authApi
      .me()
      .then((me) => {
        if (!live) return
        const u = userFromMe(me)
        saveUser(u)
        applyPermissions(u.role, u.permissions, u)
        setUser(u)
      })
      .catch(() => {
        /* 401/403 already ended the session; a network error keeps the stored user until the next call */
      })
    return () => {
      live = false
    }
  }, [session])

  // Sign-out in another tab ends this one too; a page restored from the back-forward cache re-checks the session.
  useEffect(() => {
    const sync = () => {
      const u = readStoredUser()
      if (!USE_API) return setUser((cur) => (u?.id === cur?.id ? cur : u))
      if (u?.id === userRef.current?.id) return
      // another tab signed in as someone else (or out): drop this tab's token and per-user state, re-read /me
      userRef.current = u
      dropAccess()
      for (const k of Object.keys(PERM_OVR)) delete PERM_OVR[k]
      if (u) applyPermissions(u.role, u.permissions, u)
      localStorage.removeItem(SCOPE_KEY)
      resetUserData()
      setUser(u)
      setSession((n) => n + 1)
    }
    const keys = USE_API ? [API_USER_KEY, REFRESH_KEY] : [USER_KEY, TOKEN_KEY]
    const onStorage = (e) => (e.key === null || keys.includes(e.key)) && sync()
    const onShow = (e) => e.persisted && sync()
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', onShow)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', onShow)
    }
  }, [])

  // demo: the live account — a role change applies at once, a suspension ends the session.
  const ver = useStoreVersion()
  const live = useMemo(() => {
    void ver
    if (!user) return null
    if (USE_API) return user
    if (!canSignIn(user.email)) return null
    const u = USERS.find((x) => x.id === user.id)
    return u ? { ...user, role: u.role, roleLabel: u.roleLabel, scope: u.scope } : user
  }, [user, ver])
  const value = useMemo(
    () => ({ user: live, isAuthenticated: !!live, session, login, logout, checkCredentials, verifyOtp, resendCode, forgotPassword, startSession, resetPassword }),
    [live, session, login, logout, checkCredentials, verifyOtp, resendCode, forgotPassword, startSession, resetPassword],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
