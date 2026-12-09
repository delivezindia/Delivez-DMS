import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Card, Chip, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { HIER, POLICIES, pendingChecks } from './services/admin.js'
import { SA_NOTE, say, useMe } from './components/shared.jsx'

/* ---------- Approval policies ---------- */
export default function ApprovalPolicies({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const P = POLICIES()
  const ro = readOnly || role !== 'super_admin'
  return (
    <>
      <PageHead title="Approval policies" sub="Maker-checker rules and the approval hierarchy. The person who makes a change can never approve it." />
      <Kpis items={[{ v: P.filter((p) => p[2]).length, l: 'Changes needing a second approver', tone: 'g' }, { v: P.filter((p) => !p[2]).length, l: 'Single approval', tone: P.some((p) => !p[2]) ? 'y' : undefined }, { v: pendingChecks(), l: 'Waiting for a checker', to: '/security-risk/maker-checker' }]} />
      <Card title="Maker-checker">
        <Table cols={['Change', 'Enforced in', 'Requires a second approver']}>
          {P.map(([n, m, on, fn]) => (
            <tr key={n}>
              <Td>{n}</Td>
              <Td className="text-[13.5px]">{m}</Td>
              <Td><label className="flex items-center gap-2"><input type="checkbox" disabled={ro} checked={on} onChange={(e) => say(toast, fn(e.target.checked, by, role))} /> {on ? 'Yes' : <Badge tone="y">Single approval</Badge>}</label></Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Each switch is the same setting the enforcing module uses. {ro && SA_NOTE}</p>
      </Card>
      <Card title="Approval hierarchy">
        <Table cols={['Decision', 'Approval chain']}>
          {HIER.map(([d, c]) => <tr key={d}><Td>{d}</Td><Td>{c.split(' → ').map((x, i) => <span key={x}>{i > 0 && ' → '}<Chip>{x}</Chip></span>)}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
