import { useEffect, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { USE_API } from '@/config/env.js'
import { trackingApi } from '@/services/dmsApi.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Card, LinkBtn, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { PH, phHas, phNeed, phWhy, savePhoto } from './services/pod.js'

// api mode: live deliveries of the last 30 days (same screen and wording); sample mode: the reference screen as it was
export default function Photographs(props) {
  return USE_API ? <LivePhotographs {...props} /> : <SamplePhotographs {...props} />
}

// Downscale to 200 px on the long side and keep as a JPEG data URL.
const shrink = (id, f, toast, after) => {
  if (!f) return
  const r = new FileReader()
  r.onload = () => {
    const im = new Image()
    im.onload = () => {
      const cv = document.createElement('canvas')
      const s = 200 / Math.max(im.width, im.height)
      cv.width = Math.round(im.width * s)
      cv.height = Math.round(im.height * s)
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height)
      savePhoto(id, cv.toDataURL('image/jpeg', 0.6))
      toast('Photo attached')
      after?.()
    }
    im.src = r.result
  }
  r.readAsDataURL(f)
}

const UploadBtn = ({ onFile }) => (
  <label className="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg border-[1.5px] border-line px-2.5 text-sm font-semibold hover:border-ink">
    Upload<input type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files[0])} />
  </label>
)

function LivePhotographs({ readOnly }) {
  const toast = useToast()
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const [, tick] = useState(0)
  const load = () => { setErr(''); trackingApi.photos().then(setD, (e) => setErr(e.message || 'Could not load the photo POD')) }
  useEffect(load, [])
  const rows = d?.rows || []
  const miss = rows.filter((o) => !o.photoRef && !PH[o.orderId])
  return (
    <>
      <PageHead title={`${miss.length} deliveries missing a photo`} sub={`Photos are required for COD of ${inr(d?.photoCod ?? RULE.photoCod)} or more, open-box deliveries and counter pickups.`} />
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <Card title="Photo POD">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Uploaded photos are kept in this browser only.</p>
        <Table cols={['Shipment', 'Why required', 'Photo', '']} empty>
          {rows.map((o, i) => (
            <tr key={`${o.orderId}${i}`}>
              <Td><span className="font-mono">{o.awb || o.orderId}</span>{o.awb && <small className="ml-1 font-mono text-muted">{o.orderId}</small>}</Td><Td>{o.why}</Td>
              <Td>{PH[o.orderId] ? <img src={PH[o.orderId]} width="72" height="54" alt="POD photo" className="h-[54px] w-[72px] rounded-md object-cover" /> : o.photoRef ? <Badge tone="g">From rider app</Badge> : <Badge tone="r">Missing</Badge>}</Td>
              <Td>{!readOnly && <UploadBtn onFile={(f) => shrink(o.orderId, f, toast, () => tick((n) => n + 1))} />}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}

function SamplePhotographs({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const D = orders.filter((o) => o.st === 'DEL' && o.pod && phNeed(o))
  const miss = D.filter((o) => !phHas(o))
  const upload = (o, f) => shrink(o.id, f, toast)

  return (
    <>
      <PageHead title={`${miss.length} deliveries missing a photo`} sub={`Photos are required for COD of ${inr(RULE.photoCod)} or more, open-box deliveries and counter pickups.`} />
      <Card title="Photo POD">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Uploaded photos are kept in this browser only.</p>
        <Table cols={['Shipment', 'Why required', 'Photo', '']} empty>
          {D.map((o) => (
            <tr key={o.id}>
              <Td><AwbLink o={o} /></Td><Td>{phWhy(o)}</Td>
              <Td>{PH[o.id] ? <img src={PH[o.id]} width="72" height="54" alt="POD photo" className="h-[54px] w-[72px] rounded-md object-cover" /> : phHas(o) ? <Badge tone="g">From rider app</Badge> : <Badge tone="r">Missing</Badge>}</Td>
              <Td>{!readOnly && <UploadBtn onFile={(f) => upload(o, f)} />}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
