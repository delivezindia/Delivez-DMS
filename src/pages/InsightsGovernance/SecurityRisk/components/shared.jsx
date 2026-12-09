import { useAuth } from '@/context/AuthContext.jsx'

export const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

export const SP = '/security-risk/'

export const ago = (t) => {
  const m = Math.max(0, Math.round((Date.now() - t) / 6e4))
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
}

export const sevTone = (s) => (s === 'High' ? 'r' : s === 'Medium' ? 'y' : 'n')

export const useBy = () => useAuth()?.user?.name ?? 'Unknown'

export const useMe = () => {
  const u = useAuth()?.user
  return { by: u?.name ?? 'Unknown', role: u?.role }
}
