import { useNetwork } from '@/hooks/useNetwork.js'
import { RIDERS } from '@/data/network.js'
import { devOf } from '@/data/security.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { MIN_APP, UNK, devReauth, devRevoke, devWipe, stnLabel, udNo, udOk } from './services/security.js'
import { ago, say, useMe } from './components/shared.jsx'

/* ---------- Device security ---------- */
export default function DeviceSecurity({ readOnly }) {
  const { stations } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const R = stations.flatMap((k) => RIDERS[k].map((r) => [r, k, devOf(r)]))
  const U = UNK.filter((u) => u.st === 'Pending' && stations.includes(u.k))
  return (
    <>
      <PageHead title="Device security" sub="Only company-approved, managed phones can run the crew app. Rooted phones, emulators and unknown devices are blocked, and dispatch skips riders whose phone is not authorised." />
      <Kpis items={[{ v: R.filter((x) => x[2].st === 'Authorised').length, l: 'Authorised', tone: 'g' }, { v: R.filter((x) => x[2].st !== 'Authorised').length, l: 'Blocked', tone: 'r' }, { v: U.length, l: 'Unknown device sign-ins', tone: 'r' }, { v: R.filter((x) => !x[2].mdm).length, l: 'Not in MDM' }, { v: R.filter((x) => x[2].app < MIN_APP).length, l: `App older than ${MIN_APP}`, tone: 'y' }]} />
      {U.length > 0 && (
        <Card title="Unknown device sign-in attempts">
          <Table cols={['Employee', 'Device', 'When', '']}>
            {U.map((u) => <tr key={u.id} className="bg-accent/5"><Td><b>{u.r}</b><br /><small className="text-muted">{stnLabel(u.k)}</small></Td><Td>{u.dev}</Td><Td>{ago(u.t)}</Td><Td>{!readOnly && <div className="flex gap-1.5"><Button small onClick={() => say(toast, udOk(u, by))}>Approve and bind</Button><Button small variant="red" onClick={() => say(toast, udNo(u, by))}>Block</Button></div>}</Td></tr>)}
          </Table>
        </Card>
      )}
      <Card title="Bound devices">
        <Table cols={['Employee', 'Device', 'Model', 'OS · app', 'Integrity', 'MDM', 'Last seen', 'Status', '']}>
          {R.map(([r, k, d]) => (
            <tr key={r} className={d.st !== 'Authorised' ? 'bg-accent/5' : ''}>
              <Td><b>{r}</b><br /><small className="text-muted">{stnLabel(k)}</small></Td>
              <Td className="font-mono text-[13px]">{d.id}</Td>
              <Td>{d.model}</Td>
              <Td>{d.os} · <span className={d.app < MIN_APP ? 'font-semibold text-accent' : ''}>{d.app}</span></Td>
              <Td>{d.root ? <Badge tone="r">Rooted</Badge> : 'Passed'}</Td>
              <Td>{d.mdm ? 'Enrolled' : <Badge tone="r">No</Badge>}</Td>
              <Td>{ago(d.seen)}</Td>
              <Td><Badge tone={d.st === 'Authorised' ? 'g' : 'r'}>{d.st}</Badge></Td>
              <Td>{!readOnly && (
                <div className="flex flex-col items-start gap-1">
                  {d.st === 'Authorised' ? <Button small onClick={() => say(toast, devRevoke(r, by))}>Revoke</Button> : <Button small onClick={() => say(toast, devReauth(r, by))}>Re-authorise</Button>}
                  {d.st !== 'Wiped' && <Button small variant="red" onClick={() => say(toast, devWipe(r, by))}>Remote wipe</Button>}
                </div>
              )}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
