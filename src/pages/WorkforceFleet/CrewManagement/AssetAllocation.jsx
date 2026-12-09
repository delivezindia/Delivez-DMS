import { Badge, Card, Kpis, LinkBtn, PageHead, Table, Td, useToast } from '@/components/ui'
import { ASSETS, astOf, astSet, needA } from './services/crew.js'
import { CrewLink, useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'

/* ---------- Asset allocation ---------- */
export default function AssetAllocation({ readOnly }) {
  const { C } = useCrew()
  const toast = useToast()
  const old = (a, life) => a.t && (Date.now() - a.t) / (30 * DAY) > life
  return (
    <>
      <PageHead title="Asset allocation" sub="Uniforms, helmets, handheld devices, delivery bags and other kit issued to each employee, with condition and replacement dates." />
      <Kpis items={ASSETS.map(([k, l]) => ({ v: `${C.filter((c) => needA(c, k) && astOf(c, k).st === 'Issued').length} / ${C.filter((c) => needA(c, k)).length}`, l }))} />
      <Card title="Kit by employee">
        <Table cols={['Employee', ...ASSETS.map((a) => a[1])]}>
          {C.map((c) => (
            <tr key={c.id}>
              <Td><CrewLink c={c} /><br /><small className="text-muted">{c.r}</small></Td>
              {ASSETS.map(([k, , life]) => {
                if (!needA(c, k)) return <Td key={k} className="text-muted">—</Td>
                const a = astOf(c, k)
                return (
                  <Td key={k} className="text-[12.5px]">
                    {a.st === 'Issued' ? <>
                      <span className="font-mono">{a.aid}</span><br />
                      {old(a, life) ? <span className="font-semibold text-accent">Replace due</span> : a.cond}
                      {!readOnly && <><br /><LinkBtn className="text-[12px]" onClick={() => astSet(c, k, 'Returned')}>Return</LinkBtn> · <LinkBtn className="text-[12px] text-accent" onClick={() => { astSet(c, k, 'Lost'); toast('Reported to HRMS') }}>Lost</LinkBtn></>}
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
        <p className="mt-2 text-[13.5px] text-muted">Replacement after {ASSETS.map(([, l, m]) => `${l.split(' ')[0].toLowerCase()} ${m} months`).join(', ')}. Lost items are reported to HRMS for recovery.</p>
      </Card>
    </>
  )
}
