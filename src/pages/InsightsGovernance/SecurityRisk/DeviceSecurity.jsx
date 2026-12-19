import { useNetwork } from '@/hooks/useNetwork.js'
import { RIDERS } from '@/data/network.js'
import { Badge, Button, Card, Kpis, LinkBtn, PageHead, Table, Td, useToast } from '@/components/ui'
import { UNK, devOf, devReauth, devRevoke, devWipe, stnN, udSet } from './services/security.js'
import { ago, say, useBy } from './components/shared.jsx'

/* ---------- Device security ---------- */
export default function DeviceSecurity({ readOnly }) {
  const { stations } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const R = stations.flatMap((k) => RIDERS[k].map((r) => [r, k, devOf(r)]))
  const U = UNK.filter((u) => u.st === 'Pending')
  return (
    <>
      <PageHead title="Device security" sub="Only company-approved, managed phones can run the crew app. Rooted phones, emulators and unknown devices are blocked." />
      <Kpis items={[{ v: R.filter((x) => x[2].st === 'Authorised').length, l: 'Authorised' }, { v: R.filter((x) => x[2].st !== 'Authorised').length, l: 'Blocked', tone: 'r' }, { v: U.length, l: 'Unknown device sign-ins', tone: 'r' }, { v: R.filter((x) => !x[2].mdm).length, l: 'Not in MDM' }]} />
      {U.length > 0 && (
        <Card title="Unknown device sign-in attempts">
          <Table cols={['Employee', 'Device', 'When', '']}>
            {U.map((u) => (
              <tr key={u.id} className="[&>td]:bg-[#fde8ea]">
                <Td>{u.r}</Td>
                <Td>{u.dev}</Td>
                <Td className="whitespace-nowrap">{ago(u.t)}</Td>
                <Td>{!readOnly && <div className="flex gap-1.5"><Button small onClick={() => say(toast, udSet(u, 'Approved', by))}>Approve and bind</Button><Button small variant="red" onClick={() => say(toast, udSet(u, 'Blocked', by))}>Block</Button></div>}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      <Card title="Bound devices">
        <Table empty cols={['Employee', 'Device', 'Model', 'OS · app', 'Integrity', 'MDM', 'Last seen', 'Status', '']}>
          {R.map(([r, k, d]) => (
            <tr key={r} className={d.st !== 'Authorised' ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td><b>{r}</b><br /><small>{stnN(k)}</small></Td>
              <Td className="font-mono text-[13px]">{d.id}</Td>
              <Td>{d.model}</Td>
              <Td>{d.os} · {d.app}</Td>
              <Td>{d.root ? <span className="font-semibold text-accent">Rooted</span> : 'Passed'}</Td>
              <Td>{d.mdm ? 'Enrolled' : <span className="font-semibold text-accent">No</span>}</Td>
              <Td className="whitespace-nowrap">{ago(d.seen)}</Td>
              <Td><Badge tone={d.st === 'Authorised' ? 'g' : 'r'}>{d.st}</Badge></Td>
              <Td>{!readOnly && (
                <div className="flex items-center gap-2">
                  {d.st === 'Authorised' ? <Button small onClick={() => say(toast, devRevoke(r, by))}>Revoke</Button> : <Button small onClick={() => say(toast, devReauth(r, by))}>Re-authorise</Button>}
                  <LinkBtn className="whitespace-nowrap" onClick={() => say(toast, devWipe(r, by))}>Remote wipe</LinkBtn>
                </div>
              )}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
