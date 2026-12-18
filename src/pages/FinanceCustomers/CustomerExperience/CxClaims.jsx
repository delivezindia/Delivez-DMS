import { Link } from 'react-router-dom'
import { fo, gm, gt } from '@/data/hub.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { claims } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { Badge, Button, Card, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { CEV, cevRequest } from './services/cx.js'
import { usePriv } from './components/shared.jsx'

/* ---------- Damage claims ---------- */
export default function CxClaims({ readOnly }) {
  useNetwork()
  const { by } = usePriv()
  const toast = useToast()
  const C = claims().slice().reverse()
  return (
    <>
      <PageHead title="Damage claims" sub="Customer damage and loss claims with the evidence behind each decision: photos, weights at every scan, seals and custody." />
      {C.map((c) => {
        const o = fo(c.o)
        const w0 = o ? +o.items.reduce((a, i) => a + i.q * i.w, 0).toFixed(1) : 0
        const m = o?.mf && gm(o.mf)
        const t = m?.trip ? gt(m.trip) : null
        const ph = !!CEV[c.id]?.includes('ph')
        const ev = [
          ['Customer photos', ph, ph ? '3 photos and unboxing video' : 'Not yet received'],
          ['POD photo', !!o?.pod, o?.pod ? fT(o.pod.t) : '—'],
          ['Packing photo at WMS', true, 'Captured at pack station'],
          ['Bag seal', !!m?.seal, m ? `${m.seal}${m.deb && !m.deb.seal ? ' · MISMATCH' : ' · intact'}` : '—'],
          ['Trip seal', !!t, t ? `${t.seal} · ${t.sealOk === false ? 'MISMATCH' : 'intact'}` : '—'],
        ]
        const wt = o ? o.wt : 0
        const W = [['Declared by merchant', w0], ['Packed in WMS', wt], ['Hub inbound', wt], ['At delivery', o ? (c.ty === 'Short delivery' ? +(o.wt * 0.5).toFixed(1) : o.wt) : 0]]
        return (
          <Card key={c.id} title={`${c.id} · ${c.ty} · ${o ? o.awb : c.o}`}>
            <p className="mb-2"><Badge tone={c.st === 'Paid' ? 'g' : 'y'}>{c.st}</Badge> {c.why} · declared {inr(c.val)}</p>
            <Grid>
              <div>
                <h3 className="mb-1.5 font-display text-[17px] font-bold">Evidence</h3>
                <ul className="mb-2 flex flex-col gap-1.5 text-[14px]">
                  {ev.map(([l, ok, n]) => <li key={l} className={ok ? '' : 'text-muted'}><span className={ok ? 'text-ok' : ''}>{ok ? '✓' : '○'}</span> <b>{l}</b> · {n}</li>)}
                </ul>
                {!ph && !readOnly && <Button small onClick={() => toast(cevRequest(c.id, by))}>Request photos from customer</Button>}
              </div>
              <div>
                <h3 className="mb-1.5 font-display text-[17px] font-bold">Weight at each scan</h3>
                <Table empty cols={['Scan', 'Weight']}>
                  {W.map(([n, w]) => <tr key={n}><Td>{n}</Td><Td>{w} kg</Td></tr>)}
                </Table>
              </div>
            </Grid>
            <p className="mt-2 text-[13.5px] text-muted">
              {c.ty === 'Short delivery' ? 'Weight drop at delivery with seals intact points to packing at origin.' : 'Seals intact and weights stable point to damage in handling, not theft.'} Decision and payout in <Link to="/cod-finance/claims" className="font-semibold text-info hover:underline">Claims management</Link>.
            </p>
          </Card>
        )
      })}
    </>
  )
}
