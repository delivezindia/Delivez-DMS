import { useState } from 'react'
import { HUBS, LANES } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { Badge, Button, Card, Empty, Grid, Kpis, Modal, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { INCT, TINC, logIncident, resolveInc, tDelay, tPos, tincSeed } from './services/transport.js'
import { Frm, HT, MErr, Sub, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveTripMonitoring } from './components/LiveTransport.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function TripMonitoring(props) {
  return USE_API ? <LiveTripMonitoring {...props} /> : <SampleTripMonitoring {...props} />
}

const MIN = 60e3
const Fld = ({ label, children }) => <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>{label}</span>{children}</label>
const Lgd = ({ c }) => <span className="mx-1 inline-block size-2.5 rounded-full align-middle" style={{ background: c }} />

function SampleTripMonitoring({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [err, setErr] = useState('')
  tincSeed()
  const T = trips.filter((t) => t.st !== 'Arrived').sort((a, b) => (a.st === 'Departed' ? 0 : 1) - (b.st === 'Departed' ? 0 : 1) || a.eta - b.eta)
  const I = TINC.filter((i) => T.some((t) => t.id === i.trip) || i.st === 'Open')
  const openI = I.filter((i) => i.st === 'Open')

  const tiGo = () => {
    const n = dlg.note.trim()
    if (!n) return setErr('Add a short note')
    const i = logIncident(dlg.t, dlg.ty, Math.max(0, +dlg.dl || 0), n)
    setDlg(null)
    toast(`${i.id} logged; ETA updated`)
  }
  const tiRes = (i) => {
    resolveInc(i)
    toast(`${i.id} resolved`)
  }

  return (
    <>
      <PageHead title="Trip monitoring" sub="Every trip on the road: actual departure, current location, live ETA and incidents reported by drivers or detected from GPS." />
      <Kpis items={[
        { v: T.filter((t) => t.st === 'Departed').length, l: 'On the road' },
        { v: T.filter((t) => t.st === 'Planned').length, l: 'Waiting to depart' },
        { v: T.filter((t) => t.st === 'Departed' && t.dep > t.etd + 30 * MIN).length, l: 'Left late' },
        { v: openI.length, l: 'Open incidents', tone: openI.length ? 'r' : undefined },
      ]} />
      <Grid>
        <Card title="Network">
          <svg viewBox="0 0 400 470" className="w-full" role="img" aria-label="Trips on the network">
            <rect width="400" height="470" fill="var(--color-panel)" />
            {LANES.map(([a, b]) => <line key={a + b} x1={HUBS[a].x + 20} y1={HUBS[a].y + 20} x2={HUBS[b].x + 20} y2={HUBS[b].y + 20} stroke="var(--color-line)" strokeWidth="2" />)}
            {Object.entries(HUBS).map(([k, h]) => (
              <g key={k}>
                <rect x={h.x + 14} y={h.y + 14} width="12" height="12" rx="3" fill="#111" stroke="#FFCC00" strokeWidth="2" />
                <text x={h.x + 30} y={h.y + 24} fontSize="11" fill="currentColor">{k}</text>
              </g>
            ))}
            {T.filter((t) => t.st === 'Departed' && t.kind === 'Line-haul').map((t) => {
              const p = tPos(t)
              const late = t.eta + tDelay(t) * MIN > t.eta + 30 * MIN
              return <circle key={t.id} cx={p.x + 20} cy={p.y + 20} r="7" fill={TINC.some((i) => i.trip === t.id && i.st === 'Open') ? '#d64545' : late ? '#e0a800' : '#1f4fd1'}><title>{`${t.id} · ${p.txt}`}</title></circle>
            })}
          </svg>
          <p className="mt-2 text-[13.5px] text-muted"><Lgd c="#1f4fd1" />On schedule <Lgd c="#d64545" />Open incident <Lgd c="#111" />Hub</p>
        </Card>
        <Card title="Incidents">
          {I.length ? (
            <HT cols={['Incident', 'Trip', 'Type', 'Delay#', 'Status', '']}>
              {I.slice(0, 12).map((i) => (
                <tr key={i.id}>
                  <Td className="font-mono">{i.id}<br /><small className="font-sans text-muted">{fT(i.t)}</small></Td>
                  <Td className="font-mono">{i.trip}</Td>
                  <Td>{i.ty}<br /><small className="text-muted">{i.note}</small></Td>
                  <Td num>{i.dl} min</Td>
                  <Td><Badge tone={i.st === 'Open' ? 'r' : 'g'}>{i.st}</Badge></Td>
                  <Td>{i.st === 'Open' && !readOnly && <Button small onClick={() => tiRes(i)}>Resolve</Button>}</Td>
                </tr>
              ))}
            </HT>
          ) : <Empty>No incidents</Empty>}
        </Card>
      </Grid>
      <Card title="Trips">
        <Sub>Location is interpolated between hubs from departure time and ETA until live GPS is connected.</Sub>
        {T.length ? (
          <HT cols={['Trip', 'Route', 'Departure (planned / actual)', 'Current location', 'ETA', 'Incidents', '']}>
            {T.map((t) => {
              const p = tPos(t)
              const dl = tDelay(t)
              const n = TINC.filter((i) => i.trip === t.id && i.st === 'Open').length
              return (
                <tr key={t.id}>
                  <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.veh} · {t.drv}</small></Td>
                  <Td>{(HUBS[t.from]?.name ?? t.from).replace(' Gateway', '')} → {dest(t.to).replace(' Gateway', '')}</Td>
                  <Td>{fT(t.etd)}<br /><small className={t.dep > t.etd + 30 * MIN ? 'font-semibold text-accent' : 'text-muted'}>{t.dep ? `Left ${fT(t.dep)}` : 'Not departed'}</small></Td>
                  <Td><small className="text-muted">{p.txt}</small>{t.st === 'Departed' && <div className="mt-1 h-1.5 overflow-hidden rounded bg-panel-2"><i className="block h-full bg-info" style={{ width: `${Math.round(p.p * 100)}%` }} /></div>}</Td>
                  <Td>{fT(t.eta + dl * MIN)}{dl > 0 && <><br /><small className="font-semibold text-accent">+{dl} min from incidents</small></>}</Td>
                  <Td>{n ? <Badge tone="r">{n} open</Badge> : '—'}</Td>
                  <Td>{!readOnly && <Button small onClick={() => { setErr(''); setDlg({ t, ty: INCT[0], dl: 30, note: '' }) }}>Log incident</Button>}</Td>
                </tr>
              )
            })}
          </HT>
        ) : <Empty>No trips on the road</Empty>}
      </Card>

      {dlg && (
        <Modal title={`Log incident on ${dlg.t.id}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={tiGo}>Log incident</Button></>}>
          <Frm>
            <Fld label="Type"><select className={inputCls} value={dlg.ty} onChange={(e) => setDlg({ ...dlg, ty: e.target.value })}>{INCT.map((x) => <option key={x}>{x}</option>)}</select></Fld>
            <Fld label="Expected delay (min)"><input type="number" min="0" className={inputCls} value={dlg.dl} onChange={(e) => setDlg({ ...dlg, dl: e.target.value })} /></Fld>
            <Fld label="Note"><input className={inputCls} value={dlg.note} placeholder="What happened and where" onChange={(e) => setDlg({ ...dlg, note: e.target.value })} /></Fld>
          </Frm>
          <MErr>{err}</MErr>
        </Modal>
      )}
    </>
  )
}
