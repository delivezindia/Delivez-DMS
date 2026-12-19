import { useNetwork } from '@/hooks/useNetwork.js'
import { CFG } from '@/data/admin.js'
import { Cap, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { PRIV, PRIV_F, PRIV_ROLES, REVEALS, privSet } from './services/security.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Data privacy ---------- */
export default function DataPrivacy({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const R = REVEALS.slice(-20).reverse()
  return (
    <>
      <PageHead title="Data privacy" sub="Customer names, phones and addresses are masked by role. Revealing a masked field is logged with the reason, in line with the DPDP Act 2023." />
      <Card title="What each role sees">
        <Table cols={['Role', ...PRIV_F.map((f) => f[1])]}>
          {PRIV_ROLES.map(([r, l]) => (
            <tr key={r}>
              <Td><b>{l}</b></Td>
              {PRIV_F.map(([f]) => {
                const v = PRIV[r][f] ? 'Visible' : 'Masked'
                return <Td key={f}>{readOnly ? v : <label className="flex items-center gap-2"><input type="checkbox" checked={!!PRIV[r][f]} onChange={(e) => say(toast, privSet(r, f, e.target.checked, by, role))} /> {v}</label>}</Td>
              })}
            </tr>
          ))}
        </Table>
        <Cap>Riders reach customers through masked calling; their app shows the address only while the shipment is out for delivery.</Cap>
      </Card>
      <Card title="Retention and rights">
        <Table cols={['Policy', 'Setting']}>
          {[['Shipment personal data kept for', `${CFG.retain ?? 180} days after delivery, then anonymised`], ['Proof-of-delivery photos and signatures', 'Kept 180 days, then deleted'], ['Customer requests (access, correction, erasure)', 'Handled by the Delivez data protection officer within 30 days'], ['Exports with personal data', 'Admin only, logged in the audit trail']].map(([a, b]) => <tr key={a}><Td>{a}</Td><Td>{b}</Td></tr>)}
        </Table>
      </Card>
      <Card title="Reveal log">
        <Table empty cols={['When', 'Shipment', 'Role', 'Reason']}>
          {R.map((r, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(r.t)}</Td><Td className="font-mono text-[13px]">{r.o}</Td><Td>{r.role}</Td><Td>{r.why}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
