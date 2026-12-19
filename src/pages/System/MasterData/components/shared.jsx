import { useAuth } from '@/context/AuthContext.jsx'

export const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

export const useMe = () => {
  const u = useAuth()?.user
  return { by: u?.name ?? 'Unknown', role: u?.role }
}
