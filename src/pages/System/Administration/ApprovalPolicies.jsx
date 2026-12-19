import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Chip, PageHead, Table, Td, useToast } from '@/components/ui'
import { AP_L, HIER, apOn, setApE } from './services/admin.js'
import { AdTabs, Sw, say, useMe } from './components/shared.jsx'

/* ---------- Approval policies (artifact ad-appr) ---------- */
export default function ApprovalPolicies({ readOnly }) {
  useNetwork()
  const { role } = useMe()
  const toast = useToast()
  const ro = readOnly || role !== 'super_admin'
  return (
    <>
      <AdTabs />
      <PageHead title="Approval policies" sub="Maker-checker rules and the approval hierarchy. The person who makes a change can never approve it." />
      <Card title="Maker-checker">
        <Table cols={['Change', 'Requires a second approver']}>
          {AP_L.map(([k, l]) => <tr key={k}><Td>{l}</Td><Td><Sw label={l} on={apOn(k)} disabled={ro} onChange={(on) => say(toast, setApE(k, on))} /></Td></tr>)}
        </Table>
      </Card>
      <Card title="Approval hierarchy">
        <Table cols={['Decision', 'Approval chain']}>
          {HIER.map(([d, c]) => <tr key={d}><Td>{d}</Td><Td>{c.split(' → ').map((x, i) => <span key={x}>{i > 0 && ' → '}<Chip>{x}</Chip></span>)}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
