import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, fmtN, plural } from '@/utils/format.js'
import { startTrip } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { DELAY_REASONS, OBLOG, OBX, OB_UI, departedToday, obOk, obReady, obTrips } from './services/outbound.js'
import { Err, OD, OriginSelect, Pipeline, useOutbound } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveDispatchExecution } from './components/LiveOutbound.jsx'

function SampleDispatchExecution({ readOnly }) {
  const { k, cityOK } = useOutbound()
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  const open = (d, v) => { setErr(''); setF(v); setDlg(d) }
  const who = user?.roleLabel ?? 'Ops user'
  const T = obTrips(k).sort((a, b) => a.etd - b.etd)
  const D = departedToday(k).sort((a, b) => b.dep - a.dep)
  const onTime = D.length ? `${Math.round((D.filter((t) => t.dep <= t.etd + 15 * 60e3).length / D.length) * 100)}%` : '—'

  const gateOut = () => {
    const t = dlg.t
    if (f.seal?.trim().toUpperCase() !== t.seal) return setErr('Seal does not match. Stop the vehicle and check the seal.')
    if (!(+f.odo > 0)) return setErr('Enter the odometer reading')
    if (!obOk(t)) return setErr('Readiness checks are not complete')
    t.handover ??= t.hov?.ok
    if (!startTrip(t)) return setErr('Dispatch blocked')
    Object.assign(OBX(t.id), { odo: +f.odo, gate: { t: Date.now(), by: who } })
    OBLOG.push({ t: Date.now(), id: t.id, a: `Gated out to ${dest(t.to)}; destination notified`, by: who })
    setDlg(null)
    bump()
    toast(`${t.id} dispatched; ${dest(t.to)} notified with ETA ${fT(t.eta)}`)
  }
  const delay = () => {
    const t = dlg.t
    if (!f.time) return setErr('Enter the new departure time')
    const [h, m] = f.time.split(':').map(Number)
    let nt = new Date().setHours(h, m, 0, 0)
    if (nt < Date.now()) nt += 864e5
    OBX(t.id).dly = f.reason
    t.etd = nt
    t.eta = nt + t.hrs * 36e5
    OBLOG.push({ t: Date.now(), id: t.id, a: `Delayed to ${fT(nt)}: ${f.reason}`, by: who })
    setDlg(null)
    bump()
    toast(`${t.id} now leaves ${fT(nt)}; destination told`)
  }

  return (
    <>
      <PageHead title="Dispatch execution" sub="Gate out ready vehicles: confirm the vehicle seal and odometer, record the gate pass, and the destination is told the vehicle is on its way." actions={<OriginSelect cityOK={cityOK} k={k} />} />
      <Pipeline k={k} cur="dispatch-execution" />
      <Kpis items={[{ v: T.filter(obOk).length, l: 'Ready to dispatch' }, { v: T.filter((t) => t.etd < Date.now()).length, l: 'Past scheduled time', tone: 'r' }, { v: D.length, l: 'Departed today' }, { v: onTime, l: 'Departed on time' }]} />
      <Card title="Waiting to leave">
        {T.length ? (
          <Table cols={['Trip', 'Destination', 'Vehicle', 'Driver', 'Bags#', 'Scheduled', 'Readiness', '']}>
            {T.map((t) => {
              const late = t.etd < Date.now()
              const ok = obOk(t)
              return (
                <tr key={t.id} className={late ? OD : ''}>
                  <Td className="font-mono">{t.id}</Td><Td>{dest(t.to)}</Td><Td>{t.veh}<br /><small>{t.vt}</small></Td><Td>{t.drv}</Td><Td num>{t.mfs.length}</Td>
                  <Td className={late ? 'text-accent' : ''}>{fT(t.etd)}{late && <><br /><small>{Math.round((Date.now() - t.etd) / 6e4)} min late</small></>}</Td>
                  <Td>{ok ? <Badge tone="g">Ready</Badge> : <LinkBtn onClick={() => { OB_UI.obt = t.id; navigate('/outbound-dispatch/dispatch-readiness') }}>{obReady(t).filter((c) => !c[1]).length} checks open</LinkBtn>}</Td>
                  <Td>
                    {!readOnly && (
                      <div className="flex items-center gap-2">
                        {ok ? <Button small variant="primary" onClick={() => open({ k: 'go', t }, { seal: '', odo: '' })}>Dispatch</Button> : <Button small disabled title="Complete readiness first">Dispatch</Button>}
                        {t.etd < Date.now() + 36e5 && <LinkBtn onClick={() => open({ k: 'dly', t }, { reason: DELAY_REASONS[0], time: '' })}>Record delay</LinkBtn>}
                      </div>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No vehicles waiting</Empty>}
      </Card>
      <Card title="Departed today">
        {D.length ? (
          <Table cols={['Trip', 'Destination', 'Vehicle', 'Departed', 'Against schedule', 'Odometer', 'ETA', 'Delay reason', '']}>
            {D.map((t) => {
              const x = OBX(t.id)
              const dl = Math.round((t.dep - t.etd) / 6e4)
              return (
                <tr key={t.id}>
                  <Td className="font-mono">{t.id}</Td><Td>{dest(t.to)}</Td><Td>{t.veh}</Td><Td>{fT(t.dep)}</Td>
                  <Td>{dl > 15 ? <Badge tone="r">{dl} min late</Badge> : dl < -30 ? <Badge tone="b">{Math.round(-dl / 60) >= 1 ? `${Math.round(-dl / 60)} h` : `${-dl} min`} early</Badge> : <Badge tone="g">On time</Badge>}</Td>
                  <Td num>{x.odo ? `${fmtN(x.odo)} km` : '—'}</Td><Td>{fT(t.eta)}</Td><Td><small>{x.dly || '—'}</small></Td>
                  <Td><Link to="/live-tracking/live-map" className="font-semibold text-info hover:underline">Track</Link> · <LinkBtn onClick={() => navigate(`/hub-operations/trip-manifest?trip=${t.id}`)}>Manifest</LinkBtn></Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>Nothing has left today</Empty>}
      </Card>
      {dlg?.k === 'go' && (
        <Modal title={`Dispatch ${dlg.t.id}`} onClose={() => setDlg(null)} footer={<><Button variant="primary" onClick={gateOut}>Gate out</Button><Button onClick={() => setDlg(null)}>Cancel</Button></>}>
          <p className="mb-3">{dlg.t.veh} ({dlg.t.vt}) · {dlg.t.drv} → {dest(dlg.t.to)} · {plural(dlg.t.mfs.length, 'bag')}</p>
          <Field label={<>Vehicle seal at the gate <em>expected {dlg.t.seal}</em></>}><input className={inputCls} placeholder={dlg.t.seal} value={f.seal} onChange={(e) => setF({ ...f, seal: e.target.value })} autoFocus /></Field>
          <Field label="Odometer (km)"><input type="number" min="0" className={inputCls} value={f.odo} onChange={(e) => setF({ ...f, odo: e.target.value })} /></Field>
          <Err>{err}</Err>
        </Modal>
      )}
      {dlg?.k === 'dly' && (
        <Modal title={`Record delay · ${dlg.t.id}`} onClose={() => setDlg(null)} footer={<><Button variant="primary" onClick={delay}>Save</Button><Button onClick={() => setDlg(null)}>Cancel</Button></>}>
          <Field label="Reason"><select className={inputCls} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}>{DELAY_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="New departure time"><input type="time" className={inputCls} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
          <Err>{err}</Err>
        </Modal>
      )}
    </>
  )
}

export default function DispatchExecution(props) {
  return USE_API ? <LiveDispatchExecution {...props} /> : <SampleDispatchExecution {...props} />
}
