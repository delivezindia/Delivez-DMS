import { useNetwork } from '@/hooks/useNetwork.js'
import { ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { fT } from '@/utils/format.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Card, Empty, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ADM_UI, WF_BIZ, WST, setTr, trDef, trOK, wfBreaches } from './services/admin.js'
import { SA_NOTE, say, useMe } from './components/shared.jsx'

/* ---------- Workflow configuration ---------- */
export default function WorkflowConfig({ readOnly }) {
  const { orders } = useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const biz = ADM_UI.wfb
  const br = wfBreaches(orders, biz)
  const ro = readOnly || role !== 'super_admin'
  const nOv = WST.flatMap((a) => WST.map((b) => [a, b])).filter(([a, b]) => a !== b && trOK(biz, a, b) !== trDef(a, b)).length
  return (
    <>
      <PageHead
        title="Workflow configuration"
        sub="Which status changes are allowed for each business. Shipment history in the current scope is checked against it, so a blocked change that still happens shows up below."
        actions={<select className={inputCls} aria-label="Business" value={biz} onChange={(e) => { ADM_UI.wfb = e.target.value; bump() }}>{WF_BIZ.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>}
      />
      <Kpis items={[{ v: WST.flatMap((a) => WST.filter((b) => b !== a && trOK(biz, a, b))).length, l: 'Allowed transitions' }, { v: nOv, l: 'Changed from standard', tone: nOv ? 'y' : undefined }, { v: br.length, l: 'Changes outside the workflow', tone: br.length ? 'r' : 'g' }]} />
      <Card title="Allowed transitions (from row to column)">
        <div className="overflow-x-auto">
          <table className="border-collapse text-[12.5px]">
            <thead>
              <tr><th className="p-1.5 text-left">From \ To</th>{WST.map((s) => <th key={s} className="p-1.5 text-left font-semibold" title={ST[s][0]}>{ST[s][0]}</th>)}</tr>
            </thead>
            <tbody>
              {WST.map((a) => (
                <tr key={a} className="border-t border-line">
                  <td className="p-1.5 font-semibold">{ST[a][0]}</td>
                  {WST.map((b) => (
                    <td key={b} className={`p-1.5 text-center ${a !== b && trOK(biz, a, b) !== trDef(a, b) ? 'bg-brand-soft' : ''}`}>
                      {a === b ? '—' : <input type="checkbox" aria-label={`${ST[a][0]} to ${ST[b][0]}`} disabled={ro} checked={trOK(biz, a, b)} onChange={(e) => say(toast, setTr(biz, a, b, e.target.checked, by, role))} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Highlighted cells differ from the standard workflow. {ro && SA_NOTE}</p>
      </Card>
      <Card title="Changes outside the workflow">
        {br.length ? (
          <Table cols={['Shipment', 'Change', 'When']}>
            {br.slice(0, 40).map((x, i) => <tr key={i}><Td><AwbLink o={x.o} /></Td><Td>{ST[x.a][0]} → {ST[x.b][0]}</Td><Td>{fT(x.t)}</Td></tr>)}
          </Table>
        ) : <Empty>Every status change in the current scope follows the workflow</Empty>}
      </Card>
    </>
  )
}
