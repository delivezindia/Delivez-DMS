import { useCallback, useEffect, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { USE_API } from '@/config/env.js'
import { ALL_MODULES } from '@/config/modules.js'
import { PRIMARY } from '@/config/permissions.js'
import { Badge, Button, Card, Empty, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ROLE_INFO, ROLE_KEYS, TIER, TIER_SCOPE, modName, roleName } from './services/admin.js'
import { TIER_LABEL, createRole, deleteRole, loadRole, loadRoles, saveRoleLevels } from './services/adminRemote.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Role-based access control (artifact ad-rbac) ---------- */
// Primary modules as the artifact lists them: Master Data is not shown as a primary module.
const prim = (k) => (PRIMARY[k] === '*' ? 'All modules' : (PRIMARY[k] ?? []).filter((m) => m !== 'master-data').map(modName).join(', '))
const PLAB = { edit: 'Edit', view: 'View', none: 'None' }
// a custom role's data reach (its cities / hubs are set per person in Users)
const REACH = { admin: 'All cities and hubs', city: 'Cities set per person', stn: 'Hubs set per person', view: 'Read-only across the network' }

export default function RoleAccess({ readOnly }) {
  useNetwork()
  const { role } = useMe()
  return (
    <>
      <PageHead title="Role-based access control" sub="Thirteen operational roles. Each has full access to its primary modules and read-only access elsewhere; administration is limited to administrators. Roles are assigned to people in Users." />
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
      {USE_API && <CustomRoles readOnly={readOnly} me={role} />}
    </>
  )
}

/* ---------- custom roles (api mode): made, changed and removed on the DMS backend ---------- */
function CustomRoles({ readOnly, me }) {
  const toast = useToast()
  const [roles, setRoles] = useState(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState(null) // new role
  const [open, setOpen] = useState(null) // { role, levels } being viewed / edited
  const [del, setDel] = useState(null) // role to delete
  const reload = useCallback(
    () =>
      loadRoles().then(
        (r) => {
          setRoles(r)
          setFailed(false)
        },
        (e) => {
          setFailed(true)
          toast(e.message, true)
        },
      ),
    [toast],
  )
  useEffect(() => {
    reload()
  }, [reload])
  const custom = (roles ?? []).filter((r) => !r.isSystem)

  const run = async (fn, after) => {
    if (busy) return
    setBusy(true)
    try {
      const r = await fn()
      say(toast, r)
      if (!r.err) {
        after?.(r)
        await reload()
      }
    } finally {
      setBusy(false)
    }
  }
  const view = async (k) => {
    try {
      const r = await loadRole(k)
      setOpen({ role: r, levels: Object.fromEntries(ALL_MODULES.map((m) => [m.id, r.permissions?.[m.id] ?? 'none'])) })
    } catch (e) {
      toast(e.message, true)
    }
  }

  return (
    <>
      <Card title="Custom roles" action={!readOnly && <Button small disabled={!roles} onClick={() => setForm({ name: '', description: '', tier: 'city', from: ROLE_KEYS.find((k) => TIER[k] !== 'admin') })}>Create role</Button>}>
        {!roles ? (
          <Empty>{failed ? <>Roles could not be loaded. <button type="button" className="font-bold underline" onClick={reload}>Try again</button></> : 'Loading roles…'}</Empty>
        ) : custom.length ? (
          <Table cols={['Role', 'Data scope', 'Users', '']}>
            {custom.map((r) => (
              <tr key={r.key} className={r.key === me ? 'bg-brand-soft/60' : ''}>
                <Td>
                  <b>{r.name}</b>
                  {r.key === me && <> <Badge tone="g">You</Badge></>}
                  {r.description && <><br /><small className="text-muted">{r.description}</small></>}
                </Td>
                <Td className="text-[13px]">{TIER_LABEL[r.tier]} · {REACH[r.tier]}</Td>
                <Td>{r.users}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1.5">
                    <Button small aria-label={`${readOnly ? 'View' : 'View and edit'} ${r.name}`} onClick={() => view(r.key)}>{readOnly ? 'View' : 'View and edit'}</Button>
                    {!readOnly && <Button small aria-label={`Delete ${r.name}`} disabled={busy} onClick={() => setDel(r)}>Delete</Button>}
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No custom roles yet. Create one when a team needs access that none of the thirteen roles gives.</Empty>
        )}
      </Card>

      {form && (
        <Modal
          title="Create role"
          onClose={() => setForm(null)}
          footer={<><Button variant="primary" disabled={busy} onClick={() => run(() => createRole(form, roles), () => setForm(null))}>Create role</Button><Button onClick={() => setForm(null)}>Cancel</Button></>}
        >
          <Field label="Name"><input className={inputCls} maxLength={120} placeholder="e.g. Hub lead – South" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Description"><input className={inputCls} maxLength={400} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Data scope">
            <select className={inputCls} value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })}>
              {Object.entries(TIER_LABEL).map(([k, l]) => <option key={k} value={k}>{l} · {REACH[k]}</option>)}
            </select>
          </Field>
          <Field label="Start with the module access of">
            <select className={inputCls} value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })}>
              {ROLE_KEYS.map((k) => <option key={k} value={k}>{roleName(k)}</option>)}
            </select>
          </Field>
          <p className="text-[13px] text-muted">Module access can be changed after the role is created. Roles with Administration access can be made only by a super administrator.</p>
        </Modal>
      )}

      {open && (
        <Modal
          title={open.role.name}
          onClose={() => setOpen(null)}
          footer={
            readOnly ? <Button onClick={() => setOpen(null)}>Close</Button> : (
              <><Button variant="primary" disabled={busy} onClick={() => run(() => saveRoleLevels(open.role.key, open.levels), () => setOpen(null))}>Save</Button><Button onClick={() => setOpen(null)}>Cancel</Button></>
            )
          }
        >
          <p className="mb-2 text-sm">
            <b>{TIER_LABEL[open.role.tier]}</b> · {REACH[open.role.tier]} · {open.role.users} user{open.role.users === 1 ? '' : 's'}
            {open.role.description && <><br /><span className="text-muted">{open.role.description}</span></>}
          </p>
          <Table cols={['Module', 'Access']}>
            {ALL_MODULES.map((m) => (
              <tr key={m.id}>
                <Td>{m.name}</Td>
                <Td>
                  <select
                    aria-label={`${open.role.name} on ${m.name}`}
                    className="w-full rounded-md border-[1.5px] border-line bg-white px-1 py-1 disabled:opacity-70"
                    disabled={readOnly}
                    value={open.levels[m.id]}
                    onChange={(e) => setOpen({ ...open, levels: { ...open.levels, [m.id]: e.target.value } })}
                  >
                    {Object.entries(PLAB).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </Td>
              </tr>
            ))}
          </Table>
        </Modal>
      )}

      {del && (
        <Modal
          title="Delete role"
          onClose={() => setDel(null)}
          footer={<><Button variant="red" disabled={busy || del.users > 0} onClick={() => run(() => deleteRole(del.key), () => setDel(null))}>Delete role</Button><Button onClick={() => setDel(null)}>Cancel</Button></>}
        >
          <p className="text-sm">
            Delete <b>{del.name}</b>? {del.users ? `${del.users} user(s) still have this role — move them to another role first (Users › open the person › Role).` : 'Nobody has this role. This cannot be undone.'}
          </p>
        </Modal>
      )}
    </>
  )
}
