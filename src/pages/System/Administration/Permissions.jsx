import { useEffect, useRef, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { USE_API } from '@/config/env.js'
import { ALL_MODULES } from '@/config/modules.js'
import { ADMIN_LOCK, permOf } from '@/config/permissions.js'
import { Card, PageHead, useToast } from '@/components/ui'
import { ROLE_KEYS, roleName, setPerm } from './services/admin.js'
import { say } from './components/shared.jsx'
import { loadRolePerms, setPermRemote } from './services/adminRemote.js'

/* ---------- Permissions (artifact ad-perm) ---------- */
const PLAB = { edit: 'Edit', view: 'View', none: 'None' }

export default function Permissions({ readOnly }) {
  useNetwork()
  const toast = useToast()
  // api mode: levels come from the backend (all roles) and each change is saved there.
  // one save at a time; the selects stay enabled so keyboard focus is never lost (a change during a save is ignored)
  const busy = useRef(false)
  // api mode: nothing can be changed until the server's levels are in (else a save could overwrite them)
  const [loaded, setLoaded] = useState(!USE_API)
  useEffect(() => {
    if (USE_API) loadRolePerms().then(() => setLoaded(true), (e) => toast(e.message, true))
  }, [toast])
  const change = async (r, m, v) => {
    if (!USE_API) return say(toast, setPerm(r, m, v))
    if (busy.current) return
    busy.current = true
    try {
      say(toast, await setPermRemote(r, m, v))
    } finally {
      busy.current = false
    }
  }
  return (
    <>
      <PageHead title="Permissions" sub="What each role can do in each module. “View” shows screens with actions disabled; “None” hides the module. Changes apply immediately." />
      <Card title="Module × role">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-[1] border-b-[1.5px] border-line bg-panel p-2 text-left font-semibold text-muted">Module</th>
                {ROLE_KEYS.map((r) => <th key={r} className="min-w-[104px] border-b-[1.5px] border-line p-2 text-left font-semibold text-muted">{roleName(r)}</th>)}
              </tr>
            </thead>
            <tbody>
              {ALL_MODULES.map((m) => (
                <tr key={m.id} className="border-b border-line">
                  <td className="sticky left-0 z-[1] bg-panel p-2 font-semibold">{m.name}</td>
                  {ROLE_KEYS.map((r) => (
                    <td key={r} className="p-1">
                      <select aria-label={`${roleName(r)} on ${m.name}`} className="w-full rounded-md border-[1.5px] border-line bg-white px-1 py-1 disabled:opacity-70" disabled={readOnly || !loaded || ADMIN_LOCK(r, m.id)} value={permOf(r, m.id)} onChange={(e) => change(r, m.id, e.target.value)}>
                        {Object.entries(PLAB).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Super administrator always keeps Administration so access can’t be lost.</p>
      </Card>
    </>
  )
}
