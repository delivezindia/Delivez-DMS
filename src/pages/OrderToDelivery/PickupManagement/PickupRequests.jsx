import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { MER, PKSLOTS, addPickup, day0, nextPkId } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { CargoCell, PickupBadge, usePickupDialogs, usePickups } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LivePickupRequests } from './components/LivePickups.jsx'

function SamplePickupRequests({ readOnly }) {
  const { pickups, stations } = usePickups()
  const toast = useToast()
  const navigate = useNavigate()
  const { openSchedule, openFail, modal } = usePickupDialogs()
  const [newDlg, setNewDlg] = useState(false)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')

  const rows = pickups.filter((p) => ['Requested', 'Assigned'].includes(p.st)).sort((a, b) => a.ap - b.ap || a.st.localeCompare(b.st))
  const toApprove = rows.filter((p) => !p.ap).length
  const toSchedule = rows.filter((p) => p.ap && p.st === 'Requested').length

  const openNew = () => {
    setF({ mer: MER[0], stn: stations[0], slot: PKSLOTS[0], pk: '5', addr: '' })
    setErr('')
    setNewDlg(true)
  }
  const create = () => {
    if (!f.addr.trim()) return setErr('Enter the pickup address')
    const pk = Number(f.pk)
    if (!Number.isInteger(pk) || pk < 1 || pk > 999) return setErr('Packages must be 1 to 999')
    addPickup({ id: nextPkId(5000), mer: f.mer, stn: f.stn, addr: f.addr.trim(), slot: f.slot, pk })
    bump()
    setNewDlg(false)
    toast('Pickup requested')
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  return (
    <>
      <PageHead
        title={`${toApprove} to approve, ${toSchedule} to schedule`}
        sub="Pickup requests from the merchant portal, OMS and recurring schedules. Approve new requests, then schedule a time window, crew and vehicle."
        actions={!readOnly && stations.length > 0 && <Button onClick={openNew}>New request</Button>}
      />
      <Card title="Requests">
        {rows.length ? (
          <Table cols={['Pickup ID', 'Merchant', 'Address', 'Cargo', 'Time window', 'Status', 'Crew', '']}>
            {rows.map((p) => (
              <tr key={p.id}>
                <Td className="font-mono">{p.id}</Td>
                <Td><b>{p.mer}</b>{p.sched && <><br /><small className="text-muted">Recurring</small></>}</Td>
                <Td>{p.addr}<br /><small className="text-muted">{STATIONS[p.stn].name}</small></Td>
                <Td><CargoCell p={p} /></Td>
                <Td className="whitespace-nowrap">{p.date > day0() ? 'Tomorrow ' : ''}{p.win}</Td>
                <Td><PickupBadge p={p} /></Td>
                <Td className="whitespace-nowrap">{p.r || '—'}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex flex-wrap justify-end gap-1.5 xl:flex-nowrap">
                      {!p.ap ? (
                        <Button small variant="primary" onClick={() => { p.ap = true; bump(); toast(`${p.id} approved`) }}>Approve</Button>
                      ) : p.st === 'Requested' ? (
                        <Button small variant="primary" onClick={() => openSchedule(p)}>Schedule</Button>
                      ) : (
                        <>
                          <Button small variant="yellow" onClick={() => navigate(`/pickup-management/pickup-verification?id=${p.id}`)}>Verify</Button>
                          <Button small onClick={() => openSchedule(p)}>Change</Button>
                          <Button small onClick={() => openFail(p)}>Failed</Button>
                        </>
                      )}
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No open pickup requests</Empty>
        )}
      </Card>
      {modal}
      {newDlg && (
        <Modal title="New pickup request" onClose={() => setNewDlg(false)} footer={<Button variant="primary" onClick={create}>Create</Button>}>
          <div className="grid grid-cols-2 gap-x-3">
            <Field label="Merchant"><select className={inputCls} value={f.mer} onChange={set('mer')}>{MER.map((m) => <option key={m}>{m}</option>)}</select></Field>
            <Field label="Station"><select className={inputCls} value={f.stn} onChange={set('stn')}>{stations.map((k) => <option key={k} value={k}>{STATIONS[k].name}</option>)}</select></Field>
            <Field label="Slot"><select className={inputCls} value={f.slot} onChange={set('slot')}>{PKSLOTS.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <Field label="Packages"><input type="number" min="1" max="999" step="1" className={inputCls} value={f.pk} onChange={set('pk')} /></Field>
          </div>
          <Field label="Pickup address"><input className={inputCls} placeholder="Shop / warehouse address" value={f.addr} onChange={set('addr')} autoFocus /></Field>
          {err && <p className="font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}

// api mode: the same screen on the server's pickups
export default function PickupRequests(props) {
  return USE_API ? <LivePickupRequests {...props} /> : <SamplePickupRequests {...props} />
}
