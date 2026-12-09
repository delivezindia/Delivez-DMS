import { useNavigate } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { fo } from '@/data/hub.js'
import { nnSeq } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { Badge, Button, Card, Empty, LinkBtn, PageHead, Table, Td, useToast } from '@/components/ui'
import { RE_UI, kmOf, rtApply, runsIn } from './services/routing.js'
import { useRE } from './components/parts.jsx'

export default function RunSheetOptimiser({ readOnly }) {
  const { stations } = useRE()
  const toast = useToast()
  const navigate = useNavigate()
  const R = runsIn(stations).map((d) => {
    const os = d.ids.map(fo).filter(Boolean)
    return { d, a: kmOf(os), b: kmOf(nnSeq(os)) }
  })
  const sa = R.reduce((x, r) => x + r.a, 0)
  const sb = R.reduce((x, r) => x + r.b, 0)
  const open = R.filter((r) => r.d.st === 'Open')
  const all = () => {
    open.forEach((r) => rtApply(r.d))
    toast(`${open.length} runs optimised`)
  }

  return (
    <>
      <PageHead
        title={`Optimisation could save ${(sa - sb).toFixed(1)} km (${sa ? Math.round(((sa - sb) / sa) * 100) : 0}%)`}
        sub="Compares each run sheet’s current stop order with a nearest-neighbour route from the station."
        actions={!readOnly && <Button variant="yellow" disabled={!open.some((r) => r.a - r.b > 0.05)} onClick={all}>Apply to all open runs</Button>}
      />
      <Card title="Run sheets">
        {R.length ? (
          <Table cols={['Run sheet', 'Rider', 'Stops#', 'Current km#', 'Optimised km#', 'Saving', 'Status', '']}>
            {R.map(({ d, a, b }) => (
              <tr key={d.id}>
                <Td className="font-mono">{d.id}</Td><Td>{d.rider}<br /><small className="text-muted">{STATIONS[d.stn].name}</small></Td><Td num>{d.ids.length}</Td>
                <Td num>{a.toFixed(1)}</Td><Td num>{b.toFixed(1)}</Td>
                <Td>{a - b > 0.05 ? <span className="font-semibold text-ok">{(a - b).toFixed(1)} km · {Math.round(((a - b) / a) * 100)}%</span> : <span className="text-muted">Already optimal</span>}</Td>
                <Td><Badge tone={d.st === 'Open' ? 'y' : 'g'}>{d.st}</Badge></Td>
                <Td><LinkBtn onClick={() => { RE_UI.rtd = d.id; navigate('/routing-engine/run-sheet-routes') }}>Plan</LinkBtn></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No run sheets in this scope</Empty>}
      </Card>
    </>
  )
}
