import { useNetwork } from '@/hooks/useNetwork.js'
import { AUDIT, SIGNINS } from '@/data/security.js'
import { Card, Empty, Grid, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { roleOfName } from './components/shared.jsx'
import { useServerAudit } from './services/auditRemote.js'

/* ---------- Access monitoring ---------- */
export default function AccessMonitoring() {
  useNetwork()
  // api mode: real sign-in attempts from the server trail (roles that can't read it see the built-in list)
  const server = useServerAudit('signins')
  const L = server ?? SIGNINS
  const D = AUDIT.filter((a) => a.s === 'Denied').slice(-20).reverse()
  return (
    <>
      <PageHead title="Access monitoring" sub="Sign-in attempts and actions blocked by permissions." />
      <Kpis items={[{ v: L.filter((l) => l.r === 'Success').length, l: 'Successful sign-ins' }, { v: L.filter((l) => /Failed|Blocked/.test(l.r)).length, l: 'Failed or blocked', tone: 'r' }, { v: D.length, l: 'Unauthorised actions blocked' }]} />
      <Grid cols="g2">
        <Card title="Sign-in attempts">
          <Table cols={['User', 'Result', 'Device and location', 'When']}>
            {L.map((l, i) => <tr key={i} className={l.r === 'Success' ? '' : '[&>td]:bg-[#fde8ea]'}><Td>{l.u}</Td><Td>{l.r}</Td><Td><small>{l.d}</small></Td><Td className="whitespace-nowrap">{fT(l.t)}</Td></tr>)}
          </Table>
        </Card>
        <Card title="Unauthorised access attempts">
          {D.length ? (
            <Table cols={['When', 'Role', 'Action', 'Screen']}>
              {D.map((a, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(a.t)}</Td><Td>{roleOfName(a.by)}</Td><Td>{a.a}</Td><Td className="font-mono text-[13px]">{a.v || ''}</Td></tr>)}
            </Table>
          ) : <Empty>No blocked actions yet. Switch to a restricted role and try an action to see one here.</Empty>}
        </Card>
      </Grid>
    </>
  )
}
