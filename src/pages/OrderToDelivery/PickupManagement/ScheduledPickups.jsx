import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { FLEET, riderVehicle, vehicleOk } from '@/data/fleet.js'
import { DAYS, MER, PKWIN, SCHEDULES, day0, generateDue, nextScheduleId, schedWt, todayIdx, vehicleById, vehicleFree } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { VehicleOptions, usePickups } from './components/parts.jsx'

const NEW_DAYS = [1, 1, 1, 1, 1, 0, 0]

export default function ScheduledPickups({ readOnly }) {
  const { pickups, stations } = usePickups()
  const toast = useToast()
  const navigate = useNavigate()
  const [dlg, setDlg] = useState(null) // a schedule, or { new: true }
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  const scheds = SCHEDULES.filter((s) => stations.includes(s.stn))
  const ti = todayIdx()
  const dayAt = (i) => day0(i - ti) // calendar day i of this week (Monday = 0)

  const generate = () => {
    const { due, made, passed } = generateDue(scheds)
    bump()
    if (!due.length) return toast('No recurring pickups are due today')
    if (!made.length) return toast(passed.length ? `Today’s requests already exist or their window has ended (${plural(passed.length, 'schedule')})` : 'Today’s requests already exist')
    toast(`${plural(made.length, 'request')} created${passed.length ? ` · ${passed.length} skipped, window ended` : ''}`)
    navigate('/pickup-management/pickup-requests')
  }

  const wtOf = (x) => schedWt({ pk: +x.pk || 0 })
  const openEdit = (s) => {
    setF({ days: [...s.days], slot: s.slot, r: s.r, v: s.v, pk: String(s.pk), mer: s.mer, stn: s.stn })
    setErr('')
    setDlg(s)
  }
  const openNew = () => {
    const stn = stations[0]
    const r = RIDERS[stn][1] ?? RIDERS[stn][0]
    setF({ days: [...NEW_DAYS], slot: PKWIN[1], r, v: riderVehicle(r)?.id ?? '', pk: '5', mer: MER[0], stn })
    setErr('')
    setDlg({ new: true })
  }
  const saveEdit = () => {
    const pk = Number(f.pk)
    if (!f.days.some(Boolean)) return setErr('Choose at least one day')
    if (!Number.isInteger(pk) || pk < 1 || pk > 200) return setErr('Expected packages must be a whole number from 1 to 200')
    const veh = vehicleById(f.v || riderVehicle(f.r)?.id)
    if (!vehicleFree(veh, f.r)) return setErr('That vehicle belongs to another rider')
    if (!vehicleOk(veh, wtOf(f))) return setErr(`Choose a vehicle that can carry up to ${wtOf(f)} kg`)
    if (dlg.new) {
      SCHEDULES.push({ id: nextScheduleId(), mer: f.mer, stn: f.stn, days: f.days, slot: f.slot, pk, on: 1, r: f.r, v: veh.id, res: 0 })
      toast(`Recurring pickup added for ${f.mer}`)
    } else {
      Object.assign(dlg, { days: f.days, slot: f.slot, r: f.r, v: veh.id, pk })
      toast('Schedule updated')
    }
    bump()
    setDlg(null)
  }
  const reserve = (s) => {
    if (!s.r || !s.v) return toast('Choose crew and vehicle first', true)
    if (!s.res && !vehicleOk(vehicleById(s.v), schedWt(s))) return toast(`${s.v} cannot carry up to ${schedWt(s)} kg. Reschedule with a bigger vehicle.`, true)
    s.res = s.res ? 0 : 1
    bump()
    toast(s.res ? `${s.r} and ${s.v} reserved for ${s.mer}` : 'Reservation released')
  }
  const stnOfDlg = dlg && (dlg.new ? f.stn : dlg.stn)

  return (
    <>
      <PageHead
        title="Scheduled pickups"
        sub="Recurring merchant pickups on a weekly calendar, with the crew and vehicle for each. Today’s requests are created automatically when the day starts; reserved crew and vehicle are assigned as soon as the merchant confirms the packages are packed."
        actions={
          !readOnly && (
            <>
              {stations.length > 0 && <Button onClick={openNew}>Add schedule</Button>}
              <Button variant="yellow" onClick={generate} disabled={!scheds.length}>Re-run today’s requests</Button>
            </>
          )
        }
      />
      <Card title="This week">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-[13px]">
            <thead>
              <tr>
                <th className="border border-line p-1.5 text-left" />
                {DAYS.map((d, i) => (
                  <th key={d} className={`border border-line p-1.5 text-left ${i === ti ? 'bg-brand-soft' : ''}`}>
                    {d}<br /><small className="font-normal text-muted">{new Date(dayAt(i)).getDate()}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scheds.map((s) => (
                <tr key={s.id}>
                  <td className="border border-line p-1.5"><b>{s.mer}</b><br /><small className="text-muted">{STATIONS[s.stn].name}</small></td>
                  {DAYS.map((d, i) => (
                    <td key={d} className={`border border-line p-1.5 align-top ${i === ti ? 'bg-brand-soft' : ''}`}>
                      {s.on && s.days[i] ? (
                        <span className={`inline-block rounded-md px-1.5 py-0.5 ${s.res ? 'bg-ink text-white' : 'bg-panel-2'}`}>
                          {s.slot}<br /><small>{s.r?.split(' ')[0]}</small>
                        </span>
                      ) : null}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td className="border border-line p-1.5"><b>One-off requests</b></td>
                {DAYS.map((d, i) => {
                  const day = dayAt(i)
                  const n = pickups.filter((p) => !p.sched && p.st !== 'Cancelled' && p.date >= day && p.date < dayAt(i + 1)).length
                  return <td key={d} className={`border border-line p-1.5 ${i === ti ? 'bg-brand-soft' : ''}`}>{n || ''}</td>
                })}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Reserved schedules are shown in dark. One-off requests show the number for each day.</p>
      </Card>
      <Card title="Recurring schedules">
        {scheds.length ? (
          <Table cols={['Merchant', 'Days', 'Window', 'Expected packages#', 'Crew', 'Vehicle', 'Status', '']}>
            {scheds.map((s) => (
              <tr key={s.id}>
                <Td><b>{s.mer}</b><br /><small className="text-muted">{STATIONS[s.stn].name}</small></Td>
                <Td>{DAYS.filter((_, i) => s.days[i]).join(', ')}</Td>
                <Td>{s.slot}</Td>
                <Td num>{s.pk}</Td>
                <Td>{s.r || '—'}</Td>
                <Td className="font-mono text-[13px]">{s.v || '—'}</Td>
                <Td>{!s.on ? <Badge>Paused</Badge> : s.res ? <Badge tone="g">Reserved</Badge> : <Badge tone="y">Not reserved</Badge>}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button small onClick={() => openEdit(s)}>Reschedule</Button>
                      <Button small variant={s.res ? 'default' : 'primary'} onClick={() => reserve(s)}>{s.res ? 'Release' : 'Reserve'}</Button>
                      <label className="flex items-center gap-1.5 text-sm">
                        <input type="checkbox" className="size-4 accent-ink" checked={!!s.on} onChange={(e) => { s.on = e.target.checked ? 1 : 0; bump() }} />
                        Active
                      </label>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No recurring schedules in this scope</Empty>
        )}
      </Card>
      {dlg && (
        <Modal
          title={dlg.new ? 'Add recurring pickup' : `Reschedule ${dlg.mer}`}
          onClose={() => setDlg(null)}
          footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={saveEdit}>Save</Button></>}
        >
          {dlg.new && (
            <div className="grid grid-cols-2 gap-x-3">
              <Field label="Merchant"><select className={inputCls} value={f.mer} onChange={(e) => setF({ ...f, mer: e.target.value })}>{MER.map((m) => <option key={m}>{m}</option>)}</select></Field>
              <Field label="Station">
                <select
                  className={inputCls}
                  value={f.stn}
                  onChange={(e) => {
                    const stn = e.target.value
                    const r = RIDERS[stn][1] ?? RIDERS[stn][0]
                    setF({ ...f, stn, r, v: riderVehicle(r)?.id ?? '' })
                  }}
                >
                  {stations.map((k) => <option key={k} value={k}>{STATIONS[k].name}</option>)}
                </select>
              </Field>
            </div>
          )}
          <p className="mb-1 text-[13.5px] text-muted">Days</p>
          <div className="mb-3 flex flex-wrap gap-3">
            {DAYS.map((d, i) => (
              <label key={d} className="flex items-center gap-1.5">
                <input type="checkbox" className="size-4 accent-ink" checked={!!f.days[i]} onChange={(e) => setF({ ...f, days: f.days.map((x, j) => (j === i ? (e.target.checked ? 1 : 0) : x)) })} />
                {d}
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-x-3">
            <Field label="Time window"><select className={inputCls} value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}>{PKWIN.map((w) => <option key={w}>{w}</option>)}</select></Field>
            <Field label="Expected packages"><input type="number" min="1" max="200" step="1" className={inputCls} value={f.pk} onChange={(e) => setF({ ...f, pk: e.target.value })} /></Field>
            <Field label="Crew"><select className={inputCls} value={f.r} onChange={(e) => setF({ ...f, r: e.target.value, v: riderVehicle(e.target.value)?.id ?? '' })}>{RIDERS[stnOfDlg].map((r) => <option key={r}>{r}</option>)}</select></Field>
            <Field label="Vehicle">
              <select className={inputCls} value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })}>
                {f.v && !FLEET.find((x) => x.id === f.v && x.base === stnOfDlg) && <option value={f.v}>{f.v}</option>}
                <VehicleOptions stn={stnOfDlg} wt={wtOf(f)} r={f.r} />
              </select>
            </Field>
          </div>
          <p className="text-[13.5px] text-muted">The vehicle must carry up to {wtOf(f)} kg (about 2.1 kg a package).</p>
          {err && <p className="font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
