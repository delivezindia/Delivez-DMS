import { useNetwork } from '@/hooks/useNetwork.js'
import { PRIMARY } from '@/config/permissions.js'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { ROLE_INFO, ROLE_KEYS, TIER, TIER_SCOPE, modName, roleName } from './services/admin.js'
import { useMe } from './components/shared.jsx'

/* ---------- Role-based access control (artifact ad-rbac) ---------- */
// Primary modules as the artifact lists them: Master Data is not shown as a primary module.
const prim = (k) => (PRIMARY[k] === '*' ? 'All modules' : (PRIMARY[k] ?? []).filter((m) => m !== 'master-data').map(modName).join(', '))

export default function RoleAccess() {
  useNetwork()
  const { role } = useMe()
  return (
    <>
      <PageHead title="Role-based access control" sub="Thirteen operational roles. Each has full access to its primary modules and read-only access elsewhere; administration is limited to administrators. Switch your demo role from the profile menu." />
      <Card title="Roles">
        <Table cols={['Role', 'Primary access', 'Data scope', 'Primary modules']}>
          {ROLE_KEYS.map((k) => (
            <tr key={k} className={k === role ? 'bg-brand-soft/60' : ''}>
              <Td><b>{roleName(k)}</b>{k === role && <> <Badge tone="g">You</Badge></>}</Td>
              <Td>{ROLE_INFO[k][1]}</Td>
              <Td className="text-[13px]">{TIER_SCOPE[TIER[k]]}</Td>
              <Td className="text-[13px]">{prim(k)}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
