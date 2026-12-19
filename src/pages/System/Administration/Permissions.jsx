import { useNetwork } from '@/hooks/useNetwork.js'
import { ALL_MODULES } from '@/config/modules.js'
import { ADMIN_LOCK, permOf } from '@/config/permissions.js'
import { Card, PageHead, useToast } from '@/components/ui'
import { ROLE_KEYS, roleName, setPerm } from './services/admin.js'
import { say } from './components/shared.jsx'

/* ---------- Permissions (artifact ad-perm) ---------- */
const PLAB = { edit: 'Edit', view: 'View', none: 'None' }

export default function Permissions({ readOnly }) {
  useNetwork()
  const toast = useToast()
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
                      <select aria-label={`${roleName(r)} on ${m.name}`} className="w-full rounded-md border-[1.5px] border-line bg-white px-1 py-1 disabled:opacity-70" disabled={readOnly || ADMIN_LOCK(r, m.id)} value={permOf(r, m.id)} onChange={(e) => say(toast, setPerm(r, m.id, e.target.value))}>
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
