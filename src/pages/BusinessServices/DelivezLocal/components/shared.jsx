import { Badge } from '@/components/ui'
import { LMB } from '../services/local.js'

export const St = ({ s }) => <Badge tone={LMB[s] ?? 'y'}>{s}</Badge>

export const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))
