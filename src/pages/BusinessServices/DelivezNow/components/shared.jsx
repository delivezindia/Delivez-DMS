import { useStoreVersion } from '@/data/store.js'
import { Badge } from '@/components/ui'
import { STT } from '../services/now.js'

export const hm = (t) => new Date(t).toTimeString().slice(0, 5)

export const mins = (t) => Math.round((t - Date.now()) / 6e4)

export const St = ({ o }) => <Badge tone={STT[o.st]}>{o.st}</Badge>

export const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

export const useNow = () => useStoreVersion()
