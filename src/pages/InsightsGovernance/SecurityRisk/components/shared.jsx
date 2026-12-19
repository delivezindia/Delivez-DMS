import { useAuth } from '@/context/AuthContext.jsx'
import { DUMMY_USERS } from '@/config/dummyUsers.js'
import { lcAgo } from '../services/security.js'

export const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

export const SP = '/security-risk/'

// Artifact `${lcAgo(t)} ago`.
export const ago = (t) => `${lcAgo(t)} ago`

export const sevTone = (s) => (s === 'High' ? 'r' : s === 'Medium' ? 'y' : 'n')

// The role label of a user named in the audit log (the artifact logs the role); anyone else as logged.
export const roleOfName = (n) => DUMMY_USERS.find((u) => u.name === n)?.roleLabel ?? n

export const useBy = () => useAuth()?.user?.name ?? 'Unknown'

export const useMe = () => {
  const u = useAuth()?.user
  return { by: u?.name ?? 'Unknown', role: u?.role, label: u?.roleLabel ?? '' }
}
