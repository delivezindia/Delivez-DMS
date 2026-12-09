// One place for recent shipment events and for decisions waiting on a person.
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { HOUR, NOW, ST } from '@/data/network.js'
import { Badge, Button, Card, Empty, Kpis, LinkBtn, PageHead, StatusBadge, Table, Td } from '@/components/ui'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT, inr } from '@/utils/format.js'

const KEY = 'dms_approvals'
const FILTERS = [['', 'All'], ['DEL', 'Delivered'], ['NDR', 'Undelivered'], ['RTO', 'Returned'], ['LH', 'In line-haul'], ['INB', 'Hub received']]

function useApprovals({ orders, trips, drs, returns, transfers }) {
  const [done, setDone] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) ?? {}
    } catch {
      return {}
    }
  })
  const list = useMemo(() => {
    const L = []
    trips.filter((t) => t.sealOk === false).forEach((t) => L.push({ id: t.id, t: t.arr, kind: 'Seal exception', text: `${t.id} arrived at ${t.to} with a seal that does not match ${t.seal}`, to: '/transport-management' }))
    transfers.filter((x) => x.st === 'Received with variance').forEach((x) => L.push({ id: x.id, t: x.arr, kind: 'Transfer write-off', text: `${x.id}: write off ${x.short} units short or damaged (${x.from} → ${x.to})`, to: '/hub-operations/stock-transfers' }))
    drs.filter((d) => d.st === 'Closed' && d.cash < d.cashExp).forEach((d) => L.push({ id: d.id, t: d.ct, kind: 'COD cash short', text: `${d.id} · ${d.rider} deposited ${inr(d.cash)} of ${inr(d.cashExp)}`, to: '/cod-finance' }))
    orders.filter((o) => o.st === 'NDR' && o.att >= 2).forEach((o) => L.push({ id: o.id, t: o.ndr.t, kind: 'RTO approval', text: `${o.awb}: ${o.att} failed attempts (${o.ndr.r}). Approve return to origin?`, order: o.id }))
    returns.filter((r) => r.st === 'QC failed').forEach((r) => L.push({ id: r.id, t: r.t, kind: 'Refund rejection', text: `${r.id}: doorstep QC failed. Confirm refund rejection to OMS`, to: '/returns-rto' }))
    return L.sort((a, b) => (b.t || 0) - (a.t || 0))
  }, [orders, trips, drs, returns, transfers])

  const decide = (id, d) =>
    setDone((p) => {
      const next = { ...p, [id]: { d, t: Date.now() } }
      localStorage.setItem(KEY, JSON.stringify(next))
      return next
    })
  return { pending: list.filter((a) => !done[a.id]), decided: list.filter((a) => done[a.id]).map((a) => ({ ...a, ...done[a.id] })), decide }
}

export default function NotificationsApprovals({ readOnly }) {
  const net = useNetwork()
  const openDrawer = useShipmentDrawer()
  const navigate = useNavigate()
  const [tab, setTab] = useState('notif')
  const [filter, setFilter] = useState('')
  const { pending, decided, decide } = useApprovals(net)

  const events = useMemo(
    () =>
      net.orders
        .flatMap((o) => o.ev.filter((e) => ['DEL', 'NDR', 'RTO', 'LH', 'INB'].includes(e.s) && NOW - e.t < 48 * HOUR).map((e) => ({ ...e, o })))
        .sort((a, b) => b.t - a.t),
    [net.orders],
  )
  const shown = events.filter((e) => !filter || e.s === filter).slice(0, 40)
  const open = (a) => (a.order ? openDrawer(a.order) : navigate(a.to))
  const tabCls = (on) => `-mb-[1.5px] shrink-0 border-b-[3px] px-3.5 py-2.5 font-semibold ${on ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`

  return (
    <>
      <PageHead title="Notifications & approvals" sub="Shipment events from the last 48 hours, and every decision waiting on a person in this scope." />
      <Kpis
        items={[
          { v: events.length, l: 'Events, last 48 h' },
          { v: events.filter((e) => e.s === 'DEL').length, l: 'Deliveries' },
          { v: events.filter((e) => ['NDR', 'RTO'].includes(e.s)).length, l: 'Failures and returns', tone: 'r' },
          { v: pending.length, l: 'Approvals waiting', tone: pending.length ? 'k' : '' },
          { v: decided.length, l: 'Decided' },
        ]}
      />
      <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b-[1.5px] border-line">
        <button role="tab" aria-selected={tab === 'notif'} className={tabCls(tab === 'notif')} onClick={() => setTab('notif')}>
          Notifications
        </button>
        <button role="tab" aria-selected={tab === 'appr'} className={tabCls(tab === 'appr')} onClick={() => setTab('appr')}>
          Approvals {pending.length > 0 && `(${pending.length})`}
        </button>
      </div>

      {tab === 'notif' ? (
        <Card>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {FILTERS.map(([k, l]) => (
              <Button key={k} small variant={filter === k ? 'primary' : 'default'} onClick={() => setFilter(k)}>
                {l}
              </Button>
            ))}
          </div>
          {shown.length ? (
            <Table cols={['Event', 'Shipment', 'What happened', 'Where', 'When']}>
              {shown.map((e, i) => (
                <tr key={i}>
                  <Td><StatusBadge st={e.s} /></Td>
                  <Td><LinkBtn onClick={() => openDrawer(e.o.id)} className="font-mono">{e.o.awb || e.o.id}</LinkBtn></Td>
                  <Td>{e.note}</Td>
                  <Td><small className="text-muted">{e.loc}</small></Td>
                  <Td className="whitespace-nowrap">{fT(e.t)}</Td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No {filter ? ST[filter][0].toLowerCase() : ''} events in this scope</Empty>
          )}
        </Card>
      ) : (
        <>
          <Card title="Waiting for a decision">
            {pending.length ? (
              <Table cols={['Type', 'Details', 'Raised', '']}>
                {pending.map((a) => (
                  <tr key={a.id}>
                    <Td><b>{a.kind}</b></Td>
                    <Td>
                      {a.text} <LinkBtn onClick={() => open(a)}>Open</LinkBtn>
                    </Td>
                    <Td className="whitespace-nowrap">{a.t ? fT(a.t) : '—'}</Td>
                    <Td>
                      {!readOnly && (
                        <div className="flex gap-1.5">
                          <Button small variant="primary" onClick={() => decide(a.id, 'Approved')}>Approve</Button>
                          <Button small onClick={() => decide(a.id, 'Rejected')}>Reject</Button>
                        </div>
                      )}
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>Nothing waiting for approval in this scope</Empty>
            )}
          </Card>
          {decided.length > 0 && (
            <Card title="Decided">
              <Table cols={['Type', 'Details', 'Decision', 'When']}>
                {decided.map((a) => (
                  <tr key={a.id}>
                    <Td><b>{a.kind}</b></Td>
                    <Td>{a.text}</Td>
                    <Td><Badge tone={a.d === 'Approved' ? 'g' : 'r'}>{a.d}</Badge></Td>
                    <Td className="whitespace-nowrap">{fT(a.t)}</Td>
                  </tr>
                ))}
              </Table>
            </Card>
          )}
        </>
      )}
    </>
  )
}
