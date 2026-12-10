import { Link, useSearchParams } from 'react-router-dom'
import { rangeOK, useNetwork } from '@/hooks/useNetwork.js'
import { useScope } from '@/context/ScopeContext.jsx'
import { STATIONS } from '@/config/scope.js'
import { SLA_H, metrics } from '@/data/network.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, SlaBadge, StatusBadge, Table, Td } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { NOWO, STT, cat, nowDue, nowM } from '@/pages/BusinessServices/DelivezNow/services/now.js'
import { SJ, SVK, SVX, isLate, svPath } from '@/pages/BusinessServices/SpecializedServices/services/specialized.js'
import { fT, fmtN, inr, pct } from '@/utils/format.js'
import DashboardTabs from './components/DashboardTabs.jsx'
import { ScopeNote, SetInHeader, useNow } from './components/shared.jsx'

// The six Delivez businesses. The first three run on network shipments; Now, Fulfilment and Specialised have their own records.
const BUS = [
  ['biz', 'Biz · B2B', 'Delivez Biz · B2B'],
  ['exp', 'Express · E-com', 'Delivez Express · E-commerce'],
  ['one', 'One · D2C', 'Delivez One · D2C'],
  ['now', 'Now · quick commerce', 'Delivez Now · quick commerce'],
  ['ful', 'Fulfilment · transfers', 'Delivez Fulfilment · stock transfers'],
  ['spc', 'Specialised', 'Delivez Specialised · specialised services'],
]
const CH = { biz: 'B2B', exp: 'E-commerce', one: 'D2C' }
const share = (a, b) => (b ? Math.round((a / b) * 100) : null)

