import { useEffect, useRef } from 'react'
import { ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Empty, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { POD_UI, cocFind, cocPick, custodyChain } from './services/pod.js'
import { USE_API } from '@/config/env.js'
import { LiveChainOfCustody } from '@/pages/OrderToDelivery/LiveTracking/components/LiveTracking.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function ChainOfCustody(props) {
  return USE_API ? <LiveChainOfCustody {...props} /> : <SampleChainOfCustody {...props} />
}

// AWB box: looks the shipment up when the entry is committed (the input's native change event:
// Enter, leaving the box or picking from the list), as the artifact.
function AwbBox({ o, L, toast }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    const look = () => {
      const x = cocFind(el.value.trim().toUpperCase())
      if (!x) return toast('Shipment not found', true)
      POD_UI.coc = x.id
      el.value = x.awb
      bump()
    }
    el.addEventListener('change', look)
    return () => el.removeEventListener('change', look)
  }, [toast])
  return (
    <>
      <input ref={ref} list="cocl" aria-label="AWB" className={`${inputCls} w-[220px] font-mono`} defaultValue={o.awb} />
      <datalist id="cocl">{L.slice(-80).map((x) => <option key={x.id} value={x.awb} />)}</datalist>
    </>
  )
}

function SampleChainOfCustody() {
  const { orders } = useNetwork()
  const toast = useToast()
  const L = orders.filter((o) => o.awb)
  const o = cocPick(L)
  if (!o) return <><PageHead title="Chain of custody" /><Empty>No shipments in scope</Empty></>
  const ch = custodyChain(o)

  return (
    <>
      <PageHead
        title={`Chain of custody · ${o.awb}`}
        sub="Every handover from fulfilment centre to customer, with who held the shipment and the seal or scan that proves it. Gaps over 12 hours are flagged."
        actions={<AwbBox key={o.id} o={o} L={L} toast={toast} />}
      />
      <Card title={`${o.cust} · ${ST[o.st][0]}`}>
        <Table cols={['#', 'Custodian', 'Event', 'Proof', 'When', 'Gap']} empty>
          {ch.map(({ e, holder, gap }, i) => (
            <tr key={i} className={gap > 12 ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td>{i + 1}</Td><Td><b>{holder}</b></Td><Td>{ST[e.s]?.[0] ?? e.s}</Td><Td><small className="text-[13.5px]">{e.note}</small></Td>
              <Td className="whitespace-nowrap">{fT(e.t)}</Td>
              <Td className={gap > 12 ? 'font-semibold text-accent' : ''}>{i ? `${gap.toFixed(1)} h` : ''}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
