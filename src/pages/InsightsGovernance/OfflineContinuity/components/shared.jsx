import { useAuth } from '@/context/AuthContext.jsx'

export const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg, !!r.warn))

export const OP = '/offline-continuity/'

export const useBy = () => useAuth()?.user?.name ?? 'Unknown'
