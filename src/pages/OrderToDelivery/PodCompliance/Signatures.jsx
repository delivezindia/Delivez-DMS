import { useEffect, useRef, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Modal, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { SIG, saveSig, sigHas, sigNeed, squig } from './services/pod.js'

function SigPad({ o, onClose, toast }) {
  const ref = useRef(null)
  const [drawn, setDrawn] = useState(false)
  useEffect(() => {
    const c = ref.current
    const x = c.getContext('2d')
    x.lineWidth = 2.5
    x.strokeStyle = '#1f2a7a'
    x.lineCap = 'round'
    let dn = false
    const pt = (ev) => {
      const r = c.getBoundingClientRect()
      return [((ev.clientX - r.left) * c.width) / r.width, ((ev.clientY - r.top) * c.height) / r.height]
    }
    c.onpointerdown = (ev) => {
      dn = true
      c.setPointerCapture(ev.pointerId)
      x.beginPath()
      x.moveTo(...pt(ev))
    }
    c.onpointermove = (ev) => {
      if (!dn) return
      x.lineTo(...pt(ev))
      x.stroke()
      setDrawn(true)
    }
    c.onpointerup = () => (dn = false)
  }, [])
  const clear = () => {
    const c = ref.current
    c.getContext('2d').clearRect(0, 0, c.width, c.height)
    setDrawn(false)
  }
  const save = () => {
    if (!drawn) return toast('Ask the receiver to sign first', true)
    saveSig(o.id, ref.current.toDataURL('image/png'))
    toast('Signature saved')
    onClose()
  }
  return (
    <Modal title={`Signature · ${o.awb}`} onClose={onClose} footer={<><Button onClick={clear}>Clear</Button><Button variant="primary" onClick={save}>Save</Button></>}>
      <p className="mb-2 text-[13.5px] text-muted">Ask {o.pod?.rcv ?? o.cust} to sign below.</p>
      <canvas ref={ref} width="420" height="160" className="w-full max-w-[420px] touch-none rounded-lg border-[1.5px] border-line bg-white" aria-label="Signature pad" />
    </Modal>
  )
}

export default function Signatures({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [cap, setCap] = useState(null)
  const D = orders.filter((o) => o.st === 'DEL' && o.pod && sigNeed(o))
  const miss = D.filter((o) => !sigHas(o))

  return (
    <>
      <PageHead title={`${miss.length} deliveries missing a signature`} sub={`Signatures are required for B2B and for shipments worth ${inr(RULE.sigVal)} or more.`} />
      <Card title="Signature POD">
        {D.length ? (
          <Table cols={['Shipment', 'Value#', 'Received by', 'Signature', '']}>
            {D.map((o) => (
              <tr key={o.id}>
                <Td><AwbLink o={o} /></Td><Td num>{inr(o.val)}</Td><Td>{o.pod.rcv ?? o.cust}</Td>
                <Td>
                  {SIG[o.id] ? <img src={SIG[o.id]} width="110" height="42" alt={`Signature for ${o.awb}`} className="rounded bg-white" />
                    : sigHas(o) ? <svg viewBox="0 0 130 50" width="110" height="42" className="rounded bg-white" role="img" aria-label="Signature from rider app"><path d={squig(o.id)} fill="none" stroke="#1f2a7a" strokeWidth="2" /></svg>
                    : <Badge tone="r">Missing</Badge>}
                </Td>
                <Td>{!sigHas(o) && !readOnly && <Button small onClick={() => setCap(o)}>Capture</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No deliveries need a signature</Empty>}
      </Card>
      {cap && <SigPad o={cap} onClose={() => setCap(null)} toast={toast} />}
    </>
  )
}
