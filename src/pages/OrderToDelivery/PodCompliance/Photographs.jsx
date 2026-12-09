import { useNetwork } from '@/hooks/useNetwork.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { PH, phHas, phNeed, phWhy, savePhoto } from './services/pod.js'

export default function Photographs({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const D = orders.filter((o) => o.st === 'DEL' && o.pod && phNeed(o))
  const miss = D.filter((o) => !phHas(o))
  // Downscale to 200 px on the long side and keep as a JPEG data URL.
  const upload = (o, f) => {
    if (!f) return
    if (!f.type.startsWith('image/')) return toast('Choose an image file', true)
    const r = new FileReader()
    r.onload = () => {
      const im = new Image()
      im.onload = () => {
        const cv = document.createElement('canvas')
        const s = 200 / Math.max(im.width, im.height)
        cv.width = Math.round(im.width * s)
        cv.height = Math.round(im.height * s)
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height)
        savePhoto(o.id, cv.toDataURL('image/jpeg', 0.6))
        toast('Photo attached')
      }
      im.src = r.result
    }
    r.readAsDataURL(f)
  }

  return (
    <>
      <PageHead title={`${miss.length} deliveries missing a photo`} sub={`Photos are required for COD of ${inr(RULE.photoCod)} or more, open-box deliveries and counter pickups.`} />
      <Card title="Photo POD">
        {D.length ? (
          <Table cols={['Shipment', 'Why required', 'Photo', '']}>
            {D.map((o) => (
              <tr key={o.id}>
                <Td><AwbLink o={o} /></Td><Td>{phWhy(o)}</Td>
                <Td>{PH[o.id] ? <img src={PH[o.id]} width="72" height="54" alt={`Delivery photo for ${o.awb}`} className="h-[54px] w-[72px] rounded-md object-cover" /> : phHas(o) ? <Badge tone="g">From rider app</Badge> : <Badge tone="r">Missing</Badge>}</Td>
                <Td>{!readOnly && (
                  <label className="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg border-[1.5px] border-line px-2.5 text-sm font-semibold hover:border-ink">
                    Upload<input type="file" accept="image/*" hidden onChange={(e) => upload(o, e.target.files[0])} />
                  </label>
                )}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No deliveries need a photo</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Uploaded photos are kept in this browser session only.</p>
      </Card>
    </>
  )
}
