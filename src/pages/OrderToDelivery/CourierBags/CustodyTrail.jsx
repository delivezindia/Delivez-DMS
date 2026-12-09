import { MFS, bagOf, dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Card, Empty, LinkBtn, PageHead, inputCls } from '@/components/ui'
import { BAG_UI, assetOf, custody } from './services/bags.js'
import { Timeline, useBags } from './components/parts.jsx'

export default function CustodyTrail() {
  useBags()
  const q = BAG_UI.cust.trim().toUpperCase().replace(/^BG/, 'MF')
  const m = q && MFS.find((x) => x.id === q)
  const recent = MFS.filter((x) => x.trip).slice(-8).reverse()
  return (
    <>
      <PageHead title="Bag custody" sub="Who was responsible for a bag at each handover, from creation to de-bagging." />
      <Card title="Find a bag">
        <input className={`${inputCls} font-mono`} aria-label="Bag number" placeholder="e.g. BG3120" value={BAG_UI.cust} onChange={(e) => { BAG_UI.cust = e.target.value; bump() }} />
        <p className="mt-2 text-sm text-muted">Recent: {recent.map((x) => <LinkBtn key={x.id} className="mr-2 font-mono" onClick={() => { BAG_UI.cust = bagOf(x); bump() }}>{bagOf(x)}</LinkBtn>)}</p>
      </Card>
      {q && (m ? <Card title={`${bagOf(m)} · ${assetOf(m)} · ${dest(m.to)}`}><Timeline events={custody(m)} /></Card> : <Empty>No bag found</Empty>)}
    </>
  )
}
