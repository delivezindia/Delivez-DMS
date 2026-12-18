import { Link } from 'react-router-dom'
import { Card, PageHead } from '@/components/ui'
import { inr, plural } from '@/utils/format.js'
import { codFig } from './services/finance.js'
import { useFin } from './components/parts.jsx'
import { P } from './components/shared.jsx'

/* ---------- COD control centre ---------- */
export default function CodControl() {
  const { stations, drs } = useFin()
  const f = codFig(stations, drs)
  const tiles = [['Total collected', f.col, '', 'cod-collections'], ['Deposited', f.dep, 'text-ok', 'bank-deposits'], ['In cash custody', f.crew + f.hub + f.pend, '', 'crew-cash-custody'], ['Flagged variance', f.vari, 'text-accent', 'reconciliation']]
  const steps = [
    ['Customer payment', `Verified COD collection · ${plural(f.n, 'shipment')} · ${inr(f.col)} (${inr(f.upi)} digital)`, 'cod-collections'],
    ['Delivez Crew custody', `Employee-wise cash ledger · ${inr(f.crew)} with ${plural(f.riders, 'rider')} on run`, 'crew-cash-custody'],
    ['Hub cashier handover', `Count and acknowledgement · ${inr(f.hub)} in station safes`, 'hub-cash-custody'],
    ['Bank deposit', `Deposit reference and evidence · ${inr(f.pend)} pending credit, ${inr(f.dep)} credited`, 'bank-deposits'],
    ['Delivez Vault', `Financial reconciliation and accounting · ${inr(f.posted)} settled`, 'vault-integration'],
  ]
  return (
    <>
      <PageHead title="COD control centre" sub="Cash on delivery from the customer’s hand to Delivez Vault, with every handover and variance." />
      <section className="mb-4 rounded-lg bg-[#111316] p-5 text-white">
        <h2 className="mb-3 font-display text-xl font-bold">COD Control Centre <span aria-hidden="true">💼</span></h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2.5">
          {tiles.map(([l, v, c, to]) => <Link key={l} to={P + to} className="rounded-lg border border-white/15 p-3 hover:border-brand"><small className="text-[#b9b9b2]">{l}</small><b className={`block font-display text-3xl ${c}`}>{inr(v)}</b></Link>)}
        </div>
      </section>
      <Card title="Cash movement">
        <ol className="flex flex-col gap-2">
          {steps.map(([l, d, to], i) => (
            <li key={l}><Link to={P + to} className="flex items-center gap-3 rounded-lg border border-line p-3 hover:border-ink"><b className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-brand">{i + 1}</b><span><b>{l}</b><br /><small className="text-muted">{d}</small></span></Link></li>
          ))}
        </ol>
        <p className="mt-2 text-[13.5px] text-muted">Flagged variance is cash handed in short of what the run sheets say was collected; each item is reviewed in Reconciliation.</p>
      </Card>
    </>
  )
}
