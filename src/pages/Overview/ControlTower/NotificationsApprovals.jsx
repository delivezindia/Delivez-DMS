// Notification and approval centre: every operational notification in one place, with severity, source,
// the related record, owner, acknowledgement and resolution.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useInbox } from '@/hooks/useApprovals.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { PERM_OVR, tierOf } from '@/config/permissions.js'
import { HOUR, stationCity } from '@/data/network.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { sysN } from '@/data/integrations.js'
import { crew, hubLoad } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { BD, allV, mntDue } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { dlq } from '@/pages/System/Integrations/services/integrations.js'
import { seedVariance } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { UNK } from '@/pages/InsightsGovernance/SecurityRisk/services/security.js'
import { Badge, Button, Card, Empty, Kpis, LinkBtn, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'

const NCC = ['Operational', 'SLA', 'Hub', 'Workforce', 'Fleet', 'Quality', 'Finance', 'Integration', 'Security', 'Approval']
const GO = {
  dpws: '/lastmile-dispatch/dispatch-workspace',
  sla: '/ai-automation/sla-risk-prediction',
  hub: '/hub-operations/hub-dashboard',
  att: '/crew-management/attendance-monitor',
  bd: '/fleet-management/breakdown-dashboard',
  mnt: '/fleet-management/preventive-maintenance',
  ccm: '/specialized-services/cold-chain-monitor',
  cod: '/cod-finance/cod-control-centre',
  dlq: '/integrations/failed-transactions',
  dev: '/security-risk/device-security',
  queue: '/ai-automation/approval-queue',
  omse: '/integrations/oms-event-log',
}
const ymd = (ms) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Stations in scope; a fulfilment centre picked as the header hub brings in its city's stations.
const scopeStns = (net) => {
  const h = net.scope.hub
  return Object.keys(STATIONS).filter((k) => (h ? k === h || (FCS[h] && stationCity(k) === FCS[h].city) : net.cityOK(stationCity(k))))
}

function ncList(net, approvals, now) {
  const L = []
  const stations = scopeStns(net)
  const add = (c, sev, src, ref, go, t, msg, act) => L.push({ id: `${c}|${ref}`, c, sev, src, ref, go, t, msg, act })
  const O = net.orders
  O.filter((o) => o.st === 'RTD').slice(0, 5).forEach((o) => add('Operational', 'Low', 'Dispatch', o.awb || o.id, GO.dpws, o.created, 'Shipment ready for dispatch', 'Plan dispatch'))
  O.filter((o) => !['DEL', 'RTO', 'CXL'].includes(o.st) && o.sla - now < 4 * HOUR && o.sla > now)
    .slice(0, 6)
    .forEach((o) => add('SLA', 'High', 'SLA monitor', o.awb || o.id, GO.sla, o.sla - 4 * HOUR, 'Delivery approaching deadline', 'Apply priority handling'))
  stations.forEach((k) => {
    const h = hubLoad(k)
    if (h.u > 90) add('Hub', 'High', 'Hub capacity', k, GO.hub, now - HOUR, `Capacity threshold exceeded (${h.u}%)`, 'Redistribute workload')
  })
  crew()
    .filter((c) => c.r === 'Rider' && stations.includes(c.stn))
    .slice(0, 3)
    .forEach((c, i) => add('Workforce', 'Low', 'Shift planner', c.id, GO.att, now - i * 9e5, 'Crew shift ending in 30 minutes', 'Arrange cover'))
  BD()
    .filter((b) => b.st !== 'Closed')
    .forEach((b) => add('Fleet', 'High', 'Fleet', b.veh, GO.bd, b.t, `Breakdown: ${b.iss}`, 'Send roadside assistance'))
  allV()
    .filter((f) => stations.includes(f.base) && mntDue(f))
    .slice(0, 3)
    .forEach((f) => add('Fleet', 'Medium', 'Maintenance', f.id, GO.mnt, now - 2 * HOUR, 'Maintenance due', 'Book service'))
  add('Quality', 'High', 'Cold chain monitor', 'CC-1042', GO.ccm, now - 50 * 6e4, 'Temperature excursion: 9.1 °C for 12 minutes', 'Open quality case')
  add('Finance', 'Medium', 'COD reconciliation', `DEP-${ymd(now)}`, GO.cod, now - 3 * HOUR, 'COD deposit discrepancy', 'Investigate variance')
  dlq()
    .filter((d) => d.st === 'Failed')
    .forEach((d) => add('Integration', d.sys === 'wms' ? 'High' : 'Medium', sysN(d.sys), d.id, GO.dlq, d.t, d.sys === 'wms' ? 'WMS synchronisation failed' : `${d.ev} failed`, 'Retry event'))
  UNK.filter((u) => u.st === 'Pending').forEach((u) => add('Security', 'High', 'Device security', u.r, GO.dev, u.t, `Suspicious account activity: ${u.dev}`, 'Review sign-in'))
  approvals.slice(0, 8).forEach((a) => add('Approval', 'Medium', a.kind, a.ref, a.to || GO.queue, a.t || now, a.text, 'Approve or reject'))
  O.filter((o) => o.icp && o.st !== 'RTO')
    .slice(0, 3)
    .forEach((o) => add('Approval', 'High', 'OMS cancellation', o.awb || o.id, GO.omse, typeof o.icp === 'number' ? o.icp : o.created, 'Shipment interception awaiting approval', 'Approve interception'))
  return L.sort((a, b) => b.t - a.t)
}

// Acknowledgement, ownership and resolution per notification, saved on this device like the artifact (S.ncs),
// so a reload keeps them.
localStorage.removeItem('dms_nc') // state saved by earlier builds no longer matches the reseeded data
const NC_KEY = 'dms_nc2'
let NCS = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(NC_KEY))
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
  }
})()
const saveNcs = () => {
  try {
    localStorage.setItem(NC_KEY, JSON.stringify(NCS))
  } catch {
    /* storage full or blocked: kept for this session only */
  }
}

