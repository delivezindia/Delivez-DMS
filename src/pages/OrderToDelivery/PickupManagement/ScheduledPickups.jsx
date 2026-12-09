import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { FLEET, riderVehicle } from '@/data/fleet.js'
import { DAYS, MERCHANT, PICKUPS, PKWIN, SCHEDULES, addPickup, day0, nextPkId } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { VehicleOptions, usePickups } from './components/parts.jsx'

const todayIdx = () => (new Date().getDay() + 6) % 7 // Monday = 0

export default function ScheduledPickups({ readOnly }) {
  const { pickups, stations } = usePickups()
  const toast = useToast()
  const navigate = useNavigate()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  const scheds = SCHEDULES.filter((s) => stations.includes(s.stn))
  const ti = todayIdx()
  const weekStart = day0(-ti)

  const generate = () => {
    const made = []
    scheds
      .filter((s) => s.on && s.days[ti] && !PICKUPS.some((p) => p.sched === s.id && p.t >= day0()))
      .forEach((s) => {
        const p = addPickup({ id: nextPkId(5000), mer: s.mer, stn: s.stn, addr: `${s.mer} warehouse, ${STATIONS[s.stn].area}`, slot: s.slot, pk: s.pk, sched: s.id, ap: true })
        if (s.res && s.r && !MERCHANT.hold[s.mer]) Object.assign(p, { r: s.r, v: s.v, win: s.slot, st: 'Assigned' })
        made.push(p)
      })
    bump()
    toast(made.length ? `${made.length} requests created` : 'Today’s requests already exist')
    navigate('/pickup-management/pickup-requests')
  }

  const openEdit = (s) => {
    setF({ days: [...s.days], slot: s.slot, r: s.r, v: s.v })
    setErr('')
    setDlg(s)
  }
  const saveEdit = () => {
    if (!f.days.some(Boolean)) return setErr('Choose at least one day')
    Object.assign(dlg, { days: f.days, slot: f.slot, r: f.r, v: f.v || riderVehicle(f.r)?.id || '' })
    bump()
    setDlg(null)
    toast('Schedule updated')
  }
  const reserve = (s) => {
    if (!s.r || !s.v) return toast('Choose crew and vehicle first', true)
    s.res = s.res ? 0 : 1
    bump()
    toast(s.res ? `${s.r} and ${s.v} reserved for ${s.mer}` : 'Reservation released')
  }

  return (
    <>
      <PageHead
        title="Scheduled pickups"
        sub="Recurring merchant pickups on a weekly calendar, with the crew and vehicle for each. Reserve crew and vehicle so today’s requests are assigned automatically."
        actions={!readOnly && <Button variant="yellow" onClick={generate}>Create today’s requests</Button>}
      />
      <Card title="This week">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-[13px]">
            <thead>
              <tr>
                <th className="border border-line p-1.5 text-left" />
                {DAYS.map((d, i) => (
                  <th key={d} className={`border border-line p-1.5 text-left ${i === ti ? 'bg-brand-soft' : ''}`}>
                    {d}<br /><small className="font-normal text-muted">{new Date(weekStart + i * 864e5).getDate()}</small>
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
                  const day = weekStart + i * 864e5
                  const n = pickups.filter((p) => !p.sched && p.date >= day && p.date < day + 864e5).length
                  return <td key={d} className={`border border-line p-1.5 ${i === ti ? 'bg-brand-soft' : ''}`}>{n || ''}</td>
                })}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Reserved schedules are shown in dark. One-off requests show the number for each day.</p>
      </Card>
      <Card title="Recurring schedules">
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
      </Card>
      {dlg && (
        <Modal title={`Reschedule ${dlg.mer}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={saveEdit}>Save</Button></>}>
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
            <Field label="Crew"><select className={inputCls} value={f.r} onChange={(e) => setF({ ...f, r: e.target.value, v: riderVehicle(e.target.value)?.id ?? '' })}>{RIDERS[dlg.stn].map((r) => <option key={r}>{r}</option>)}</select></Field>
          </div>
          <Field label="Vehicle">
            <select className={inputCls} value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })}>
              {f.v && !FLEET.find((x) => x.id === f.v && x.base === dlg.stn) && <option value={f.v}>{f.v}</option>}
              <VehicleOptions stn={dlg.stn} wt={dlg.pk * 1.5} />
            </select>
          </Field>
          {err && <p className="font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
