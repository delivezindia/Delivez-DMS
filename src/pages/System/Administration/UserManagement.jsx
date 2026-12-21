import { useCallback, useEffect, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { USERS, ustOf } from '@/data/admin.js'
import { Badge, Button, Card, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { USE_API } from '@/config/env.js'
import { ROLE_KEYS, ST_TONE, invite, roleName, setUst } from './services/admin.js'
import { fT } from '@/utils/format.js'
import { findAccount, inviteRemote, loadRoles, loadUserDetail, loadUsers, setRoleRemote, setUstRemote } from './services/adminRemote.js'
import { AdTabs, say, useMe } from './components/shared.jsx'

/* ---------- User management (artifact ad-users) ---------- */
export default function UserManagement({ readOnly }) {
  useNetwork()
  const { by, email, id: myId } = useMe()
  const toast = useToast()
  const [inv, setInv] = useState(null)
  // api mode: the users who hold DMS access, from the backend; demo mode: the dummy store.
  const [remote, setRemote] = useState(null)
  const [busy, setBusy] = useState(false)
  const reload = useCallback(() => loadUsers().then(setRemote, (e) => toast(e.message, true)), [toast])
  useEffect(() => { if (USE_API) reload() }, [reload])
  // api mode: custom roles (Role-based access) can be given too; a name opens that person's access record
  const [custom, setCustom] = useState([])
  useEffect(() => {
    if (USE_API) loadRoles().then((r) => setCustom(r.filter((x) => !x.isSystem).map((x) => x.key)), () => {})
  }, [])
  const roleKeys = USE_API ? [...ROLE_KEYS, ...custom] : ROLE_KEYS
  const [detail, setDetail] = useState(null)
  const openDetail = async (u) => {
    try {
      const d = await loadUserDetail(u.id)
      setDetail({ ...d, pick: d.role })
    } catch (e) {
      toast(e.message, true)
    }
  }
  const act = async (fn) => {
    if (busy) return null
    setBusy(true)
    try {
      const r = await fn()
      say(toast, r)
      if (!r.err) await reload()
      return r
    } finally {
      setBusy(false)
    }
  }
  const go = async () => {
    // api mode: "Send invite" right after typing the e-mail — fill the name from the account first
    let v = inv
    if (USE_API && !v.name.trim()) {
      const a = await findAccount(v.email)
      if (a?.name) {
        v = { ...v, name: a.name }
        setInv(v)
      } else if (!a && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email.trim())) {
        // access goes only to an existing account: say so instead of "Name is required"
        toast('No account uses this email. Access can be given only to an existing account.', true)
        return
      }
    }
    const r = USE_API ? await act(() => inviteRemote(v)) : invite(v, by)
    if (!USE_API) say(toast, r)
    if (r && !r.err) setInv(null)
  }
  // api mode: access goes to an existing account — its name fills an empty Name field once the e-mail is typed
  const fillName = async () => {
    if (!USE_API || !inv || inv.name.trim()) return
    const typed = inv.email
    const a = await findAccount(typed)
    if (a?.name) setInv((cur) => (cur && !cur.name.trim() && cur.email === typed ? { ...cur, name: a.name } : cur))
  }
  const st = (u, v, l) => <Button key={v} small disabled={busy} onClick={() => (USE_API ? act(() => setUstRemote(u, v)) : say(toast, setUst(u, v, by, l)))}>{l}</Button>
  const list = USE_API ? (remote ?? []) : USERS
  return (
    <>
      <AdTabs />
      <PageHead title="User management" sub="Invite, activate, suspend and deactivate users. Deactivated users keep their audit history." actions={!readOnly && <Button variant="yellow" onClick={() => setInv({ name: '', email: '', role: ROLE_KEYS[0], scope: '' })}>Invite user</Button>} />
      <Card title="Users">
        <Table cols={['Name', 'Email', 'Role', 'Scope', 'Status', '']}>
          {list.map((u) => {
            const s = USE_API ? u.status : ustOf(u.email)
            const me = USE_API ? u.id === myId : u.email.toLowerCase() === email.toLowerCase()
            return (
              <tr key={u.id}>
                <Td>{USE_API ? <button type="button" className="text-left font-bold hover:underline" onClick={() => openDetail(u)}>{u.name}</button> : <b>{u.name}</b>}</Td>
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
        <Modal title="Invite user" onClose={() => setInv(null)} footer={<><Button variant="primary" disabled={busy} onClick={go}>Send invite</Button><Button onClick={() => setInv(null)}>Cancel</Button></>}>
          <Field label="Name"><input className={inputCls} value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} /></Field>
          <Field label="Email"><input className={inputCls} type="email" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} onBlur={fillName} /></Field>
          <Field label="Role"><select className={inputCls} value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value })}>{roleKeys.map((k) => <option key={k} value={k}>{roleName(k)}</option>)}</select></Field>
          <Field label="Scope"><input className={inputCls} placeholder="e.g. Bengaluru" value={inv.scope} onChange={(e) => setInv({ ...inv, scope: e.target.value })} /></Field>
        </Modal>
      )}
      {detail && (
        <Modal
          title={detail.name}
          onClose={() => setDetail(null)}
          footer={
            readOnly || detail.id === myId ? <Button onClick={() => setDetail(null)}>Close</Button> : (
              <>
                <Button variant="primary" disabled={busy || detail.pick === detail.role} onClick={async () => { const r = await act(() => setRoleRemote(detail, detail.pick)); if (r && !r.err) setDetail(null) }}>Save role</Button>
                <Button onClick={() => setDetail(null)}>Close</Button>
              </>
            )
          }
        >
          <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-muted">Email</dt><dd>{detail.email || '—'}</dd>
            <dt className="text-muted">Mobile</dt><dd>{detail.mobile}</dd>
            <dt className="text-muted">Employee ID</dt><dd>{detail.employeeId}</dd>
            <dt className="text-muted">Role</dt>
            <dd>
              {readOnly || detail.id === myId ? roleName(detail.role) : (
                <select aria-label="Role" className={inputCls} value={detail.pick} onChange={(e) => setDetail({ ...detail, pick: e.target.value })}>
                  {[...new Set([...roleKeys, detail.role])].map((k) => <option key={k} value={k}>{roleName(k)}</option>)}
                </select>
              )}
            </dd>
            <dt className="text-muted">Scope</dt><dd>{detail.scope}</dd>
            <dt className="text-muted">Status</dt><dd><Badge tone={ST_TONE[detail.status]}>{detail.status}</Badge>{!detail.accountActive && <> <Badge tone="r">Account off</Badge></>}</dd>
            {detail.since && <><dt className="text-muted">Access given</dt><dd>{fT(detail.since)}</dd></>}
            {detail.updated && <><dt className="text-muted">Last changed</dt><dd>{fT(detail.updated)}</dd></>}
            {detail.note && <><dt className="text-muted">Note</dt><dd>{detail.note}</dd></>}
          </dl>
        </Modal>
      )}
    </>
  )
}
