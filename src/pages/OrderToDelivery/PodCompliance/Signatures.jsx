import { useEffect, useRef, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { USE_API } from '@/config/env.js'
import { trackingApi } from '@/services/dmsApi.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, LinkBtn, Modal, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { SIG, saveSig, sigHas, sigNeed, squig } from './services/pod.js'

// Signature pad, as the artifact sigCap modal: Clear wipes the pad, Save stores what is on it.
function SigPad({ o, onClose, toast }) {
  const ref = useRef(null)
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
    }
    c.onpointerup = () => (dn = false)
  }, [])
  const clear = () => {
    const c = ref.current
    c.getContext('2d').clearRect(0, 0, c.width, c.height)
  }
  const save = () => {
    saveSig(o.id, ref.current.toDataURL('image/png'))
    toast('Signature saved')
    onClose()
  }
  return (
    <Modal title={`Signature · ${o.awb}`} onClose={onClose} footer={<><Button onClick={clear}>Clear</Button><Button variant="primary" onClick={save}>Save</Button></>}>
      <p className="mb-2 text-[13.5px] text-muted">Ask {o.pod.rcv} to sign below.</p>
      <canvas ref={ref} width="420" height="160" className="w-full max-w-[420px] touch-none rounded-lg border-[1.5px] border-line bg-white" aria-label="Signature pad" />
    </Modal>
  )
}

// api mode: live deliveries of the last 30 days (same screen and wording); sample mode: the reference screen as it was
export default function Signatures(props) {
  return USE_API ? <LiveSignatures {...props} /> : <SampleSignatures {...props} />
}

function LiveSignatures({ readOnly }) {
  const toast = useToast()
  const [cap, setCap] = useState(null)
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const load = () => { setErr(''); trackingApi.signatures().then(setD, (e) => setErr(e.message || 'Could not load the signature POD')) }
  useEffect(load, [])
  const rows = d?.rows || []
  const miss = rows.filter((o) => !SIG[o.orderId])
  return (
    <>
      <PageHead title={`${miss.length} deliveries missing a signature`} sub={`Signatures are required for B2B and for shipments worth ${inr(d?.sigVal ?? RULE.sigVal)} or more.`} />
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <Card title="Signature POD">
        <Table cols={['Shipment', 'Value#', 'Received by', 'Signature', '']} empty>
          {rows.map((o, i) => (
            <tr key={`${o.orderId}${i}`}>
              <Td><span className="font-mono">{o.awb || o.orderId}</span>{o.awb && <small className="ml-1 font-mono text-muted">{o.orderId}</small>}</Td><Td num>{inr(o.value)}</Td><Td>{o.receivedBy}</Td>
              <Td>{SIG[o.orderId] ? <img src={SIG[o.orderId]} width="110" height="42" alt="Signature" className="rounded bg-white" /> : <Badge tone="r">Missing</Badge>}</Td>
              <Td>{!SIG[o.orderId] && !readOnly && <Button small onClick={() => setCap({ id: o.orderId, awb: o.awb || o.orderId, pod: { rcv: o.receivedBy } })}>Capture</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {cap && <SigPad o={cap} onClose={() => setCap(null)} toast={toast} />}
    </>
  )
}

function SampleSignatures({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [cap, setCap] = useState(null)
  const D = orders.filter((o) => o.st === 'DEL' && o.pod && sigNeed(o))
  const miss = D.filter((o) => !sigHas(o))

  return (
    <>
      <PageHead title={`${miss.length} deliveries missing a signature`} sub={`Signatures are required for B2B and for shipments worth ${inr(RULE.sigVal)} or more.`} />
      <Card title="Signature POD">
        <Table cols={['Shipment', 'Value#', 'Received by', 'Signature', '']} empty>
          {D.map((o) => (
            <tr key={o.id}>
              <Td><AwbLink o={o} /></Td><Td num>{inr(o.val)}</Td><Td>{o.pod.rcv}</Td>
              <Td>
                {SIG[o.id] ? <img src={SIG[o.id]} width="110" height="42" alt="Signature" className="rounded bg-white" />
                  : sigHas(o) ? <svg viewBox="0 0 130 50" width="110" height="42" className="rounded bg-white" role="img" aria-label="Signature"><path d={squig(o.id)} fill="none" stroke="#1f2a7a" strokeWidth="2" /></svg>
                  : <Badge tone="r">Missing</Badge>}
              </Td>
              <Td>{!sigHas(o) && !readOnly && <Button small onClick={() => setCap(o)}>Capture</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {cap && <SigPad o={cap} onClose={() => setCap(null)} toast={toast} />}
    </>
  )
}
