import { MFS, bagOf } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Card, Field, LinkBtn, PageHead, inputCls } from '@/components/ui'
import { BAG_UI, assetOf, bdest, custody } from './services/bags.js'
import { Timeline, useBags } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveCustodyTrail } from './components/LiveBags.jsx'

function SampleCustodyTrail() {
  const { MF } = useBags()
  const q = BAG_UI.cust.trim().toUpperCase().replace(/^BG/, 'MF')
  const m = q && MFS.find((x) => x.id === q)
  const R = MF.filter((x) => x.trip).slice(-8).reverse()
  const pick = (v) => {
    BAG_UI.cust = v
    bump()
  }
  return (
    <>
      <PageHead title="Bag custody" sub="Who was responsible for a bag at each handover, from creation to de-bagging." />
      <Card title="Find a bag">
        <Field label="Bag number"><input className={inputCls} placeholder="e.g. BG3120" defaultValue={BAG_UI.cust} key={BAG_UI.cust} onBlur={(e) => pick(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && pick(e.currentTarget.value)} /></Field>
        <p className="text-[13.5px] text-muted">Recent: {R.map((x, i) => <span key={x.id}>{i > 0 && ' · '}<LinkBtn className="font-mono" onClick={() => pick(bagOf(x))}>{bagOf(x)}</LinkBtn></span>)}</p>
      </Card>
      {m ? (
        <Card title={`${bagOf(m)} · ${assetOf(m)} · ${bdest(m.to)}`}><Timeline events={custody(m)} /></Card>
      ) : BAG_UI.cust ? <p className="font-semibold text-accent">No bag found</p> : null}
    </>
  )
}

// api mode: the same screen on the WMS bags (through the DMS server)
export default function CustodyTrail(props) {
  return USE_API ? <LiveCustodyTrail {...props} /> : <SampleCustodyTrail {...props} />
}
