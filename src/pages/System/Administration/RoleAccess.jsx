import { useNetwork } from '@/hooks/useNetwork.js'
import { PERM_OVR } from '@/config/permissions.js'
import { USERS, ustOf } from '@/data/admin.js'
import { Badge, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { ROLE_INFO, ROLE_KEYS, editMods, modName, primaryOf, roleName, usersIn } from './services/admin.js'
import { useMe } from './components/shared.jsx'

/* ---------- Role-based access ---------- */
export default function RoleAccess() {
  useNetwork()
  const { role } = useMe()
  return (
    <>
      <PageHead title="Role-based access control" sub="Thirteen operational roles. Each role edits its primary modules and views the rest; Administration is limited to super administrators. Changes made in Permissions show here at once." />
      <Kpis items={[{ v: ROLE_KEYS.length, l: 'Roles' }, { v: USERS.filter((u) => ustOf(u.email) !== 'Deactivated').length, l: 'Users with access' }, { v: Object.keys(PERM_OVR).length, l: 'Permission overrides', tone: Object.keys(PERM_OVR).length ? 'y' : undefined, to: '/administration/permissions' }]} />
      <Card title="Roles">
        <Table cols={['Role', 'Data scope', 'Users#', 'Edits now', 'Primary modules']}>
          {ROLE_KEYS.map((k) => {
            const p = primaryOf(k)
            const ed = editMods(k)
            return (
              <tr key={k} className={k === role ? 'bg-brand-soft/60' : ''}>
                <Td><b>{roleName(k)}</b>{k === role && <> <Badge tone="g">You</Badge></>}</Td>
                <Td className="text-[13.5px]">{ROLE_INFO[k][1]}</Td>
                <Td num>{usersIn(k)}</Td>
                <Td num>{ed.length}</Td>
                <Td className="text-[13px]">{p === '*' ? 'All modules' : p.length ? p.map(modName).join(', ') : 'None · read-only everywhere'}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
