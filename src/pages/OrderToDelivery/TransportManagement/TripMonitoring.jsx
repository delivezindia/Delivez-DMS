import { useState } from 'react'
import { HUBS, LANES } from '@/data/network.js'
import { Badge, Button, Card, Empty, Field, Grid, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { INCT, TINC, activeTrips, isLate, logIncident, resolveInc, tDelay, tPos, tincSeed } from './services/transport.js'
import { Bar, route, useTM } from './components/parts.jsx'

const MIN = 60e3

export default function TripMonitoring({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  tincSeed()
  const ids = new Set(trips.map((t) => t.id))
  const A = activeTrips().filter((t) => ids.has(t.id)).sort((a, b) => (b.st === 'Departed') - (a.st === 'Departed') || (a.eta || 0) - (b.eta || 0))
  const inc = TINC.filter((i) => ids.has(i.trip))
  const open = (t) => inc.filter((i) => i.trip === t.id && i.st === 'Open').length
  const lhOn = A.filter((t) => t.st === 'Departed' && t.kind === 'Line-haul')
  const dot = (t) => (open(t) ? '#D40511' : t.eta + tDelay(t) * MIN > t.eta + 30 * MIN ? '#e06a00' : '#2f5bea')

  const save = () => {
    if (!f.note?.trim()) return setErr('Add a short note')
    const i = logIncident(dlg, f.ty, f.dl, f.note.trim())
    toast(`${i.id} logged; ETA updated`)
    setDlg(null)
  }

  return (
    <>
      <PageHead title="Trip monitoring" sub="Every trip on the road: actual departure, current location, live ETA and incidents reported by drivers or detected from GPS." />
      <Kpis items={[
        { v: A.filter((t) => t.st === 'Departed').length, l: 'On the road' },
        { v: A.filter((t) => t.st === 'Planned').length, l: 'Waiting to depart' },
        { v: A.filter(isLate).length, l: 'Left late' },
        { v: inc.filter((i) => i.st === 'Open').length, l: 'Open incidents', tone: 'r' },
      ]} />
      <Grid cols="g21">
        <Card title="Network">
          <svg viewBox="0 0 400 470" className="mx-auto w-full max-w-[420px]" role="img" aria-label="Line-haul trips on the network">
            {LANES.map(([a, b]) => <line key={a + b} x1={HUBS[a].x} y1={HUBS[a].y} x2={HUBS[b].x} y2={HUBS[b].y} stroke="#d6d3c8" strokeWidth="2" />)}
            {Object.entries(HUBS).map(([k, h]) => (
              <g key={k}>
                <rect x={h.x - 7} y={h.y - 7} width="14" height="14" fill="#111" stroke="#FFCC00" strokeWidth="2" />
                <text x={h.x + 11} y={h.y + 4} fontSize="12" fontWeight="700" fill="#111">{k}</text>
              </g>
            ))}
            {lhOn.map((t) => {
              const p = tPos(t)
              return <circle key={t.id} cx={p.x} cy={p.y} r="7" fill={dot(t)} stroke="#fff" strokeWidth="2"><title>{`${t.id} · ${p.txt}`}</title></circle>
            })}
          </svg>
          <div className="mt-2 flex flex-wrap gap-3 text-[13px]">
            <span><i className="mr-1 inline-block size-3 rounded-full bg-[#2f5bea]" />On schedule</span>
            <span><i className="mr-1 inline-block size-3 rounded-full bg-accent" />Open incident</span>
            <span><i className="mr-1 inline-block size-3 bg-ink" />Hub</span>
          </div>
        </Card>
        <Card title="Incidents">
          {inc.length ? (
            <Table cols={['Incident', 'Trip', 'Type', 'Delay#', 'Status', '']}>
              {inc.slice(0, 12).map((i) => (
                <tr key={i.id}>
                  <Td className="font-mono">{i.id}<br /><small className="font-sans text-muted">{fT(i.t)}</small></Td>
                  <Td className="font-mono">{i.trip}</Td>
                  <Td>{i.ty}<br /><small className="text-muted">{i.note}</small></Td>
                  <Td num>{i.dl} min</Td>
                  <Td><Badge tone={i.st === 'Open' ? 'r' : 'g'}>{i.st}</Badge></Td>
                  <Td>{i.st === 'Open' && !readOnly && <Button small onClick={() => { resolveInc(i); toast(`${i.id} resolved`) }}>Resolve</Button>}</Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>No incidents</Empty>}
        </Card>
      </Grid>
      <Card title="Trips">
        {A.length ? (
          <Table cols={['Trip', 'Route', 'Departure (planned / actual)', 'Current location', 'ETA', 'Incidents', '']}>
            {A.map((t) => {
              const p = tPos(t)
              const d = tDelay(t)
              return (
                <tr key={t.id}>
                  <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.veh} · {t.drv}</small></Td>
                  <Td>{route(t)}</Td>
                  <Td className="whitespace-nowrap">{t.etd ? fT(t.etd) : '—'}{t.dep && <><br /><small className={isLate(t) ? 'text-accent' : 'text-muted'}>Left {fT(t.dep)}</small></>}</Td>
                  <Td>{p.txt}{t.st === 'Departed' && <Bar p={p.p * 100} />}</Td>
                  <Td className="whitespace-nowrap">{t.eta ? fT(t.eta + d * MIN) : '—'}{d > 0 && <><br /><small className="text-accent">+{d} min from incidents</small></>}</Td>
                  <Td>{open(t) ? <Badge tone="r">{open(t)} open</Badge> : '—'}</Td>
                  <Td>{!readOnly && <Button small onClick={() => { setDlg(t); setF({ ty: INCT[0], dl: 30, note: '' }); setErr('') }}>Log incident</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No trips on the road</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Location is interpolated between hubs from departure time and ETA until live GPS is connected.</p>
      </Card>
      {dlg && (
        <Modal title={`Log incident on ${dlg.id}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={save}>Log incident</Button></>}>
          <Field label="Type"><select className={inputCls} value={f.ty} onChange={(e) => setF({ ...f, ty: e.target.value })}>{INCT.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Expected delay (min)"><input type="number" min="0" className={inputCls} value={f.dl} onChange={(e) => setF({ ...f, dl: e.target.value })} /></Field>
          <Field label="Note"><textarea className={`${inputCls} py-2`} rows="3" placeholder="What happened and where" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
          {err && <p className="text-[14px] font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
