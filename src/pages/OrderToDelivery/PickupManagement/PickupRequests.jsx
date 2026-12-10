import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { MER, PKCARGO, PKSLOTS, PK_MAX, WT_MAX, addPickup, day0, dayLabel, nextPkId, winPassed } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { CargoCell, PickupBadge, usePickupDialogs, usePickups } from './components/parts.jsx'
import { markReady } from './components/flow.js'

export default function PickupRequests({ readOnly }) {
  const { pickups, stations } = usePickups()
  const toast = useToast()
  const navigate = useNavigate()
  const { openSchedule, openFail, openCancel, modal } = usePickupDialogs()
  const [newDlg, setNewDlg] = useState(false)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')

  const rank = { Requested: 0, Assigned: 1 }
  const rows = pickups.filter((p) => ['Requested', 'Assigned'].includes(p.st)).sort((a, b) => a.ap - b.ap || rank[a.st] - rank[b.st] || a.date - b.date)
  const toApprove = rows.filter((p) => !p.ap).length
  const notReady = rows.filter((p) => p.ap && p.st === 'Requested' && !p.ready).length
  const toSchedule = rows.filter((p) => p.ap && p.st === 'Requested' && p.ready).length

  const openNew = () => {
    const slot = PKSLOTS.find((s) => !winPassed(day0(), s)) ?? PKSLOTS[0]
    setF({ mer: MER[0], stn: stations[0], slot, day: winPassed(day0(), slot) ? 1 : 0, pk: '5', wt: '', cargo: PKCARGO[0], addr: '' })
    setErr('')
    setNewDlg(true)
  }
  const create = () => {
    const pk = Number(f.pk)
    const wt = Number(f.wt)
    if (!STATIONS[f.stn] || !stations.includes(f.stn)) return setErr('Choose a station')
    if (!Number.isInteger(pk) || pk < 1 || pk > PK_MAX) return setErr(`Packages must be a whole number from 1 to ${PK_MAX}`)
    if (!(wt > 0) || wt > WT_MAX) return setErr(`Weight must be more than 0 and at most ${WT_MAX} kg`)
    if (!f.addr.trim()) return setErr('Enter the pickup address')
    if (winPassed(day0(+f.day), f.slot)) return setErr('That slot has already ended today. Choose a later slot or tomorrow.')
    const p = addPickup({ id: nextPkId(5000), mer: f.mer, stn: f.stn, addr: f.addr.trim(), slot: f.slot, pk, wt: +wt.toFixed(1), cargo: f.cargo, date: day0(+f.day), ready: false })
    bump()
    setNewDlg(false)
    toast(`${p.id} requested for ${f.mer}`)
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const ready = (p) => {
    const auto = markReady(p)
    bump()
    toast(auto ? `${p.id} packed and labelled · reserved crew ${p.r} assigned` : `${p.id} marked packed and labelled`)
  }

  return (
    <>
      <PageHead
        title="Pickup requests"
        sub="Pickup requests from the merchant portal, OMS and recurring schedules. Approve new requests, wait for the merchant to confirm the packages are packed and labelled, then schedule a time window, crew and vehicle."
        actions={!readOnly && stations.length > 0 && <Button variant="primary" onClick={openNew}>New request</Button>}
      />
      <Kpis
        items={[
          { v: toApprove, l: 'To approve', tone: toApprove ? 'r' : '' },
          { v: notReady, l: 'Waiting for merchant', to: '/pickup-management/merchant-readiness' },
          { v: toSchedule, l: 'To schedule' },
          { v: rows.filter((p) => p.st === 'Assigned').length, l: 'Assigned', to: '/pickup-management/pickup-verification' },
        ]}
      />
      <Card title="Requests">
        {rows.length ? (
          <Table cols={['Pickup ID', 'Merchant', 'Address', 'Cargo', 'Time window', 'Status', 'Crew', '']}>
            {rows.map((p) => (
              <tr key={p.id}>
                <Td className="font-mono">{p.id}</Td>
                <Td><b>{p.mer}</b>{p.sched && <><br /><small className="text-muted">Recurring</small></>}{p.retryOf && <><br /><small className="text-muted">Retry of {p.retryOf}</small></>}</Td>
                <Td>{p.addr}<br /><small className="text-muted">{STATIONS[p.stn].name}</small></Td>
                <Td><CargoCell p={p} /></Td>
                <Td className="whitespace-nowrap">{dayLabel(p.date)}<br /><small className="text-muted">{p.win}</small></Td>
                <Td><PickupBadge p={p} /></Td>
                <Td>{p.r || '—'}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex flex-wrap gap-1.5">
                      {!p.ap && <Button small variant="primary" onClick={() => { p.ap = true; bump(); toast(`${p.id} approved`) }}>Approve</Button>}
                      {p.ap && p.st === 'Requested' && !p.ready && <Button small variant="yellow" onClick={() => ready(p)}>Packed and labelled</Button>}
                      {p.ap && p.st === 'Requested' && p.ready && (
                        p.bulk
                          ? <Button small onClick={() => navigate('/pickup-management/bulk-pickup')}>Open {p.bulk}</Button>
                          : <Button small variant="primary" onClick={() => openSchedule(p)}>Schedule</Button>
                      )}
                      {p.st === 'Assigned' && (
                        <>
                          <Button small variant="yellow" onClick={() => navigate(`/pickup-management/pickup-verification?id=${p.id}`)}>Verify</Button>
                          {!p.bulk && <Button small onClick={() => openSchedule(p)}>Change</Button>}
                          <Button small onClick={() => openFail(p)}>Failed</Button>
                        </>
                      )}
                      {p.st === 'Requested' && <Button small onClick={() => openCancel(p)}>{p.ap ? 'Cancel' : 'Reject'}</Button>}
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>{stations.length ? 'No open pickup requests' : 'No delivery stations in this scope. Choose a city or a station in the header.'}</Empty>
        )}
        <p className="mt-2 text-[13.5px] text-muted">{plural(rows.length, 'open request')} in scope.</p>
      </Card>
      {modal}
      {newDlg && (
        <Modal title="New pickup request" onClose={() => setNewDlg(false)} footer={<><Button onClick={() => setNewDlg(false)}>Cancel</Button><Button variant="primary" onClick={create}>Create</Button></>}>
          <div className="grid grid-cols-2 gap-x-3">
            <Field label="Merchant"><select className={inputCls} value={f.mer} onChange={set('mer')}>{MER.map((m) => <option key={m}>{m}</option>)}</select></Field>
            <Field label="Station"><select className={inputCls} value={f.stn} onChange={set('stn')}>{stations.map((k) => <option key={k} value={k}>{STATIONS[k].name}</option>)}</select></Field>
            <Field label="Day">
              <select className={inputCls} value={f.day} onChange={set('day')}><option value={0}>Today</option><option value={1}>Tomorrow</option></select>
            </Field>
            <Field label="Slot">
              <select className={inputCls} value={f.slot} onChange={set('slot')}>
                {PKSLOTS.map((s) => { const gone = winPassed(day0(+f.day), s); return <option key={s} value={s} disabled={gone}>{s}{gone ? ' · ended' : ''}</option> })}
              </select>
            </Field>
            <Field label="Packages"><input type="number" min="1" max={PK_MAX} step="1" className={inputCls} value={f.pk} onChange={set('pk')} /></Field>
            <Field label="Total weight (kg)"><input type="number" min="0.1" max={WT_MAX} step="0.1" className={inputCls} placeholder="e.g. 12.5" value={f.wt} onChange={set('wt')} /></Field>
          </div>
          <Field label="Cargo"><select className={inputCls} value={f.cargo} onChange={set('cargo')}>{PKCARGO.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Pickup address"><input className={inputCls} placeholder="Shop / warehouse address" value={f.addr} onChange={set('addr')} autoFocus /></Field>
          <p className="text-[13.5px] text-muted">The merchant confirms the packages are packed and labelled before a crew is sent.</p>
          {err && <p className="font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
