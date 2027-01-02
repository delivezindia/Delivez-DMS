import { USE_API } from '@/config/env.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { dest, tripOrders, tripWt } from '@/data/hub.js'
import { Badge, Button, Card, Empty, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, fmtN, inr, plural } from '@/utils/format.js'
import { cgOf } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { RAX, matchVehicle, tripKm, vehCands } from './services/resource.js'
import { KV, Pipeline, TripSelect, UBar, hubLabel, useRA } from './components/parts.jsx'
import { LiveVehicleMatching } from './components/LiveResource.jsx'

export default function VehicleMatching(props) {
  return USE_API ? <LiveVehicleMatching {...props} /> : <SampleVehicleMatching {...props} />
}

function SampleVehicleMatching({ readOnly }) {
  const { T, t } = useRA()
  const { user } = useAuth()
  const toast = useToast()
  const head = <><PageHead title="Vehicle matching" sub="Ranks own and market vehicles for each trip. Capacity, documents, cargo needs and availability are hard rules; cost, readiness and fill decide the order." actions={<TripSelect T={T} t={t} />} /><Pipeline T={T} cur="vehicle-matching" /></>
  if (!t) return <>{head}<Empty>No planned trips to match</Empty></>
  const C = vehCands(t)
  const x = RAX(t.id)
  const cargo = [...new Set(tripOrders(t).map(cgOf))].filter((c) => c !== 'General')

  return (
    <>
      {head}
      <Grid cols="g21">
        <Card title={`Candidates for ${t.id}`}>
          <Sub>Cost is the estimated trip cost for this lane.</Sub>
          <Table cols={['Vehicle', 'Type', 'Ownership', 'Fill', 'Cost#', 'Ready', 'Score', '']}>
            {C.map((c, i) => (
              <tr key={c.id} className={c.hard.length ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td><b className="font-mono">{c.id}</b>{c.hard.length ? <><br /><small className="text-accent">{c.hard.join(' · ')}</small></> : c.soft.length > 0 && <><br /><small>{c.soft.join(' · ')}</small></>}</Td>
                <Td>{c.t}<br /><small>{fmtN(c.cap)} kg</small></Td>
                <Td><small>{c.own}{c.k === 'spot' && ` · ★ ${c.rating}`}</small></Td>
                <Td className="min-w-[80px]"><UBar u={Math.min(100, c.fill)} /></Td>
                <Td num>{inr(c.cost)}</Td>
                <Td className={c.late ? 'text-accent' : ''}>{c.ready ? fT(c.ready) : '—'}{c.late && <><br /><small>after departure</small></>}</Td>
                <Td>{c.hard.length ? <Badge tone="r">Not eligible</Badge> : <b>{c.score}</b>}</Td>
                <Td>{!readOnly && !c.hard.length && (x.veh === c.id ? <Badge tone="g">Matched</Badge> : <Button small variant={i === 0 ? 'primary' : 'default'} onClick={() => { matchVehicle(t, c, user?.roleLabel ?? 'Ops user'); toast(c.k === 'spot' ? `${c.vend} ${c.t} booked for ${t.id}: ${t.veh}` : `${c.id} matched to ${t.id}`) }}>{c.k === 'spot' ? 'Book' : 'Match'}</Button>)}</Td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="Trip requirements">
          <KV rows={[
            ['Lane', `${hubLabel(t.fc)} → ${dest(t.to)} · ${t.kind}`], ['Distance', `${fmtN(tripKm(t))} km · ${t.hrs} h`],
            ['Load', `${fmtN(tripWt(t))} kg · ${plural((t.mfs || []).length, 'bag')}`], ['Special cargo', cargo.join(', ') || 'None'],
            ['Departs', fT(t.etd)], ['Current vehicle', x.veh ? <><b>{t.veh}</b> · {t.vt}<br /><small>Matched by {x.vby}{x.vend ? ` · ${x.vend}` : ''}</small></> : `${t.veh} (provisional)`],
          ]} />
        </Card>
      </Grid>
    </>
  )
}
