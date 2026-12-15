import { useState } from 'react'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { RBINS, binSug, itemOf, rcGo } from './services/returns.js'
import { RLink, selCls, useRR } from './components/parts.jsx'

export default function ReturnClosure({ readOnly }) {
  const { R, user } = useRR()
  const toast = useToast()
  const [disp, setDisp] = useState({})
  const L = R.filter((r) => ['Received at FC', 'Return closed', 'QC failed'].includes(r.st) && !r.cl)
  const C = R.filter((r) => r.cl).slice(-10).reverse()

  return (
    <>
      <PageHead title="Return closure" sub="Final disposition and operational closure for each return." />
      <Card title="To close">
        {L.length ? (
          <Table cols={['Reverse ID', 'Item', 'QC', 'Disposition', '']}>
            {L.map((r) => {
              const d = disp[r.id] ?? binSug(r)
              return (
                <tr key={r.id}>
                  <Td><RLink r={r} /></Td><Td><small>{itemOf(r)}</small></Td><Td>{r.qc2 ? r.qc2.res : 'Pass (WMS)'}</Td>
                  <Td><select className={selCls} value={d} disabled={readOnly} onChange={(e) => setDisp({ ...disp, [r.id]: e.target.value })} aria-label="Disposition">{RBINS.map((x) => <option key={x}>{x}</option>)}</select></Td>
                  <Td>{!readOnly && <Button small variant="primary" onClick={() => { rcGo(r, d, user.name); toast(`${r.rawb} closed · ${d}`) }}>Close</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>Nothing to close</Empty>}
      </Card>
      <Card title="Closed">
        {C.length ? (
          <Table cols={['Reverse ID', 'Disposition', 'Closed']}>
            {C.map((r) => <tr key={r.id}><Td><RLink r={r} /></Td><Td>{r.cl.d}</Td><Td>{fT(r.cl.t)} · {r.cl.by}</Td></tr>)}
          </Table>
        ) : <Empty>None yet</Empty>}
      </Card>
    </>
  )
}
