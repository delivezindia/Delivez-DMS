import { bump } from '@/data/store.js'
import { Button, Card, Grid, PageHead, inputCls, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { SIM, SIMK, simActuals, simReset } from './services/finance.js'
import { Money, useFin } from './components/parts.jsx'
import { pct } from './components/shared.jsx'

/* ---------- Unit economics ---------- */
const HUES = [210, 30, 280, 160, 0, 60]

export default function UnitEconomics() {
  const { orders } = useFin()
  const toast = useToast()
  const tot = SIMK.reduce((a, [k]) => a + (+SIM[k] || 0), 0)
  const con = SIM.rev - tot
  const set = (k, v) => { SIM[k] = +v; bump() }
  return (
    <>
      <PageHead title="Delivery unit economics" sub="What one delivery really costs against what it earns. Move the sliders, or load the network's actual averages." actions={<><Button onClick={() => toast(simActuals(orders))}>Load network actuals</Button><Button onClick={simReset}>Reset</Button></>} />
      <Grid>
        <Card title="Cost per shipment (₹)">
          {SIMK.map(([k, l]) => (
            <label key={k} className="mb-2 grid grid-cols-[170px_1fr_50px] items-center gap-2 text-[14px]">{l}<input type="range" min="0" max={Math.max(60, Math.ceil(SIM[k] / 10) * 10 + 20)} value={SIM[k]} onChange={(e) => set(k, e.target.value)} /><b className="text-right">₹{SIM[k]}</b></label>
          ))}
          <label className="mt-2 flex max-w-xs flex-col gap-1 text-[13px] text-muted">Net delivery revenue (₹)<input type="number" min="0" className={inputCls} value={SIM.rev} onChange={(e) => set('rev', e.target.value)} /></label>
        </Card>
        <Card title="Result">
          <dl className="grid grid-cols-2 gap-3">
            {[['Total delivery cost', inr(tot)], ['Operating contribution', <Money key="c" v={con} sign />], ['Net revenue', inr(SIM.rev)], ['Contribution margin', `${pct(con, SIM.rev)}%`]].map(([l, v]) => <div key={l}><dt className="text-[13px] text-muted">{l}</dt><dd className="font-display text-3xl font-extrabold">{v}</dd></div>)}
          </dl>
          <div className="my-3 flex h-6 overflow-hidden rounded-md">
            {SIMK.map(([k, l], i) => <i key={k} title={`${l} ₹${SIM[k]}`} style={{ width: `${(SIM[k] / Math.max(SIM.rev, tot)) * 100}%`, background: `hsl(${HUES[i]} 65% 55%)` }} />)}
            {con > 0 && <i title={`Contribution ₹${con}`} style={{ width: `${(con / SIM.rev) * 100}%`, background: '#43d18f' }} />}
          </div>
          <p className="text-[13.5px] text-muted">Break-even revenue {inr(tot)}. Each ₹1 saved on crew allocation adds {SIM.rev ? (100 / SIM.rev).toFixed(1) : 0} points of margin.</p>
        </Card>
      </Grid>
    </>
  )
}
