import { Card, PageHead, Table, Td } from '@/components/ui'
import { profName, rAct } from './services/rules.js'
import { bagsOnLane, connH, hubCong, hubNm, hubPairs, hubPick, pairProfile, scopedWaitBags } from './services/routing.js'
import { useRE } from './components/parts.jsx'

export default function HubRouting() {
  const { orders } = useRE()
  const wb = scopedWaitBags(orders)
  const P = hubPairs(wb)

  return (
    <>
      <PageHead title="Hub routing" sub="Next hop for bags and trips between hubs, with alternate hubs and connection times. Paths are scored with the Hub transfers profile for short hops and the Intercity profile for long ones." />
      <Card title="Lanes">
        <p className="mb-2 text-[13.5px] text-muted">Connection time is the wait at each intermediate hub for the next scheduled departure. Hub load above 100% pushes the engine to the alternate path.</p>
          <Table cols={['Origin → destination', 'Bags waiting#', 'Next hop', 'Path', 'Transit#', 'Connections', 'Alternate', 'Profile']}>
            {P.map(([a, b]) => {
              const pk = pairProfile(a, b)
              const bags = bagsOnLane(a, b, wb)
              const L = hubPick(a, b, rAct(pk).w, bags)
              const x = L[0]
              const alt = L[1]
              return (
                <tr key={a + b}>
                  <Td><b>{hubNm(a)} → {hubNm(b)}</b></Td>
                  <Td num>{bags}</Td>
                  <Td><b>{x.p[1]}</b></Td>
                  <Td className="font-mono"><small>{x.p.join(' → ')}</small><br /><small className="text-muted">score {x.score}</small></Td>
                  <Td num>{x.tot} h</Td>
                  <Td><small>{x.mid.length ? x.mid.map((h, i) => <span key={h}>{i > 0 && <br />}{`${h} ${connH(h, a)} h wait, ${hubCong(h)}% load`}</span>) : 'Direct'}</small></Td>
                  <Td>{alt ? <><small className="font-mono">{alt.p.join(' → ')}</small><br /><small className="text-muted">{alt.tot} h · score {alt.score}</small></> : '—'}</Td>
                  <Td><small>{profName(pk)} v{rAct(pk).v}</small></Td>
                </tr>
              )
            })}
          </Table>
      </Card>
    </>
  )
}
