import { useSearchParams } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useScope } from '@/context/ScopeContext.jsx'
import { BUSINESSES, STATIONS } from '@/config/scope.js'
import { SLA_H, metrics } from '@/data/network.js'
import { Button, Card, Empty, Kpis, PageHead, SlaBadge, StatusBadge, Table, Td } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT, fmtN, inr, pct } from '@/utils/format.js'
import { CcTabs, ScopeNote, SetInHeader } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBusinessDashboard } from './components/LiveDash.jsx'

const CH = { biz: 'B2B', exp: 'E-commerce', one: 'D2C' }
const share = (a, b) => (b ? Math.round((a / b) * 100) : null)

function SampleBusinessDashboard() {
  const { scope } = useScope()
  const [params, setParams] = useSearchParams()
  const net = useNetwork()
  const fromHeader = !!CH[scope.biz] // a header business without customer shipments (fulfilment) leaves the picker on
  const b = fromHeader ? scope.biz : CH[params.get('biz')] ? params.get('biz') : 'exp'
  const ch = CH[b]
  const L = net.orders.filter((o) => o.ch === ch)
  const m = metrics(L)
  const services = [...new Set(L.map((o) => o.opt))]
  const myReturns = net.returns.filter((r) => r.ch === ch)

  const appt = L.filter((o) => o.opt === 'Appointment' && o.st === 'DEL')
  const spec = {
    biz: [
      { v: fmtN(L.reduce((a, o) => a + o.pcs, 0)), l: 'Pieces (MPS)' },
      { v: L.filter((o) => o.ewb).length, l: 'With e-way bill' },
      { v: pct(L.some((o) => o.opt === 'Appointment') ? Math.round((appt.filter((o) => o.pod && o.pod.t <= o.sla).length / Math.max(1, appt.length)) * 100) : null), l: 'Appointment adherence' },
      { v: inr(m.n ? L.reduce((a, o) => a + o.val, 0) / m.n : 0), l: 'Avg invoice value' },
    ],
    exp: [
      { v: pct(share(L.filter((o) => o.pay === 'COD').length, L.length)), l: 'COD share' },
      { v: L.filter((o) => ['Same day', 'Express'].includes(o.opt)).length, l: 'Same-day & express' },
      { v: myReturns.length, l: 'Returns & exchanges' },
      { v: L.filter((o) => o.opt === 'Pickup point').length, l: 'Pickup-point orders' },
    ],
    one: [
      { v: L.filter((o) => o.ob).length, l: 'Open-box orders' },
      { v: L.filter((o) => o.qc).length, l: 'Doorstep QC orders' },
      { v: pct(m.del ? 100 : null), l: 'OTP-verified deliveries' },
      { v: myReturns.filter((r) => r.st === 'QC failed').length, l: 'QC failed pickups' },
    ],
  }[b]
  const now = Date.now()
  const flagged = [...m.lateList, ...m.riskList].sort((x, y) => x.sla - y.sla).slice(0, 20)

  return (
    <>
      <CcTabs />
      <PageHead
        title={`${BUSINESSES.find((x) => x[0] === b)[1]}: ${pct(m.sla)} on time`}
        sub="Service-specific KPIs and SLA monitoring."
        actions={
          fromHeader ? (
            <SetInHeader what="Business" />
          ) : (
            [['biz', 'Biz · B2B'], ['exp', 'Express · E-com'], ['one', 'One · D2C']].map(([k, l]) => (
              <Button key={k} small variant={k === b ? 'primary' : 'default'} onClick={() => setParams({ biz: k })}>
                {l}
              </Button>
            ))
          )
        }
      />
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
        <Table cols={['Service', 'SLA#', 'Shipments#', 'Delivered#', 'On time', 'At risk#', 'Breached#']}>
          {services.map((op) => {
            const x = metrics(L.filter((o) => o.opt === op))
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
      <ScopeNote />
    </>
  )
}

// api mode: the same screen on live shipments (step I)
export default function BusinessDashboard(props) {
  return USE_API ? <LiveBusinessDashboard {...props} /> : <SampleBusinessDashboard {...props} />
}
