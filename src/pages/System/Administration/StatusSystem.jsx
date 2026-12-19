import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Grid, PageHead, Table, Td } from '@/components/ui'
import { PST, SMACH } from './services/admin.js'
import { PB, PDOT } from './components/shared.jsx'

/* ---------- Universal status system (artifact pf-status) ---------- */
export default function StatusSystem() {
  useNetwork()
  return (
    <>
      <PageHead title="Universal status system" sub="Shared presentation states, used for badges and colours everywhere. Orders, shipments, packages, trips, bags, returns and financial transactions keep their own state machines and map onto these." />
      <Grid>
        <div className="self-start rounded-2xl bg-[#111214] p-4 text-[#f1f1ee]">
          {PST.map(([n, c]) => (
            <div key={n} className="flex items-center justify-between gap-3 border-b border-white/10 py-2 last:border-0">
              <span><i className={`mr-2.5 inline-block size-2 rounded-full align-middle ${PDOT[c]}`} />{n}</span>
              <PB p={n} dark />
            </div>
          ))}
        </div>
        <div>
          {SMACH.map(([n, f]) => (
            <Card key={n} title={`${n} state machine`}>
              <Table cols={['Own state', 'Shown as']}>{f().map(([a, b]) => <tr key={a}><Td>{a}</Td><Td><PB p={b} /></Td></tr>)}</Table>
            </Card>
          ))}
        </div>
      </Grid>
    </>
  )
}
