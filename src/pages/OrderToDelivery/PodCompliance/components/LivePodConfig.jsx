/* Live POD configuration (api mode): the proof list per business from the DMS setting "pod.config"
   (Backend src/dms/services/podConfig.js). Same screen and wording as the reference; only city operations or the
   network admin may change a rule (the server decides), every switch is kept in the audit log. */
import { useCallback, useState } from 'react'
import { trackingApi } from '@/services/dmsApi.js'
import { Card, Empty, Grid, PageHead, useToast } from '@/components/ui'
import { useLoad, Waiting } from '@/pages/OrderToDelivery/HubOperations/components/LiveYard.jsx'
import { BUS, PODG, POD_UI, podWarn } from '../services/pod.js'

const TITLE = 'Proof of delivery configuration'
const NO_EDIT = 'Only city operations or the network admin can change POD rules'

export function LivePodConfig({ readOnly }) {
  const toast = useToast()
  const fn = useCallback(() => trackingApi.podConfig(), [])
  const { data, err, load, setData } = useLoad(fn)
  const [b, setB] = useState(() => (BUS.some((x) => x[0] === POD_UI.b) ? POD_UI.b : 'exp'))
  const [busy, setBusy] = useState('')
  if (!data) return <Waiting title={TITLE} err={err} load={load} />
  const c = data.cfg[b] || {}
  const W = podWarn(c)
  const on = PODG.flatMap((g) => g[2]).filter(([k]) => c[k])
  const pick = (v) => { POD_UI.b = v; setB(v) }
  const flip = async (k, v) => {
    if (readOnly || !data.canEdit) return toast(NO_EDIT, true)
    if (busy) return
    setBusy(k)
    try {
      const r = await trackingApi.podSet(b, k, v)
      setData({ ...data, cfg: r.cfg })
    } catch (e) {
      toast(e.message || 'Could not save', true)
    } finally { setBusy('') }
  }

  return (
    <>
      <PageHead
        title={TITLE}
        sub="The proof a rider must capture, set per business. The rider app follows this list at the doorstep."
        actions={
          <select aria-label="Business" className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={b} onChange={(e) => pick(e.target.value)}>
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
                <input type="checkbox" role="switch" aria-label={l} className="size-5 accent-[#111]" checked={!!c[k]} disabled={readOnly || !!busy} onChange={(e) => flip(k, e.target.checked)} />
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
