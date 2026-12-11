import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { DEMO_OTP, DEMO_PASSWORD, TWO_STEP_ROLES } from '@/config/dummyUsers.js'
import { audit, signIn } from '@/data/security.js'
import { USERS, USTAT, canSignIn, ustOf } from '@/data/admin.js'
import { useStoreVersion } from '@/data/store.js'

const USER_KEY = 'dms_user'
const TOKEN_KEY = 'dms_token'

// Passwords changed through "Forgot password" (dummy phase: kept for this browser session only).
const PWD = {}
const pwdOf = (u) => PWD[u.email.toLowerCase()] ?? DEMO_PASSWORD

export const AuthContext = createContext(null)

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY)) ?? JSON.parse(sessionStorage.getItem(USER_KEY))
  } catch {
    return null
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const digits = (s) => String(s ?? '').replace(/\D/g, '').slice(-10)

// Finds an account by employee ID, mobile number or email.
export function findAccount(method, identifier) {
  const v = String(identifier ?? '').trim().toLowerCase()
  if (!v) return null
  if (method === 'employeeId') return USERS.find((u) => u.empId?.toLowerCase() === v) ?? null
  if (method === 'mobile') return digits(v).length === 10 ? USERS.find((u) => digits(u.phone) === digits(v)) ?? null : null
  return USERS.find((u) => u.email.toLowerCase() === v) ?? null
}

export const needsTwoStep = (u) => TWO_STEP_ROLES.includes(u.role)
export const maskedContact = (u) => (u.phone ? `+91 ••••• ••${u.phone.slice(-3)}` : u.email.replace(/^(.).*(@.*)$/, '$1•••$2'))

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser)

  // Step 1: identifier + password. Returns the account; does not start a session.
  const checkCredentials = useCallback(async ({ method = 'email', identifier, password }) => {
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

  // Step 2 (two-step roles and password reset): the one-time code.
  const verifyOtp = useCallback(async (otp) => {
    await wait(400)
    if (otp !== DEMO_OTP) throw new Error('The code is incorrect or has expired')
  }, [])

  const startSession = useCallback((match, remember) => {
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

  // One-call sign-in for accounts without two-step.
  const login = useCallback(
    async ({ method = 'email', identifier, email, password, remember }) =>
      startSession(await checkCredentials({ method, identifier: identifier ?? email, password }), remember),
    [checkCredentials, startSession],
  )

  const resetPassword = useCallback(async (match, password) => {
    await wait(500)
    PWD[match.email.toLowerCase()] = password
    audit(match.name, 'Password reset', match.email, 'Session')
  }, [])

  const logout = useCallback(() => {
    const u = readStoredUser()
    if (u) audit(u.name, 'Signed out', u.email, 'Session')
    for (const s of [localStorage, sessionStorage]) {
      s.removeItem(USER_KEY)
      s.removeItem(TOKEN_KEY)
    }
    setUser(null)
  }, [])

  // The live account: a role change applies at once, a suspension ends the session.
  const ver = useStoreVersion()
  const live = useMemo(() => {
    void ver
    if (!user) return null
    if (!canSignIn(user.email)) return null
    const u = USERS.find((x) => x.id === user.id)
    return u ? { ...user, role: u.role, roleLabel: u.roleLabel, scope: u.scope } : user
  }, [user, ver])
  const value = useMemo(
    () => ({ user: live, isAuthenticated: !!live, login, logout, checkCredentials, verifyOtp, startSession, resetPassword }),
    [live, login, logout, checkCredentials, verifyOtp, startSession, resetPassword],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
