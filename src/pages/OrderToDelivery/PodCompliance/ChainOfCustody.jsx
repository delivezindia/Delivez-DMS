import { useState } from 'react'
import { ST } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Empty, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { POD_UI, custodyChain } from './services/pod.js'

export default function ChainOfCustody() {
  const { orders } = useNetwork()
  const toast = useToast()
  const L = orders.filter((o) => o.awb)
  if (!L.some((o) => o.id === POD_UI.coc)) POD_UI.coc = (L.find((o) => o.st === 'DEL') ?? L[0])?.id ?? ''
  const o = fo(POD_UI.coc)
  const [q, setQ] = useState(o?.awb ?? '')
  if (!o) return <><PageHead title="Chain of custody" /><Empty>No shipments in scope</Empty></>
  const ch = custodyChain(o)
  const look = (v) => {
    const x = fo(v.trim().toUpperCase())
    if (!x) return toast('Shipment not found', true)
    POD_UI.coc = x.id
    bump()
  }

  return (
    <>
      <PageHead
        title={`Chain of custody · ${o.awb}`}
        sub="Every handover from fulfilment centre to customer, with who held the shipment and the seal or scan that proves it. Gaps over 12 hours are flagged."
        actions={
          <label className="flex flex-col gap-1 text-[13.5px] text-muted">AWB
            <input list="cocl" className={`${inputCls} w-[220px] font-mono`} value={q} onChange={(e) => { setQ(e.target.value); if (L.some((x) => x.awb === e.target.value)) look(e.target.value) }} onKeyDown={(e) => e.key === 'Enter' && look(q)} />
            <datalist id="cocl">{L.slice(-80).map((x) => <option key={x.id} value={x.awb} />)}</datalist>
          </label>
        }
      />
      <Card title={`${o.cust} · ${ST[o.st][0]}`}>
        <Table cols={['#', 'Custodian', 'Event', 'Proof', 'When', 'Gap']}>
          {ch.map(({ e, holder, gap }, i) => (
            <tr key={i} className={gap > 12 ? '[&>td]:bg-[#fdeff0]' : ''}>
              <Td>{i + 1}</Td><Td><b>{holder}</b></Td><Td>{ST[e.s]?.[0] ?? e.s}</Td><Td className="text-[13.5px]">{e.note}</Td>
              <Td className="whitespace-nowrap">{fT(e.t)}</Td>
              <Td className={gap > 12 ? 'font-semibold text-accent' : ''}>{i ? `${gap.toFixed(1)} h` : '—'}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
