import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { USERS, ustOf } from '@/data/admin.js'
import { Badge, Button, Card, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { NEXT_ST, ROLE_INFO, ROLE_KEYS, ST_TONE, invite, roleChange, roleName, rolePending, setUst } from './services/admin.js'
import { SA_NOTE, say, useMe } from './components/shared.jsx'

/* ---------- User management ---------- */
export default function UserManagement({ readOnly }) {
  useNetwork()
  const { by, role, email } = useMe()
  const toast = useToast()
  const [inv, setInv] = useState(null)
  const [rc, setRc] = useState(null) // { u, to }
  const ro = readOnly || role !== 'super_admin'
  return (
    <>
      <PageHead title="User management" sub="Invite, activate, suspend and deactivate users. Suspended and deactivated users cannot sign in; deactivated users keep their audit history. Role changes need a second approver." actions={!ro && <Button variant="yellow" onClick={() => setInv({ name: '', email: '', role: 'dispatcher', scope: '' })}>Invite user</Button>} />
      <Kpis items={['Active', 'Invited', 'Suspended', 'Deactivated'].map((s) => ({ v: USERS.filter((u) => ustOf(u.email) === s).length, l: s, tone: ST_TONE[s] === 'n' ? undefined : ST_TONE[s] }))} />
      <Card title="Users">
        <Table cols={['Name', 'Email', 'Role', 'Scope', 'Status', '']}>
          {USERS.map((u) => {
            const st = ustOf(u.email)
            const me = u.email.toLowerCase() === email.toLowerCase()
            const pend = rolePending(u)
            return (
              <tr key={u.id}>
                <Td><b>{u.name}</b></Td>
                <Td className="text-[13.5px]">{u.email}</Td>
                <Td>{roleName(u.role)}{pend && <><br /><Link to="/security-risk/maker-checker"><Badge tone="y">{pend.id} role change pending</Badge></Link></>}</Td>
                <Td>{u.scope}</Td>
                <Td><Badge tone={ST_TONE[st]}>{st}</Badge></Td>
                <Td>
                  {me ? <small className="text-muted">You</small> : !ro && (
                    <div className="flex flex-wrap gap-1.5">
                      {NEXT_ST[st].map((n) => <Button key={n} small variant={n === 'Deactivated' ? 'red' : 'default'} onClick={() => say(toast, setUst(u, n, by, email, role))}>{n === 'Active' ? 'Activate' : n === 'Suspended' ? 'Suspend' : 'Deactivate'}</Button>)}
                      {st !== 'Deactivated' && !pend && <Button small onClick={() => setRc({ u, to: u.role })}>Change role</Button>}
                    </div>
                  )}
                </Td>
              </tr>
            )
          })}
        </Table>
        {ro && <p className="mt-2 text-[13.5px] text-muted">{SA_NOTE}</p>}
      </Card>
      {inv && (
        <Modal title="Invite user" onClose={() => setInv(null)} footer={<><Button onClick={() => setInv(null)}>Cancel</Button><Button variant="primary" onClick={() => { const r = invite(inv, by, role); say(toast, r); if (!r.err) setInv(null) }}>Send invite</Button></>}>
          <div className="grid gap-2.5">
            <Field label="Name"><input className={inputCls} value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} /></Field>
            <Field label="Email"><input className={inputCls} type="email" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} /></Field>
            <Field label="Role"><select className={inputCls} value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value })}>{ROLE_KEYS.map((k) => <option key={k} value={k}>{roleName(k)}</option>)}</select></Field>
            <Field label="Scope (optional)"><input className={inputCls} placeholder={ROLE_INFO[inv.role][1]} value={inv.scope} onChange={(e) => setInv({ ...inv, scope: e.target.value })} /></Field>
            <p className="text-[13.5px] text-muted">The user becomes active the first time they sign in.</p>
          </div>
        </Modal>
      )}
      {rc && (
        <Modal title={`Change role · ${rc.u.name}`} onClose={() => setRc(null)} footer={<><Button onClick={() => setRc(null)}>Cancel</Button><Button variant="primary" onClick={() => { const r = roleChange(rc.u, rc.to, by, email, role); say(toast, r); if (!r.err) setRc(null) }}>Request change</Button></>}>
          <Field label={`New role (now ${roleName(rc.u.role)})`}><select className={inputCls} value={rc.to} onChange={(e) => setRc({ ...rc, to: e.target.value })}>{ROLE_KEYS.map((k) => <option key={k} value={k}>{roleName(k)}</option>)}</select></Field>
          <p className="mt-2 text-[13.5px] text-muted">Sent to Security › Maker-checker. Another person approves it there, then it applies at once, including to an open session.</p>
        </Modal>
      )}
    </>
  )
}
