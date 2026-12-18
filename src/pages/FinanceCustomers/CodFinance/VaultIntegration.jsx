import { NETWORK } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { DEP, vaultOf, vaultRetry } from './services/finance.js'
import { RED, useFin } from './components/parts.jsx'

/* ---------- Vault integration ---------- */
export default function VaultIntegration({ readOnly }) {
  const { stations } = useFin()
  const toast = useToast()
  // Credited deposits in scope, plus refund eligibility posted for any return.
  const L = [
    ...DEP.filter((x) => x.st === 'Credited' && stations.includes(x.stn)).map((x) => ({ id: x.id, x, k: 'Bank deposit', amt: x.amt, v: vaultOf(x) })),
    ...NETWORK.returns.filter((r) => r.vlt).map((r) => ({ id: r.id, k: 'Refund eligibility', amt: fo(r.ord)?.val || 0, v: { st: 'Posted', ref: r.vlt } })),
  ]
  return (
    <>
      <PageHead title="Vault integration" sub="Postings from the DMS into Delivez Vault: reference, settlement status and sync errors." />
      <Kpis items={[{ v: L.filter((d) => d.v.st === 'Settled').length, l: 'Settled' }, { v: L.filter((d) => d.v.st === 'Posted').length, l: 'Posted, awaiting settlement' }, { v: L.filter((d) => d.v.st === 'Sync error').length, l: 'Sync errors', tone: 'r' }]} />
      <Card title="Postings">
        {L.length ? (
          <Table cols={['Source', 'Type', 'Amount#', 'Posting reference', 'Settlement', '', '']}>
            {L.map(({ id, x, k, amt, v }) => (
              <tr key={id} className={v.st === 'Sync error' ? RED : ''}>
                <Td className="font-mono">{id}</Td><Td>{k}</Td><Td num>{inr(amt)}</Td><Td className="font-mono">{v.ref || '—'}</Td>
                <Td><Badge tone={v.st === 'Settled' ? 'g' : v.st === 'Posted' ? 'b' : 'r'}>{v.st}</Badge>{v.err && <><br /><small className="text-accent">{v.err}</small></>}</Td>
                <Td>{v.st === 'Sync error' && !readOnly && <Button small variant="primary" onClick={() => { vaultRetry(x); toast('Re-posted to Vault') }}>Retry</Button>}</Td><Td />
              </tr>
            ))}
          </Table>
        ) : <Empty>No credited deposits to post yet. Verify a deposit in Bank deposits first.</Empty>}
      </Card>
    </>
  )
}
