import { useNetwork } from '@/hooks/useNetwork.js'
import { AUDIT, SIGNINS } from '@/data/security.js'
import { Badge, Card, Empty, Grid, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { ago } from './components/shared.jsx'

/* ---------- Access monitoring ---------- */
export default function AccessMonitoring() {
  useNetwork()
  const S = SIGNINS.slice().sort((a, b) => b.t - a.t)
  const D = AUDIT.filter((a) => a.s === 'Denied')
  const fails = Object.entries(S.filter((s) => /Failed/.test(s.r) && Date.now() - s.t < 3600e3 * 6).reduce((g, s) => ((g[s.u] = (g[s.u] || 0) + 1), g), {})).filter(([, n]) => n >= 2)
  return (
    <>
      <PageHead title="Access monitoring" sub="Sign-in attempts and actions blocked by permissions." />
      <Kpis items={[{ v: S.filter((s) => s.r === 'Success').length, l: 'Successful sign-ins', tone: 'g' }, { v: S.filter((s) => /Failed|Blocked/.test(s.r)).length, l: 'Failed or blocked', tone: 'r' }, { v: D.length, l: 'Unauthorised actions blocked', tone: 'y' }, { v: fails.length, l: 'Accounts with repeated failures (6 h)', tone: fails.length ? 'r' : undefined }]} />
      <Grid cols="g2">
        <Card title="Sign-in attempts">
          <Table cols={['User', 'Result', 'Device and location', 'When']}>
            {S.slice(0, 40).map((s, i) => <tr key={i} className={s.r === 'Success' ? '' : 'bg-accent/5'}><Td className="text-[13.5px]">{s.u}</Td><Td><Badge tone={s.r === 'Success' ? 'g' : 'r'}>{s.r}</Badge></Td><Td>{s.d}</Td><Td className="whitespace-nowrap">{ago(s.t)}</Td></tr>)}
          </Table>
        </Card>
        <Card title="Unauthorised access attempts">
          {D.length ? (
            <Table cols={['When', 'User', 'Action', 'Screen']}>
              {D.slice(-30).reverse().map((a, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(a.t)}</Td><Td>{a.by}</Td><Td>{a.a}</Td><Td>{a.v}</Td></tr>)}
            </Table>
          ) : <Empty>No blocked actions yet. Sign in as a role without access and open a restricted module to see one here.</Empty>}
        </Card>
      </Grid>
    </>
  )
}
