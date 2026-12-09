import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { DEMO_PASSWORD } from '@/config/dummyUsers.js'
import { audit, signIn } from '@/data/security.js'
import { USERS, USTAT, canSignIn, ustOf } from '@/data/admin.js'
import { useStoreVersion } from '@/data/store.js'

const USER_KEY = 'dms_user'
const TOKEN_KEY = 'dms_token'

const AuthContext = createContext(null)

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY)) ?? JSON.parse(sessionStorage.getItem(USER_KEY))
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser)

  // Dummy login: checks against DUMMY_USERS with a short fake delay.
  const login = useCallback(async ({ email, password, remember }) => {
    await new Promise((r) => setTimeout(r, 600))
    const match = USERS.find((u) => u.email.toLowerCase() === email.trim().toLowerCase())
    if (!match || password !== DEMO_PASSWORD) {
      signIn(email, match ? 'Failed: wrong password' : 'Failed: no such user')
      throw new Error('Invalid email or password')
    }
    // Administration › User management: suspended and deactivated accounts cannot sign in.
    if (!canSignIn(match.email)) {
      signIn(email, `Failed: account ${ustOf(match.email).toLowerCase()}`)
      throw new Error(`This account is ${ustOf(match.email).toLowerCase()}. Ask an administrator.`)
    }
    // First sign-in accepts the invitation.
    if (ustOf(match.email) === 'Invited') {
      delete USTAT[match.email.toLowerCase()]
      audit(match.name, 'Invitation accepted', match.email, 'User management')
    }
    signIn(email, 'Success')

    const store = remember ? localStorage : sessionStorage
    store.setItem(USER_KEY, JSON.stringify(match))
    store.setItem(TOKEN_KEY, `dummy-token-${match.id}`)
    setUser(match)
    return match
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
  const value = useMemo(() => ({ user: live, isAuthenticated: !!live, login, logout }), [live, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