const tabCls = (on) => `-mb-[1.5px] shrink-0 border-b-[3px] px-3.5 py-2.5 font-semibold ${on ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`

export default function NotificationsApprovals() {
  const net = useNetwork()
  // The COD figures seed the sample deposit variance (two closed run sheets short) before the approvals are read.
  seedVariance()
  const inbox = useInbox()
  const { user } = useAuth()
  const [c, setC] = useState('')
  const [st, setSt] = useState('open')
  const [X, setX] = useState(() => NCS)
  const L = useMemo(() => ncList(net, inbox.pending, Date.now()), [net, inbox.pending])
  const F = L.filter((n) => (!c || n.c === c) && (st === 'all' || (st === 'open' ? !X[n.id]?.res : !!X[n.id]?.res)))
  const me = user?.name || 'Demo user'
  // Every operational tier works the centre (not only Control Tower editors); view-only roles and an explicit 'view' override stay read-only.
  const readOnly = tierOf(user?.role) === 'view' || PERM_OVR[`${user?.role}|control-tower`] === 'view'

  const patch = (id, fn) =>
    setX((p) => {
      NCS = { ...p, [id]: fn({ ...p[id] }) }
      saveNcs()
      return NCS
    })
  const ack = (id) => patch(id, (x) => ({ ...x, ack: Date.now(), ackBy: me }))
  const own = (id) => patch(id, (x) => ({ ...x, own: me }))
  const resolve = (id) => patch(id, (x) => ({ ...x, ack: x.ack || Date.now(), ackBy: x.ackBy || me, own: x.own || me, res: `Resolved by ${me} · ${fT(Date.now())}` }))

  return (
    <>
      <PageHead
        title="Notification and approval centre"
        sub="Every operational notification in one place, with severity, source, the related record, owner, acknowledgement and resolution."
      />
      <Kpis
        items={[
          { v: L.filter((n) => !X[n.id]?.ack).length, l: 'Unacknowledged', tone: 'r' },
          { v: L.filter((n) => n.sev === 'High' && !X[n.id]?.res).length, l: 'High severity open', tone: 'y' },
          { v: L.filter((n) => n.c === 'Approval' && !X[n.id]?.res).length, l: 'Awaiting approval' },
        ]}
      />
      <div role="tablist" aria-label="Category" className="mb-2 flex gap-1 overflow-x-auto overflow-y-hidden border-b-[1.5px] border-line">
        {['', ...NCC].map((k) => (
          <button key={k || 'all'} role="tab" aria-selected={c === k} className={tabCls(c === k)} onClick={() => setC(k)}>
            {k || 'All'} <small className="text-muted">{L.filter((n) => (!k || n.c === k) && !X[n.id]?.res).length}</small>
          </button>
        ))}
      </div>
      <div role="tablist" aria-label="Status" className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b-[1.5px] border-line">
        {[['open', 'Open'], ['done', 'Resolved'], ['all', 'All']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={st === k} className={tabCls(st === k)} onClick={() => setSt(k)}>
            {l}
          </button>
        ))}
      </div>
      <Card title={`${F.length} notifications`}>
        {F.length ? (
          <Table cols={['Severity', 'Category', 'Notification', 'Source', 'Related record', 'When', 'Owner', 'Acknowledged', 'Resolution']}>
            {F.slice(0, 60).map((n) => {
              const x = X[n.id] || {}
              return (
                <tr key={n.id} className={n.sev === 'High' && !x.ack ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td><Badge tone={n.sev === 'High' ? 'r' : n.sev === 'Medium' ? 'y' : 'n'}>{n.sev}</Badge></Td>
                  <Td>{n.c}</Td>
                  <Td>{n.msg}</Td>
                  <Td><small>{n.src}</small></Td>
                  <Td><Link to={n.go} className="font-mono font-semibold text-info">{n.ref}</Link></Td>
                  <Td className="whitespace-nowrap">{fT(n.t)}</Td>
                  <Td>{x.own ? x.own : readOnly ? '—' : <LinkBtn onClick={() => own(n.id)}>Take ownership</LinkBtn>}</Td>
                  <Td>
                    {x.ack ? (
                      <>
                        <Badge tone="g">Yes</Badge>
                        <br />
                        <small>{x.ackBy}</small>
                      </>
                    ) : readOnly ? (
                      '—'
                    ) : (
                      <Button small onClick={() => ack(n.id)}>Acknowledge</Button>
                    )}
                  </Td>
                  <Td>
                    {x.res ? (
                      <small>{x.res}</small>
                    ) : (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Link to={n.go} className="inline-flex min-h-[34px] items-center whitespace-nowrap rounded-lg border-[1.5px] border-line bg-white px-2.5 text-sm font-semibold hover:border-ink">
                          {n.act}
                        </Link>
                        {!readOnly && <LinkBtn onClick={() => resolve(n.id)}>Mark resolved</LinkBtn>}
                      </span>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>Nothing to show in this scope</Empty>
        )}
      </Card>
    </>
  )
}
