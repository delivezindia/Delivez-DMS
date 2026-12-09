import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Chip, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { capaNew, capaOf, incidentList } from './services/quality.js'
import { say } from './components/shared.jsx'

/* ---------- Incident investigations ---------- */
export default function Incidents({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [f, setF] = useState('open')
  const all = incidentList(orders)
  const L = all.filter((x) => (f === 'open' ? !x.done : true))
  const types = [...new Set(all.map((x) => x.ty))]
  return (
    <>
      <PageHead title="Incident investigations" sub="Damage, loss, tamper, delay and safety incidents in one place, each with a root-cause investigation and corrective action." />
      <Kpis items={types.slice(0, 5).map((t) => ({ v: all.filter((x) => x.ty === t && !x.done).length, l: `${t} · open` }))} />
      <Segment value={f} onChange={setF} items={[['open', 'Open'], ['all', 'All']]} />
      <Card title="Incidents">
        {L.length ? (
          <Table cols={['Ref', 'Type', 'Subject', 'Detail', 'Status', '']}>
            {L.slice(0, 80).map((x) => { const c = capaOf(x.id); return <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td><Chip>{x.ty}</Chip></Td><Td className="font-mono text-[13px]">{x.ref}</Td><Td className="text-[13.5px]">{x.d}</Td><Td>{x.st}</Td><Td>{c ? <Badge tone={c.st === 'Closed' ? 'g' : 'b'}>{c.id} · {c.st}</Badge> : !readOnly && !x.done && <Button small onClick={() => say(toast, capaNew({ src: x.id, issue: `${x.ty}: ${x.d}`, days: 10 }))}>Start root cause</Button>}</Td></tr> })}
          </Table>
        ) : <Empty>No incidents</Empty>}
      </Card>
    </>
  )
}
