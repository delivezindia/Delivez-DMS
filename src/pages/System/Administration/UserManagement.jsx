import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { USERS, ustOf } from '@/data/admin.js'
import { Badge, Button, Card, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ROLE_KEYS, ST_TONE, invite, roleName, setUst } from './services/admin.js'
import { AdTabs, say, useMe } from './components/shared.jsx'

/* ---------- User management (artifact ad-users) ---------- */
export default function UserManagement({ readOnly }) {
  useNetwork()
  const { by, email } = useMe()
  const toast = useToast()
  const [inv, setInv] = useState(null)
  const go = () => { const r = invite(inv, by); say(toast, r); if (!r.err) setInv(null) }
  const st = (u, v, l) => <Button key={v} small onClick={() => say(toast, setUst(u, v, by, l))}>{l}</Button>
  return (
    <>
      <AdTabs />
      <PageHead title="User management" sub="Invite, activate, suspend and deactivate users. Deactivated users keep their audit history." actions={!readOnly && <Button variant="yellow" onClick={() => setInv({ name: '', email: '', role: ROLE_KEYS[0], scope: '' })}>Invite user</Button>} />
      <Card title="Users">
        <Table cols={['Name', 'Email', 'Role', 'Scope', 'Status', '']}>
          {USERS.map((u) => {
            const s = ustOf(u.email)
            const me = u.email.toLowerCase() === email.toLowerCase()
            return (
              <tr key={u.id}>
                <Td><b>{u.name}</b></Td>
                <Td>{u.email}</Td>
                <Td>{roleName(u.role)}</Td>
                <Td>{u.scope}</Td>
                <Td><Badge tone={ST_TONE[s]}>{s}</Badge></Td>
                <Td>
                  {me ? <small className="text-muted">You</small> : !readOnly && (
                    <div className="flex flex-wrap gap-1.5">
                      {(s === 'Invited' || s === 'Suspended') && st(u, 'Active', 'Activate')}
                      {s === 'Active' && st(u, 'Suspended', 'Suspend')}
                      {s !== 'Deactivated' && st(u, 'Deactivated', 'Deactivate')}
                    </div>
                  )}
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      {inv && (
        <Modal title="Invite user" onClose={() => setInv(null)} footer={<><Button variant="primary" onClick={go}>Send invite</Button><Button onClick={() => setInv(null)}>Cancel</Button></>}>
          <Field label="Name"><input className={inputCls} value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} /></Field>
          <Field label="Email"><input className={inputCls} type="email" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} /></Field>
          <Field label="Role"><select className={inputCls} value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value })}>{ROLE_KEYS.map((k) => <option key={k} value={k}>{roleName(k)}</option>)}</select></Field>
          <Field label="Scope"><input className={inputCls} placeholder="e.g. Bengaluru" value={inv.scope} onChange={(e) => setInv({ ...inv, scope: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  )
}
