import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { day0 } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { SOPS, sopPub } from './services/quality.js'
import { Bar, Sub } from './components/shared.jsx'

/* ---------- SOP library ---------- */
export default function SopLibrary({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const d0 = day0()
  return (
    <>
      <PageHead title="SOP management" sub="Standard operating procedures for each business, with version, owner, review date and how many crew have acknowledged the current version." />
      <Card title="Library">
        <Sub>Publishing a new version resets acknowledgements. Crew must read and accept it in the app before their next shift.</Sub>
        <Table cols={['SOP', 'Title', 'Business', 'Version', 'Owner', 'Next review', 'Acknowledged', '']} empty>
          {SOPS.map((s) => <tr key={s.id} className={s.rev < d0 ? '[&>td]:bg-[#fde8ea]' : ''}><Td className="font-mono">{s.id}</Td><Td><b>{s.n}</b></Td><Td>{s.b}</Td><Td>v{s.v}</Td><Td>{s.own}</Td><Td className={s.rev < d0 + 14 * 864e5 ? 'text-[#b35c00]' : ''}>{fD(s.rev)}</Td><Td><Bar v={s.ack} /></Td><Td>{!readOnly && <Button small onClick={() => toast(sopPub(s))}>Publish new version</Button>}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