function ShipmentBusiness({ b, net, now }) {
  const ch = CH[b]
  const L = net.orders.filter((o) => o.ch === ch)
  const m = metrics(L)
  const live = L.filter((o) => !['CXL', 'CON', 'SPL'].includes(o.st))
  const services = [...new Set(live.map((o) => o.opt))]
  const myReturns = net.returns.filter((r) => r.ch === ch)
  const delivered = live.filter((o) => o.st === 'DEL')
  const otp = delivered.filter((o) => o.ev.some((e) => e.s === 'DEL' && /OTP verified/i.test(e.note || ''))).length

  const appt = delivered.filter((o) => o.opt === 'Appointment' && o.pod)
  const spec = {
    biz: [
      { v: fmtN(live.reduce((a, o) => a + o.pcs, 0)), l: 'Pieces (MPS)' },
      { v: live.filter((o) => o.val > 50000).length, l: 'With e-way bill' },
      { v: pct(share(appt.filter((o) => o.pod.t <= o.sla).length, appt.length)), l: 'Appointment adherence' },
      { v: inr(live.length ? live.reduce((a, o) => a + o.val, 0) / live.length : 0), l: 'Avg invoice value' },
    ],
    exp: [
      { v: pct(share(live.filter((o) => o.pay === 'COD').length, live.length)), l: 'COD share' },
      { v: live.filter((o) => ['Same day', 'Express'].includes(o.opt)).length, l: 'Same-day & express' },
      { v: myReturns.length, l: 'Returns & exchanges' },
      { v: live.filter((o) => o.opt === 'Pickup point').length, l: 'Pickup-point orders' },
    ],
    one: [
      { v: live.filter((o) => o.opt === 'Open box').length, l: 'Open-box orders' },
      { v: live.filter((o) => o.qc).length, l: 'Doorstep QC orders' },
      { v: pct(share(otp, delivered.length)), l: 'OTP-verified deliveries' },
      { v: myReturns.filter((r) => r.st === 'QC failed').length, l: 'QC failed pickups' },
    ],
  }[b]
  const flagged = [...m.lateList, ...m.riskList].sort((x, y) => x.sla - y.sla).slice(0, 20)

  return (
    <>
      <Kpis
        items={[
          { v: fmtN(m.n), l: 'Shipments' },
          { v: m.del, l: 'Delivered', tone: 'k' },
          { v: pct(m.sla), l: 'On time' },
          { v: m.risk, l: 'At risk (6 h)', tone: m.risk ? 'r' : '' },
          { v: m.late, l: 'Breached', tone: m.late ? 'r' : '' },
          ...spec,
        ]}
      />
      <Card title="SLA monitoring by service">
        {services.length ? (
          <Table cols={['Service', 'SLA#', 'Shipments#', 'Delivered#', 'On time', 'At risk#', 'Breached#']}>
            {services.map((op) => {
              const x = metrics(live.filter((o) => o.opt === op))
              return (
                <tr key={op}>
                  <Td><b>{op}</b></Td>
                  <Td num>{SLA_H[op] ?? '—'} h</Td>
                  <Td num>{x.n}</Td>
                  <Td num>{x.del}</Td>
                  <Td><SlaBadge v={x.sla} /></Td>
                  <Td num className={x.risk ? 'font-semibold text-accent' : ''}>{x.risk}</Td>
                  <Td num className={x.late ? 'font-semibold text-accent' : ''}>{x.late}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No shipments for this business in scope</Empty>
        )}
      </Card>
      <Card title="At risk and breached">
        {flagged.length ? (
          <Table cols={['Shipment', 'Service', 'Stage', 'Due', 'Where']}>
            {flagged.map((o) => (
              <tr key={o.id}>
                <Td><AwbLink o={o} /></Td>
                <Td>{o.opt}</Td>
                <Td><StatusBadge st={o.st} /></Td>
                <Td className={o.sla < now ? 'font-semibold text-accent' : ''}>
                  {fT(o.sla)}
                  {o.sla < now && ' · breached'}
                </Td>
                <Td>{STATIONS[o.stn].name}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Nothing at risk</Empty>
        )}
      </Card>
    </>
  )
}

function NowBusiness({ net, now }) {
  if (!net.cityOK('BLR')) return <Empty>Delivez Now runs in Bengaluru only. Set the header city to Bengaluru or All India to see it.</Empty>
  const L = NOWO.filter((o) => rangeOK(net.scope.rng, o.t))
  const open = L.filter((o) => !['Delivered', 'Failed'].includes(o.st))
  const late = open.filter((o) => now > nowDue(o))
  return (
    <>
      <Kpis
        items={[
          { v: L.length, l: 'Orders' },
          { v: open.length, l: 'Open now', tone: 'k' },
          { v: L.filter((o) => o.st === 'Delivered').length, l: 'Delivered' },
          { v: L.filter((o) => o.st === 'Failed').length, l: 'Failed', tone: L.some((o) => o.st === 'Failed') ? 'r' : '' },
          { v: L.filter((o) => o.st === 'Delayed').length, l: 'Merchant delayed', tone: L.some((o) => o.st === 'Delayed') ? 'r' : '' },
          { v: late.length, l: 'Past promised time', tone: late.length ? 'r' : '', to: '/delivez-now/live-order-queue' },
        ]}
      />
      <Card title="Open orders" action={<Link to="/delivez-now/live-order-queue" className="font-semibold text-info">Live order queue</Link>}>
        {open.length ? (
          <Table cols={['Order', 'Merchant', 'Category', 'Status', 'Promised by']}>
            {open
              .slice()
              .sort((a, b) => nowDue(a) - nowDue(b))
              .map((o) => (
                <tr key={o.id}>
                  <Td className="font-mono">{o.id}</Td>
                  <Td>{nowM(o)[0]}</Td>
                  <Td>{cat(o)}</Td>
                  <Td><Badge tone={STT[o.st]}>{o.st}</Badge></Td>
                  <Td className={now > nowDue(o) ? 'font-semibold text-accent' : ''}>{fT(nowDue(o))}</Td>
                </tr>
              ))}
          </Table>
        ) : (
          <Empty>No open quick-commerce orders</Empty>
        )}
      </Card>
    </>
  )
}

function FulfilmentBusiness({ net }) {
  const X = net.transfers
  const tone = (s) => (s === 'Received' ? 'g' : s === 'Draft' ? 'n' : s === 'In transit' ? 'b' : 'r')
  return (
    <>
      <Kpis
        items={[
          { v: X.length, l: 'Stock transfers' },
          { v: X.filter((x) => x.st === 'In transit').length, l: 'In transit', tone: 'k' },
          { v: X.filter((x) => x.st === 'Draft').length, l: 'Draft' },
          { v: X.filter((x) => x.st === 'Received with variance').length, l: 'Received with variance', tone: X.some((x) => x.st === 'Received with variance') ? 'r' : '' },
          { v: fmtN(X.reduce((a, x) => a + (x.units || 0), 0)), l: 'Units' },
          { v: inr(X.reduce((a, x) => a + (x.val || 0), 0)), l: 'Stock value' },
        ]}
      />
      <Card title="Transfers" action={<Link to="/hub-operations/stock-transfers" className="font-semibold text-info">Stock transfers</Link>}>
        {X.length ? (
          <Table cols={['Transfer', 'From → to', 'Units#', 'Value#', 'Status', 'Due / received']}>
            {X.map((x) => (
              <tr key={x.id}>
                <Td className="font-mono">{x.id}</Td>
                <Td>{x.from} → {x.to}</Td>
                <Td num>{x.units}</Td>
                <Td num>{inr(x.val)}</Td>
                <Td><Badge tone={tone(x.st)}>{x.st}</Badge>{x.short ? <small className="block text-accent">{x.short} units short or damaged</small> : null}</Td>
                <Td className="whitespace-nowrap">{x.arr ? fT(x.arr) : x.eta ? fT(x.eta) : '—'}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No stock transfers touch this scope</Empty>
        )}
      </Card>
    </>
  )
}

function SpecialisedBusiness({ net }) {
  const J = SJ.filter((j) => net.cityOK(j.to.split(', ').pop()) && rangeOK(net.scope.rng, j.t))
  const active = J.filter((j) => j.st !== 'Done')
  const late = J.filter(isLate)
  return (
    <>
      <Kpis
        items={[
          { v: J.length, l: 'Jobs' },
          { v: active.length, l: 'Active', tone: 'k' },
          { v: J.length - active.length, l: 'Completed' },
          { v: late.length, l: 'Past SLA', tone: late.length ? 'r' : '' },
        ]}
      />
      <Card title="Jobs by service" action={<Link to="/specialized-services/service-console" className="font-semibold text-info">Service console</Link>}>
        {J.length ? (
          <Table cols={['Service', 'SLA#', 'Jobs#', 'Active#', 'Past SLA#', '']}>
            {SVK.map((k) => {
              const mine = J.filter((j) => j.svc === k)
              if (!mine.length) return null
              const lt = mine.filter(isLate).length
              return (
                <tr key={k}>
                  <Td><b>{SVX[k].n}</b></Td>
                  <Td num>{SVX[k].sla} h</Td>
                  <Td num>{mine.length}</Td>
                  <Td num>{mine.filter((j) => j.st !== 'Done').length}</Td>
                  <Td num className={lt ? 'font-semibold text-accent' : ''}>{lt}</Td>
                  <Td><Link to={svPath(k)} className="font-semibold text-info">Open</Link></Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No specialised jobs in this scope</Empty>
        )}
      </Card>
    </>
  )
}

export default function BusinessDashboard() {
  const { scope } = useScope()
  const [params, setParams] = useSearchParams()
  const net = useNetwork()
  const now = useNow(60e3)
  const fromHeader = !!scope.biz
  const q = params.get('biz')
  const b = fromHeader ? scope.biz : BUS.some(([k]) => k === q) ? q : 'exp'
  const name = BUS.find(([k]) => k === b)?.[2] ?? b
  const sla = CH[b] ? metrics(net.orders.filter((o) => o.ch === CH[b])).sla : null

  return (
    <>
      <DashboardTabs />
      <PageHead
        title={CH[b] ? `${name}: ${pct(sla)} on time` : name}
        sub="Service-specific KPIs and SLA monitoring for each Delivez business."
        actions={
          fromHeader ? (
            <SetInHeader what="Business" />
          ) : (
            BUS.map(([k, l]) => (
              <Button key={k} small variant={k === b ? 'primary' : 'default'} onClick={() => setParams({ biz: k })}>
                {l}
              </Button>
            ))
          )
        }
      />
      {CH[b] ? (
        <ShipmentBusiness b={b} net={net} now={now} />
      ) : b === 'now' ? (
        <NowBusiness net={net} now={now} />
      ) : b === 'ful' ? (
        <FulfilmentBusiness net={net} />
      ) : (
        <SpecialisedBusiness net={net} />
      )}
      <ScopeNote />
    </>
  )
}
