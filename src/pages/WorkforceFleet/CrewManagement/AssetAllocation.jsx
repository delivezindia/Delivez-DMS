import { Badge, Card, Kpis, LinkBtn, PageHead, Table, Td, useToast } from '@/components/ui'
import { ASSETS, astOf, astSet, empId, needA } from './services/crew.js'
import { useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveAssetAllocation } from './components/LiveCrewCare.jsx'

/* ---------- Asset allocation ---------- */
function SampleAssetAllocation({ readOnly }) {
  const { C } = useCrew()
  const toast = useToast()
  const old = (a, life) => a.st === 'Issued' && Date.now() - a.t > life * 30 * DAY
  return (
    <>
      <PageHead title="Asset allocation" sub="Uniforms, helmets, handheld devices, delivery bags and other kit issued to each employee, with condition and replacement dates." />
      <Kpis items={ASSETS.map(([k, l]) => ({ v: `${C.filter((c) => needA(c, k) && astOf(c, k).st === 'Issued').length} / ${C.filter((c) => needA(c, k)).length}`, l }))} />
      <Card title="Kit by employee">
        <Table empty cols={['Employee', ...ASSETS.map((a) => a[1])]}>
          {C.map((c) => (
            <tr key={c.id}>
              <Td><b>{c.n}</b><br /><small className="font-mono text-muted">{empId(c)} · {c.r}</small></Td>
              {ASSETS.map(([k, , life]) => {
                if (!needA(c, k)) return <Td key={k}><small>—</small></Td>
                const a = astOf(c, k)
                return (
                  <Td key={k} className="text-[12.5px]">
                    {a.st === 'Issued' ? <>
                      <span className="font-mono">{a.aid}</span><br />
                      <span className={old(a, life) ? 'text-accent' : ''}>{old(a, life) ? 'Replace due' : a.cond}</span>
                      {!readOnly && <><br /><LinkBtn className="text-[12px]" onClick={() => astSet(c, k, 'Returned')}>Return</LinkBtn> · <LinkBtn className="text-[12px]" onClick={() => { astSet(c, k, 'Lost'); toast('Reported to HRMS') }}>Lost</LinkBtn></>}
                    </> : <>
                      <Badge tone={a.st === 'Lost' ? 'r' : 'n'}>{a.st}</Badge>
                      {!readOnly && <><br /><LinkBtn className="text-[12px]" onClick={() => astSet(c, k, 'Issued')}>Issue</LinkBtn></>}
                    </>}
                  </Td>
                )
              })}
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Replacement due by age: uniforms and bags 12 months, power banks 18, helmets 24, devices 36. Lost items are reported to HRMS for recovery per policy.</p>
      </Card>
    </>
  )
}

export default function AssetAllocation(props) {
  return USE_API ? <LiveAssetAllocation {...props} /> : <SampleAssetAllocation {...props} />
}
