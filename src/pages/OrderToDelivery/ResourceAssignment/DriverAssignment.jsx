import { USE_API } from '@/config/env.js'
import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { HUBS } from '@/data/network.js'
import { SCAN, crewId } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { RAX, daysTo, drvCands, raNeedCo, raVehOk } from './services/resource.js'
import { KV, Pipeline, TripSelect, useRA } from './components/parts.jsx'
import { LiveDriverAssignment } from './components/LiveResource.jsx'

export default function DriverAssignment(props) {
  return USE_API ? <LiveDriverAssignment {...props} /> : <SampleDriverAssignment {...props} />
}

function SampleDriverAssignment({ readOnly }) {
  const { T, t } = useRA()
  const { user } = useAuth()
  const toast = useToast()
  const head = <><PageHead title="Driver assignment" sub="Assigns qualified, rested drivers. Licence class, validity, dangerous-goods certification and the 11-hour driving limit are hard rules. Trips over 10 hours need a second driver." actions={<TripSelect T={T} t={t} />} /><Pipeline T={T} cur="driver-assignment" /></>
  if (!t) return <>{head}<Empty>No planned trips</Empty></>
  const C = drvCands(t)
  const x = RAX(t.id)
  const co = raNeedCo(t)
  const assign = (d) => {
    if (t.drv2 === d.n) t.drv2 = ''
    t.drv = d.n
    t.ph = d.ph
    Object.assign(x, { drv: 1, dby: user?.roleLabel ?? 'Ops user' })
    const s = SCAN[`o${t.id}`]
    if (s) {
      s.cu = 0
      s.drv = ''
    }
    bump()
    toast(`${d.n} assigned to ${t.id}; notified on the Delivez Crew app`)
  }

  return (
    <>
      {head}
      {!raVehOk(t) && <p className="mb-3 text-[13.5px] text-muted">Vehicle not matched yet. <Link to="/resource-assignment/vehicle-matching" className="font-semibold text-info hover:underline">Match a vehicle</Link> first so the licence check uses the right vehicle.</p>}
      <Grid cols="g21">
        <Card title={`Drivers for ${t.id}`}>
          <Table cols={['Driver', 'Licence', 'Home hub', 'Driven in 24 h#', 'Skills', 'Rating#', 'Score', '']}>
            {C.map((d, i) => (
              <tr key={d.n} className={d.hard.length ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td><b>{d.n}</b> <small className="font-mono">{d.id}</small>{d.hard.length ? <><br /><small className="text-accent">{d.hard.join(' · ')}</small></> : d.soft.length > 0 && <><br /><small>{d.soft.join(' · ')}</small></>}</Td>
                <Td>{d.lic}<br /><small className={daysTo(d.exp) < 30 ? 'text-accent' : ''}>valid to {fD(new Date(d.exp).getTime())}</small></Td>
                <Td>{HUBS[d.home].name}</Td><Td num>{d.hrs} h</Td><Td><small>{d.sk.join(', ') || '—'}</small></Td><Td num>{d.rating}</Td>
                <Td>{d.hard.length ? <Badge tone="r">Not eligible</Badge> : <b>{d.score}</b>}</Td>
                <Td>
                  {!readOnly && !d.hard.length && (t.drv === d.n && x.drv ? <Badge tone="g">Driver</Badge> : t.drv2 === d.n ? <Badge tone="g">Co-driver</Badge> : (
                    <div className="flex gap-1.5">
                      <Button small variant={i === 0 ? 'primary' : 'default'} onClick={() => assign(d)}>Assign</Button>
                      {co && x.drv && t.drv !== d.n && <Button small onClick={() => { t.drv2 = d.n; bump(); toast(`${d.n} added as co-driver`) }}>Co-driver</Button>}
                    </div>
                  ))}
                </Td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="Assignment">
          <KV rows={[
            ['Trip', <>{t.id} · {t.hrs} h{co && <b> · two drivers required</b>}</>], ['Vehicle', `${t.veh} · ${t.vt}`],
            ['Driver', x.drv ? <><b>{t.drv}</b> · {crewId(t)}<br /><small>Assigned by {x.dby} · notified on the Delivez Crew app</small></> : 'Not assigned'],
            ...(co ? [['Co-driver', t.drv2 ? <b>{t.drv2}</b> : <span className="text-accent">Required</span>]] : []),
            ['Rest rule', 'Maximum 11 hours driving in 24 hours per driver'],
          ]} />
        </Card>
      </Grid>
    </>
  )
}
