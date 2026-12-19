import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { CH_TO_BIZ, ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Grid, PageHead, Table, Td, inputCls } from '@/components/ui'
import { ADM_UI, PACT, PACT_ROWS, actPath, pOf, recActs, roleName } from './services/admin.js'
import { PB, useMe } from './components/shared.jsx'

/* ---------- Dynamic record actions (artifact pf-acts) ---------- */
const BIZN = { biz: 'Delivez Biz · B2B', exp: 'Delivez Express · E-commerce', one: 'Delivez One · D2C' }

export default function RecordActions() {
  const { orders } = useNetwork()
  const { role } = useMe()
  const L = orders.slice(-60)
  const o = L.find((x) => x.id === ADM_UI.pao) || L.find((x) => x.st === 'OFD') || L[0]
  const A = o ? recActs(o, role) : []
  const kv = o && [
    ['Status', <><Badge tone={ST[o.st][1]}>{ST[o.st][0]}</Badge> → <PB p={pOf(o.st)} /></>],
    ['Business', BIZN[CH_TO_BIZ[o.ch]] ?? o.ch],
    ['Service', o.svc || 'Standard'],
    ['Your role', roleName(role)],
    ['Restrictions', [o.blk && 'WMS block', o.val > 50000 && 'High value', o.cod && 'COD'].filter(Boolean).join(', ') || 'None'],
  ]
  return (
    <>
      <PageHead title="Dynamic record actions" sub="The actions offered on a record depend on its status, business, service, your role and any operational restriction. Unavailable actions say why." />
      {o ? (
        <>
          <div className="max-w-[520px]">
            <Field label="Shipment">
              <select className={inputCls} value={o.id} onChange={(e) => { ADM_UI.pao = e.target.value; bump() }}>
                {L.map((x) => <option key={x.id} value={x.id}>{x.awb || x.id} · {ST[x.st][0]} · {x.ch}</option>)}
              </select>
            </Field>
          </div>
          <Grid>
            <Card title="Context">
              <dl className="grid grid-cols-[minmax(110px,auto)_1fr] gap-x-4 gap-y-2 text-[14.5px]">
                {kv.map(([a, b]) => <div key={a} className="contents"><dt className="text-muted">{a}</dt><dd>{b}</dd></div>)}
              </dl>
            </Card>
            <Card title="Permitted actions">
              <div className="flex flex-wrap gap-2">
                {A.map((x) => (x.why ? <Button key={x.a} small disabled title={x.why}>{x.a}</Button> : <Link key={x.a} to={actPath(x.a)}><Button small variant={x.a === A[0].a ? 'primary' : 'default'}>{x.a}</Button></Link>))}
              </div>
              {A.filter((x) => x.why).map((x) => <p key={x.a} className="mt-2 text-[13.5px] text-muted">✗ {x.a}: {x.why}</p>)}
              <p className="mt-2 text-[13.5px] text-muted">Irreversible or sensitive actions ask for confirmation, a reason code and the right authorisation.</p>
            </Card>
          </Grid>
        </>
      ) : <Empty>Nothing to show in this scope</Empty>}
      <Card title="Status → typical actions">
        <Table cols={['Record status', 'Typical permitted actions']}>
          {PACT_ROWS.map(([k, l]) => <tr key={k}><Td><PB p={k} />{l && <> <small>({l})</small></>}</Td><Td>{PACT[k].join(', ')}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
