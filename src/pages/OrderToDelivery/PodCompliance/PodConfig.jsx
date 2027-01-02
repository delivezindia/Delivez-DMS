import { useAuth } from '@/context/AuthContext.jsx'
import { bump } from '@/data/store.js'
import { canEdit } from '@/pages/OrderToDelivery/RoutingEngine/services/rules.js'
import { Card, Empty, Grid, PageHead, useToast } from '@/components/ui'
import { BUS, PODC, PODG, POD_UI, podOn, podToggle, podWarn } from './services/pod.js'
import { USE_API } from '@/config/env.js'
import { LivePodConfig } from './components/LivePodConfig.jsx'

export default function PodConfig(props) {
  return USE_API ? <LivePodConfig {...props} /> : <SamplePodConfig {...props} />
}

function SamplePodConfig({ readOnly }) {
  const { user } = useAuth()
  const toast = useToast()
  const b = BUS.some((x) => x[0] === POD_UI.b) ? POD_UI.b : 'exp'
  const c = PODC(b)
  const W = podWarn(c)
  const on = podOn(b)
  // As the artifact: only city operations or the network admin may change a rule; anyone else gets the
  // message and the switch stays as it was.
  const flip = (k, v) => {
    if (readOnly || !canEdit(user?.role)) return toast('Only city operations or the network admin can change POD rules', true)
    podToggle(b, k, v, user?.name)
  }

  return (
    <>
      <PageHead
        title="Proof of delivery configuration"
        sub="The proof a rider must capture, set per business. The rider app follows this list at the doorstep."
        actions={
          <select aria-label="Business" className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={b} onChange={(e) => { POD_UI.b = e.target.value; bump() }}>
            {BUS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        }
      />
      {PODG.map(([g, col, items]) => (
        <section key={g} className="mb-4">
          <h3 className="mb-2 border-l-4 pl-2 font-display text-lg font-bold" style={{ borderColor: col }}>{g}</h3>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-2">
            {items.map(([k, l, d]) => (
              <label key={k} className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 ${c[k] ? 'border-ink bg-brand/10' : 'border-line bg-panel'}`}>
                <span><b className="block">{l}</b><small className="text-muted">{d}</small></span>
                <input type="checkbox" role="switch" aria-label={l} className="size-5 accent-[#111]" checked={!!c[k]} disabled={readOnly} onChange={(e) => flip(k, e.target.checked)} />
              </label>
            ))}
          </div>
        </section>
      ))}
      <Grid>
        <Card title="Rider app will ask for">
          {on.length ? <ol className="list-decimal pl-5 text-[14.5px]">{on.map(([k, l]) => <li key={k}>{l}</li>)}</ol> : <Empty>Nothing</Empty>}
        </Card>
        <Card title="Checks">
          {W.length ? <ul className="flex flex-col gap-1 text-[14.5px] text-accent">{W.map((w) => <li key={w}><b>✕</b> {w}</li>)}</ul> : <p className="font-semibold text-ok">✓ Configuration is consistent</p>}
        </Card>
      </Grid>
    </>
  )
}
