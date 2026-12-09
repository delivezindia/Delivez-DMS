import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { ALL_MODULES } from '@/config/modules.js'
import { ADMIN_LOCK, permDefault, permOf } from '@/config/permissions.js'
import { Button, Card, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ROLE_KEYS, modName, overrides, resetPerms, roleName, setPerm } from './services/admin.js'
import { SA_NOTE, say, useMe } from './components/shared.jsx'

/* ---------- Permissions ---------- */
const PLAB = { edit: 'Edit', view: 'View', none: 'None' }

export default function Permissions({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const [q, setQ] = useState('')
  const O = overrides()
  const mods = ALL_MODULES.filter((m) => !q || m.name.toLowerCase().includes(q.toLowerCase()))
  const ro = readOnly || role !== 'super_admin'
  return (
    <>
      <PageHead title="Permissions" sub="What each role can do in each module. View shows screens with actions disabled; None hides the module from the menu. Changes apply immediately to the menu and every screen." actions={!ro && O.length > 0 && <Button onClick={() => say(toast, resetPerms(by, role))}>Reset to role defaults</Button>} />
      {O.length > 0 && (
        <Card title={`${O.length} changes from the role defaults`}>
          <Table cols={['Role', 'Module', 'Default', 'Now']}>
            {O.map((o) => <tr key={o.r + o.m}><Td>{roleName(o.r)}</Td><Td>{modName(o.m)}</Td><Td>{PLAB[o.d]}</Td><Td><b>{PLAB[o.p]}</b></Td></tr>)}
          </Table>
        </Card>
      )}
      <Card title="Module × role" action={<input className={`${inputCls} max-w-xs`} placeholder="Find a module" value={q} onChange={(e) => setQ(e.target.value)} />}>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                <th className="sticky left-0 bg-panel p-1.5 text-left">Module</th>
                {ROLE_KEYS.map((r) => <th key={r} className="min-w-[96px] p-1.5 text-left font-semibold">{roleName(r)}</th>)}
              </tr>
            </thead>
            <tbody>
              {mods.map((m) => (
                <tr key={m.id} className="border-t border-line">
                  <td className="sticky left-0 bg-panel p-1.5 font-semibold">{m.name}</td>
                  {ROLE_KEYS.map((r) => {
                    const p = permOf(r, m.id)
                    const chg = p !== permDefault(r, m.id)
                    return (
                      <td key={r} className="p-1">
                        <select aria-label={`${roleName(r)} on ${m.name}`} className={`w-full rounded-md border-[1.5px] px-1 py-1 ${chg ? 'border-brand bg-brand-soft' : 'border-line bg-white'}`} disabled={ro || ADMIN_LOCK(r, m.id)} value={p} onChange={(e) => say(toast, setPerm(r, m.id, e.target.value, by, role))}>
                          {Object.entries(PLAB).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Highlighted cells differ from the role default. A super administrator always keeps Administration, so access cannot be lost. {ro && SA_NOTE}</p>
      </Card>
    </>
  )
}
