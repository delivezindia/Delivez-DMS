import { Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { profName, rAct } from './services/rules.js'
import { bagsOnLane, connH, hubCong, hubNm, hubPairs, hubPick, pairProfile } from './services/routing.js'
import { useRE } from './components/parts.jsx'

export default function HubRouting() {
  const { cityOK } = useRE()
  const P = hubPairs(cityOK)

  return (
    <>
      <PageHead title="Hub routing" sub="Next hop for bags and trips between hubs, with alternate hubs and connection times. Paths are scored with the Hub transfers profile for short hops and the Intercity profile for long ones." />
      <Card title="Lanes">
        {P.length ? (
          <Table cols={['Origin → destination', 'Bags waiting#', 'Next hop', 'Path', 'Transit#', 'Connections', 'Alternate', 'Profile']}>
            {P.map(([a, b]) => {
              const pk = pairProfile(a, b)
              const bags = bagsOnLane(a, b)
              const L = hubPick(a, b, rAct(pk).w, bags)
              const x = L[0]
              const alt = L[1]
              return (
                <tr key={a + b}>
                  <Td><b>{hubNm(a)} → {hubNm(b)}</b></Td>
                  <Td num>{bags}</Td>
                  <Td>{hubNm(x.p[1])}</Td>
                  <Td>{x.p.join(' → ')}<br /><small className="text-muted">score {x.score}</small></Td>
                  <Td num>{x.tot} h</Td>
                  <Td className="text-[13.5px]">{x.mid.length ? x.mid.map((h) => <div key={h}>{h} {connH(h, a)} h wait, {hubCong(h)}% load</div>) : 'Direct'}</Td>
                  <Td className="text-[13.5px]">{alt ? <>{alt.p.join(' → ')}<br /><small className="text-muted">{alt.tot} h · score {alt.score}</small></> : '—'}</Td>
                  <Td>{profName(pk)} v{rAct(pk).v}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No hub lanes in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Connection time is the wait at each intermediate hub for the next scheduled departure. Hub load counts against a path in the score, so a busy hub can push the engine to the alternate path.</p>
      </Card>
    </>
  )
}
