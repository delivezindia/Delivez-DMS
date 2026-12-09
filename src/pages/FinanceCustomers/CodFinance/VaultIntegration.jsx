import { NETWORK } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { DEP, vaultOf, vaultRetry } from './services/finance.js'
import { useFin } from './components/parts.jsx'

/* ---------- Vault integration ---------- */
export default function VaultIntegration({ readOnly }) {
  const { stations } = useFin()
  const toast = useToast()
  const D = DEP.filter((x) => stations.includes(x.stn) && x.st === 'Credited').map((x) => ({ x, v: vaultOf(x) }))
  const R = NETWORK.returns.filter((r) => r.vlt && stations.includes(r.stn))
  return (
    <>
      <PageHead title="Vault integration" sub="Postings from the DMS into Delivez Vault: reference, settlement status and sync errors." />
      <Kpis items={[{ v: D.filter((d) => d.v.st === 'Settled').length, l: 'Settled' }, { v: D.filter((d) => d.v.st === 'Posted').length, l: 'Posted, awaiting settlement' }, { v: D.filter((d) => d.v.st === 'Sync error').length, l: 'Sync errors', tone: 'r' }]} />
      <Card title="Postings">
        {D.length || R.length ? (
          <Table cols={['Source', 'Type', 'Amount#', 'Posting reference', 'Settlement', '']}>
            {D.map(({ x, v }) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>COD bank deposit</Td><Td num>{inr(x.amt)}</Td><Td className="font-mono">{v.ref ?? '—'}</Td><Td><Badge tone={v.st === 'Settled' ? 'g' : v.st === 'Posted' ? 'b' : 'r'}>{v.st}</Badge>{v.err && <><br /><small className="text-accent">{v.err}</small></>}</Td><Td>{v.st === 'Sync error' && !readOnly && <Button small onClick={() => { vaultRetry(x); toast('Re-posted to Vault') }}>Retry</Button>}</Td></tr>)}
            {R.map((r) => <tr key={r.id}><Td className="font-mono">{r.rawb ?? r.id}</Td><Td>Refund eligibility</Td><Td num>{inr(fo(r.ord)?.val)}</Td><Td className="font-mono">{r.vlt}</Td><Td><Badge tone="b">Posted</Badge></Td><Td /></tr>)}
          </Table>
        ) : <Empty>No credited deposits to post yet. Verify a deposit in Bank deposits first.</Empty>}
      </Card>
    </>
  )
}
