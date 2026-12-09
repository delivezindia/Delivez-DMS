import { STATIONS } from '@/config/scope.js'
import { StatusBadge } from '@/components/ui/Badge.jsx'
import { bump } from '@/data/store.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { RE_UI, planRun, rtApply, runsIn } from './services/routing.js'
import { RunMap, selCls, useRE } from './components/parts.jsx'

export default function RunSheetRoutes({ readOnly }) {
  const { stations } = useRE()
  const toast = useToast()
  const D = runsIn(stations).slice().reverse()
  if (!D.length) return <><PageHead title="Route planning" sub="Stop sequence and timings for each run sheet." /><Empty>No run sheets in this scope</Empty></>
  if (!D.some((d) => d.id === RE_UI.rtd)) RE_UI.rtd = (D.find((d) => d.st === 'Open') ?? D[0]).id
  const d = D.find((x) => x.id === RE_UI.rtd)
  const { rows, opt, kc, ko } = planRun(d)
  const save = kc - ko

  return (
    <>
      <PageHead
        title={`Route ${d.id}: ${opt.length} stops, ${ko.toFixed(1)} km`}
        sub="Planned stop order for a rider run, starting and ending at the station. Distances are straight-line estimates × 1.3 road factor."
        actions={
          <label className="flex flex-col gap-1 text-[13.5px] text-muted">Run sheet
            <select className={selCls} value={d.id} onChange={(e) => { RE_UI.rtd = e.target.value; bump() }}>
              {D.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.rider} · {STATIONS[x.stn].name} ({x.st})</option>)}
            </select>
          </label>
        }
      />
      <div className="mb-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] [&>section]:mb-0">
        <Card title="Stops in planned order">
          <Table cols={['#', 'Shipment', 'Customer', 'PIN', 'Leg km#', 'ETA', 'Status']}>
            {rows.map(({ o, leg, eta }, i) => (
              <tr key={o.id}>
                <Td>{i + 1}</Td><Td><AwbLink o={o} /></Td><Td>{o.cust}{o.slot && <><br /><small className="text-muted">{o.slot}</small></>}</Td>
                <Td className="font-mono">{o.pin}</Td><Td num>{leg.toFixed(1)}</Td><Td className="whitespace-nowrap">{fT(eta)}</Td><Td><StatusBadge st={o.st} /></Td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Current sheet order: {kc.toFixed(1)} km. Planned order: {ko.toFixed(1)} km{save > 0.05 ? ` · saves ${save.toFixed(1)} km` : ''}. 18 km/h average, 6 min per stop.</p>
          {save > 0.05 && d.st === 'Open' && !readOnly && <Button variant="yellow" className="mt-2" onClick={() => { rtApply(d); toast(`${d.id} re-sequenced`) }}>Apply planned order</Button>}
        </Card>
        <Card title="Map">
          <RunMap seq={opt} />
          <p className="mt-2 text-[13.5px] text-muted">Schematic. Black square is {STATIONS[d.stn].name}; yellow out, green delivered, red failed.</p>
        </Card>
      </div>
    </>
  )
}
