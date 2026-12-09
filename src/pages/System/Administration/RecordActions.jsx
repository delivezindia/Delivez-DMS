import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { CH_TO_BIZ, ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { inr } from '@/utils/format.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Field, Grid, PageHead, Table, Td, inputCls } from '@/components/ui'
import { hiVal } from '@/pages/InsightsGovernance/SecurityRisk/services/security.js'
import { ADM_UI, PST, ST2P, bizName, pactOf, recActs, roleName } from './services/admin.js'
import { PB, useMe } from './components/shared.jsx'

/* ---------- Record actions ---------- */
export default function RecordActions() {
  const { orders } = useNetwork()
  const { role, by } = useMe()
  const L = orders.filter((o) => o.awb).slice(-80)
  const o = L.find((x) => x.id === ADM_UI.pao) || L.find((x) => x.st === 'OFD') || L[0]
  if (!o) return <><PageHead title="Dynamic record actions" /><Empty>No shipments in the current scope</Empty></>
  const A = recActs(o, role)
  const p = ST2P[o.st] ?? 'In transit'
  return (
    <>
      <PageHead title="Dynamic record actions" sub="The actions offered on a record depend on its status, business, service, your role and any operational restriction. Unavailable actions say why." />
      <Card>
        <Field label="Shipment">
          <select className={`${inputCls} max-w-xl`} value={o.id} onChange={(e) => { ADM_UI.pao = e.target.value; bump() }}>
            {L.map((x) => <option key={x.id} value={x.id}>{x.awb} · {ST[x.st][0]} · {x.ch}</option>)}
          </select>
        </Field>
      </Card>
      <Grid>
        <Card title="Context">
          <Table cols={['', '']}>
            <tr><Td>Shipment</Td><Td><AwbLink o={o} /></Td></tr>
            <tr><Td>Status</Td><Td><Badge tone={ST[o.st][1]}>{ST[o.st][0]}</Badge> → <PB p={p} /></Td></tr>
            <tr><Td>Business</Td><Td>{bizName(CH_TO_BIZ[o.ch])}</Td></tr>
            <tr><Td>Service</Td><Td>{o.opt}</Td></tr>
            <tr><Td>Your role</Td><Td>{roleName(role)} · {by}</Td></tr>
            <tr><Td>Restrictions</Td><Td>{[o.blk && 'WMS block', hiVal(o) && 'High value', o.cod && `COD ${inr(o.cod)}`].filter(Boolean).join(', ') || 'None'}</Td></tr>
          </Table>
        </Card>
        <Card title="Permitted actions">
          {A.length ? (
            <>
              <div className="flex flex-wrap gap-2">
                {A.map((x, i) => (x.why ? <Button key={x.a} small disabled title={x.why}>{x.a}</Button> : <Link key={x.a} to={x.to}><Button small variant={i === 0 ? 'primary' : 'default'}>{x.a}</Button></Link>))}
              </div>
              {A.filter((x) => x.why).map((x) => <p key={x.a} className="mt-2 text-[13.5px] text-muted">✗ {x.a}: {x.why}</p>)}
            </>
          ) : <Empty>No actions for this status</Empty>}
          <p className="mt-3 text-[13.5px] text-muted">Each action opens the screen that performs it. Irreversible or sensitive actions ask for confirmation, a reason and the right approval there.</p>
        </Card>
      </Grid>
      <Card title="Status → typical actions">
        <Table cols={['Record status', 'Typical permitted actions']}>
          {PST.filter(([s]) => pactOf(s).length).map(([s]) => <tr key={s}><Td><PB p={s} /></Td><Td>{pactOf(s).join(', ')}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
