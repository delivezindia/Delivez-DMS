import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { DEP, depNew, depOk, depPending, depVerify } from './services/finance.js'
import { say, useFin } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBankDeposits } from './components/LiveCash.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function BankDeposits(props) {
  return USE_API ? <LiveBankDeposits {...props} /> : <SampleBankDeposits {...props} />
}

/* ---------- Bank deposits ---------- */
function SampleBankDeposits({ readOnly }) {
  const { stations, drs, user } = useFin()
  const toast = useToast()
  const [ref, setRef] = useState({})
  const P2 = depPending(drs)
  const g = {}
  P2.forEach((d) => (g[d.stn] ??= []).push(d))
  const D = DEP.filter((x) => stations.includes(x.stn)).slice().reverse()
  return (
    <>
      <PageHead title={`${inr(P2.reduce((a, d) => a + d.cash, 0))} cash waiting to be banked`} sub="Cash handed in by riders at closed run sheets, batched per station into bank deposits." />
      <Card title="Ready to deposit">
        <Table empty cols={['Station', 'Run sheets', 'Cash#', '']}>
          {Object.entries(g).map(([k, L]) => <tr key={k}><Td>{dest(k)}</Td><Td className="font-mono text-[13px]">{L.map((d) => d.id).join(', ')}</Td><Td num>{inr(L.reduce((a, d) => a + d.cash, 0))}</Td><Td>{!readOnly && <Button small variant="primary" onClick={() => say(toast, depNew(k, drs))}>Create deposit</Button>}</Td></tr>)}
        </Table>
      </Card>
      <Card title="Deposits">
        <Table empty cols={['Slip', 'Station', 'Amount#', 'Bank', 'Created', 'Status', '']}>
          {D.map((x) => (
            <tr key={x.id}>
              <Td className="font-mono">{x.id}</Td><Td>{STATIONS[x.stn].name}</Td><Td num>{inr(x.amt)}</Td><Td>{x.bank}</Td><Td>{fT(x.t)}</Td>
              <Td><Badge tone={x.st === 'Credited' ? 'g' : 'y'}>{x.st}</Badge></Td>
              <Td>{x.st !== 'Credited' && !readOnly && <Button small onClick={() => say(toast, depOk(x, user.name))}>Mark credited</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Deposit evidence and verification">
        {D.length ? (
          <Table cols={['Slip', 'Amount#', 'Bank reference', 'Receipt', 'Verification']}>
            {D.map((x) => (
              <tr key={x.id}>
                <Td className="font-mono">{x.id}</Td><Td num>{inr(x.amt)}</Td>
                <Td>{x.ref ? <span className="font-mono">{x.ref}</span> : readOnly ? '—' : <input className={`${inputCls} min-h-9 w-40`} placeholder="UTR or slip no." aria-label={`Bank reference for ${x.id}`} value={ref[x.id] ?? ''} onChange={(e) => setRef({ ...ref, [x.id]: e.target.value })} onBlur={() => { if (ref[x.id]?.trim()) { x.ref = ref[x.id].trim(); bump() } }} />}</Td>
                <Td>{x.rcpt ? <span className="text-ok">Attached</span> : !readOnly && <Button small onClick={() => { x.rcpt = Date.now(); bump() }}>Attach</Button>}</Td>
                <Td>{x.ver ? <span className="text-ok">Verified by {x.ver.by}</span> : !readOnly && <Button small variant="primary" disabled={!x.ref || !x.rcpt} onClick={() => say(toast, depVerify(x, user))}>Verify</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No deposits yet</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">A deposit needs the bank reference and the receipt before finance verifies it.</p>
      </Card>
    </>
  )
}
