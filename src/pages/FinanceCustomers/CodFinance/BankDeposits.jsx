import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { DEP, depNew, depPending, depVerify } from './services/finance.js'
import { say, useFin } from './components/parts.jsx'

/* ---------- Bank deposits ---------- */
export default function BankDeposits({ readOnly }) {
  const { stations, user } = useFin()
  const toast = useToast()
  const [ref, setRef] = useState({})
  const P2 = depPending(stations)
  const D = DEP.filter((x) => stations.includes(x.stn)).slice().reverse()
  return (
    <>
      <PageHead title={`${inr(P2.reduce((a, d) => a + d.cash, 0))} cash waiting to be banked`} sub="Cash handed in by riders at closed run sheets, batched per station into bank deposits." />
      <Card title="Ready to deposit">
        {P2.length ? (
          <Table cols={['Station', 'Run sheets', 'Cash#', '']}>
            {stations.filter((k) => P2.some((d) => d.stn === k)).map((k) => { const L = P2.filter((d) => d.stn === k); return <tr key={k}><Td>{STATIONS[k].name}</Td><Td className="font-mono text-[13px]">{L.map((d) => d.id).join(', ')}</Td><Td num>{inr(L.reduce((a, d) => a + d.cash, 0))}</Td><Td>{!readOnly && <Button small variant="primary" onClick={() => say(toast, depNew(k, stations))}>Create deposit</Button>}</Td></tr> })}
          </Table>
        ) : <Empty>Nothing waiting to be banked</Empty>}
      </Card>
      <Card title="Deposits">
        {D.length ? (
          <Table cols={['Slip', 'Station', 'Amount#', 'Bank', 'Created', 'Bank reference', 'Receipt', 'Status']}>
            {D.map((x) => (
              <tr key={x.id}>
                <Td className="font-mono">{x.id}</Td><Td>{STATIONS[x.stn].name}</Td><Td num>{inr(x.amt)}</Td><Td>{x.bank}</Td><Td>{fT(x.t)}</Td>
                <Td>{x.ref || (readOnly ? '—' : <input className={`${inputCls} min-h-9 w-36`} placeholder="UTR or slip no." value={ref[x.id] ?? ''} onChange={(e) => setRef({ ...ref, [x.id]: e.target.value })} onBlur={() => { if (ref[x.id]?.trim()) { x.ref = ref[x.id].trim(); bump() } }} />)}</Td>
                <Td>{x.rcpt ? <span className="text-ok">Attached</span> : !readOnly && <Button small onClick={() => { x.rcpt = Date.now(); bump() }}>Attach</Button>}</Td>
                <Td>{x.ver ? <Badge tone="g">Verified by {x.ver.by}</Badge> : <><Badge tone="y">{x.st}</Badge>{!readOnly && <Button small variant="primary" className="ml-1.5" disabled={!x.ref || !x.rcpt} onClick={() => say(toast, depVerify(x, user))}>Verify</Button>}</>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No deposits yet</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">A deposit needs the bank reference and the receipt before finance verifies it and marks it credited.</p>
      </Card>
    </>
  )
}
