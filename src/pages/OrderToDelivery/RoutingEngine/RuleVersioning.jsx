import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { RVER, RWK, canEdit, rWork, rsActivate, rsApprove, rsDiscard, rsRoll, ruleRole, wNorm } from './services/rules.js'
import { RE_UI } from './services/routing.js'
import { ProfileTabs, useRE } from './components/parts.jsx'

const TONE = { Active: 'g', Approved: 'b', Draft: 'y', Retired: 'n' }

export default function RuleVersioning({ readOnly }) {
  const { user } = useRE()
  const toast = useToast()
  const k = RE_UI.rsp
  const L = RVER[k].slice().sort((a, b) => b.v - a.v)
  const can = !readOnly && canEdit(user.role)
  const admin = !readOnly && ruleRole(user.role) === 'admin'
  const res = (r) => r.err ? toast(r.err, true) : r.msg && toast(r.msg)

  return (
    <>
      <PageHead title="Rule versioning" sub="Every change to a routing profile is a new version: draft, approved, active, and earlier versions kept for rollback." />
      <ProfileTabs />
      <Card title="Versions">
        <p className="mb-2 text-[13.5px] text-muted">Draft → approved by someone other than the author → activated by the network admin. Activating retires the previous active version, which stays available for rollback.</p>
        <Table cols={['Version', 'Status', 'Weights', 'Created by', 'Approved by', 'Note', '']}>
          {L.map((v) => (
            <tr key={v.v}>
              <Td><b>v{v.v}</b><br /><small className="text-muted">{fT(v.t)}</small></Td>
              <Td><Badge tone={TONE[v.st]}>{v.st === 'Retired' ? 'Rollback available' : v.st}</Badge></Td>
              <Td><small>{RWK.map(([f, l]) => `${l} ${Math.round(wNorm(v.w).n[f] * 100)}%`).join(' · ')}</small></Td>
              <Td>{v.by}</Td><Td>{v.ap || '—'}</Td><Td><small>{v.note}</small></Td>
              <Td className="whitespace-nowrap">
                <div className="flex flex-wrap gap-1.5">
                  {v.st === 'Draft' && can && <><Button small variant="primary" onClick={() => res(rsApprove(k, user))}>Approve</Button><Button small onClick={() => res(rsDiscard(k))}>Discard</Button></>}
                  {v.st === 'Approved' && admin && <Button small variant="yellow" onClick={() => res(rsActivate(k, user))}>Activate</Button>}
                  {v.st === 'Retired' && admin && !rWork(k) && <Button small onClick={() => res(rsRoll(k, v.v, user))}>Roll back to v{v.v}</Button>}
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
