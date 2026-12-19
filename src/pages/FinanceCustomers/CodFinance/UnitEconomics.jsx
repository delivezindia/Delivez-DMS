import { bump } from '@/data/store.js'
import { Button, Card, Grid, PageHead, inputCls, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { SIM, SIMK, simActuals, simReset } from './services/finance.js'
import { useFin } from './components/parts.jsx'

/* ---------- Unit economics ---------- */
export default function UnitEconomics({ readOnly }) {
  const { orders } = useFin()
  const toast = useToast()
  const tot = SIMK.reduce((a, [k]) => a + (+SIM[k] || 0), 0)
  const con = SIM.rev - tot
  const m = SIM.rev ? (con / SIM.rev) * 100 : 0
  const set = (k, v) => { SIM[k] = k === 'rev' ? Math.max(0, +v || 0) : +v; bump() }
  const tone = (v) => (v >= 0 ? 'text-ok' : 'text-accent')
  return (
    <>
      <PageHead title="Delivery unit economics" sub="What one delivery really costs against what it earns. Move the sliders, or load the network's actual averages." actions={!readOnly && <><Button onClick={() => toast(simActuals(orders))}>Load network actuals</Button><Button onClick={simReset}>Reset</Button></>} />
      <Grid>
        <Card title="Cost per shipment (₹)">
          {SIMK.map(([k, l]) => (
            <label key={k} className="mb-2 grid grid-cols-[minmax(0,170px)_minmax(0,1fr)_50px] items-center gap-2 text-[14px]">{l}<input type="range" min="0" max={Math.max(60, Math.ceil(SIM[k] / 10) * 10 + 20)} value={SIM[k]} disabled={readOnly} onChange={(e) => set(k, e.target.value)} /><b className="text-right">₹{SIM[k]}</b></label>
          ))}
          <label className="mt-2 flex max-w-xs flex-col gap-1 text-[13px] text-muted">Net delivery revenue (₹)<input type="number" min="0" className={inputCls} value={SIM.rev} disabled={readOnly} onChange={(e) => set('rev', e.target.value)} /></label>
        </Card>
        <Card title="Result">
          <dl className="grid grid-cols-2 gap-3">
            {[['Total delivery cost', inr(tot)], ['Operating contribution', <span key="c" className={tone(con)}>{con < 0 ? '−' : ''}₹{Math.abs(con).toFixed(2)}</span>], ['Net revenue', inr(SIM.rev)], ['Contribution margin', <span key="m" className={tone(m)}>{m.toFixed(1)}%</span>]].map(([l, v]) => <div key={l}><dt className="text-[13px] text-muted">{l}</dt><dd className="font-display text-3xl font-extrabold">{v}</dd></div>)}
          </dl>
          <div className="my-3 flex h-6 overflow-hidden rounded-md">
            {SIMK.map(([k, l], i) => <i key={k} title={`${l} ₹${SIM[k]}`} style={{ flex: SIM[k], background: `hsl(${45 - i * 7} ${90 - i * 8}% ${50 + i * 6}%)` }} />)}
            {con > 0 && <i title="Contribution" style={{ flex: con, background: '#e1f4ea' }} />}
          </div>
          <p className="text-[13.5px] text-muted">Break-even revenue ₹{tot}. Each ₹1 saved on crew allocation adds {SIM.rev ? (100 / SIM.rev).toFixed(1) : 0} points of margin.</p>
        </Card>
      </Grid>
    </>
  )
}
