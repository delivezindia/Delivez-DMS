import { Link } from 'react-router-dom'
import { SKUS } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { claims, liab } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Chip, Empty, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { CEV, cevRequest } from './services/cx.js'

/* ---------- Claims (customer side) ---------- */
const EVID = [['ph', 'Photos of the item and packaging'], ['inv', 'Purchase invoice'], ['pod', 'Proof of delivery'], ['wt', 'Weight at each scan']]

const skuW = (o) => +o.items.reduce((s, i) => s + i.q * (SKUS.find((k) => k.sku === i.sku)?.w ?? 0), 0).toFixed(2)

export default function CxClaims({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const C = claims().filter((c) => !['Paid', 'Rejected'].includes(c.st))
  return (
    <>
      <PageHead title="Claims" sub="Evidence for loss, damage and short-delivery claims. Compensation and recovery are handled in COD & Finance." actions={<Link to="/cod-finance/claims" className="inline-flex min-h-9 items-center rounded-lg border-[1.5px] border-line px-3 text-sm font-semibold hover:border-ink">Open in COD & Finance</Link>} />
      {!C.length ? <Empty>No open claims</Empty> : C.map((c) => {
        const o = fo(c.o)
        const have = { ph: !!CEV[c.id]?.length || c.ty === 'Damaged', inv: true, pod: !!o?.pod, wt: true }
        const wSku = o ? skuW(o) : 0
        const wScans = o ? [['Booking', o.wt], ['Origin hub', o.wt], ['Destination hub', c.ty === 'Short delivery' ? +(o.wt * 0.55).toFixed(2) : o.wt]] : []
        return (
          <Card key={c.id} title={`${c.id} · ${c.ty} · ${c.st}`}>
            <Grid>
              <div>
                <p className="mb-2 text-[14.5px]">{o && <AwbLink o={o} />} · {c.why}</p>
                <p className="mb-3 text-[14px] text-muted">Declared {inr(c.val)} · payable {inr(liab(o, c.val))}</p>
                <ul className="flex flex-col gap-1.5 text-[14px]">{EVID.map(([k, n]) => <li key={k}>{have[k] ? '✓' : '○'} {n} {!have[k] && <Chip>Missing</Chip>}</li>)}</ul>
                {!have.ph && !readOnly && <Button small className="mt-3" onClick={() => toast(cevRequest(c.id))}>Request photos from customer</Button>}
              </div>
              <div>
                <Table cols={['Check point', 'Weight (kg)#']}>
                  {wScans.map(([n, w]) => <tr key={n}><Td>{n}</Td><Td num className={w < wScans[0][1] ? 'font-semibold text-accent' : ''}>{w}</Td></tr>)}
                  <tr><Td>Expected from items</Td><Td num>{wSku || '—'}</Td></tr>
                </Table>
                <p className="mt-2 text-[13.5px] text-muted">A drop in weight between scans points to where the loss happened.</p>
              </div>
            </Grid>
          </Card>
        )
      })}
    </>
  )
}
