import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Card, PageHead, inputCls } from '@/components/ui'
import { ADM_UI, WFSV, WSTN, setTr, trOK } from './services/admin.js'
import { AdTabs, Sw, useMe } from './components/shared.jsx'

/* ---------- Workflow configuration (artifact ad-wfc) ---------- */
export default function WorkflowConfig({ readOnly }) {
  useNetwork()
  const { role } = useMe()
  const sv = ADM_UI.wfcs || WFSV[0]
  const ro = readOnly || role !== 'super_admin'
  return (
    <>
      <AdTabs />
      <PageHead
        title="Workflow configuration"
        sub="Which status changes are allowed for each service. Delivez Now skips hub scanning, so those transitions are off."
        actions={<select className={`${inputCls} w-auto`} aria-label="Service" value={sv} onChange={(e) => { ADM_UI.wfcs = e.target.value; bump() }}>{WFSV.map((x) => <option key={x} value={x}>{x}</option>)}</select>}
      />
      <Card title="Allowed transitions (from row to column)">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-[1] border-b-[1.5px] border-line bg-panel p-2 text-left font-semibold text-muted">From \ To</th>
                {WSTN.map((s) => <th key={s} className="min-w-[76px] border-b-[1.5px] border-line p-2 text-left align-bottom"><small className="font-semibold text-muted">{s}</small></th>)}
              </tr>
            </thead>
            <tbody>
              {WSTN.map((a) => (
                <tr key={a} className="border-b border-line">
                  <td className="sticky left-0 z-[1] whitespace-nowrap bg-panel p-2"><b>{a}</b></td>
                  {WSTN.map((b) => <td key={b} className="p-2">{a === b ? '—' : <Sw label={`${a} to ${b}`} on={trOK(sv, a, b)} disabled={ro} onChange={(on) => setTr(sv, a, b, on)} />}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
