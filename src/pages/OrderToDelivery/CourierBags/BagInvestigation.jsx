import { useState } from 'react'
import { MFS, bagOf } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { CASES, caseOpen, caseSync, custody } from './services/bags.js'
import { Timeline, useBags } from './components/parts.jsx'

const OWNERS = ['Ravi (hub supervisor)', 'Security desk', 'Line-haul controller', 'Station manager']
const RES = ['Found and reconciled', 'Rerouted to correct hub', 'Written off · claim raised']
const TYPES = ['Tamper', 'Missing shipment', 'Misroute', 'Lost bag']

export default function BagInvestigation({ readOnly }) {
  useBags()
  caseSync()
  const toast = useToast()
  const [own, setOwn] = useState({})
  const [lost, setLost] = useState('')
  const report = () => {
    const v = lost.trim().toUpperCase()
    const m = MFS.find((x) => bagOf(x) === v || x.id === v)
    if (!m) return toast('Bag not found', true)
    caseOpen(m, 'Lost bag', 'Reported missing by operations')
    setLost('')
    bump()
    toast('Lost bag case opened')
  }
  return (
    <>
      <PageHead title="Discrepancy investigation" sub="Tamper, missing shipment, misroute and lost bag cases with the custody trail, an owner and a resolution." />
      <Kpis items={[{ v: CASES.filter((c) => c.st === 'Open').length, l: 'Open', tone: 'r' }, { v: CASES.filter((c) => c.st === 'Investigating').length, l: 'Investigating' }, { v: CASES.filter((c) => c.st === 'Closed').length, l: 'Closed' }, ...TYPES.map((t) => ({ v: CASES.filter((c) => c.type === t).length, l: t }))]} />
      {!readOnly && (
        <Card title="Report a lost bag">
          <div className="flex gap-2"><input className={`${inputCls} font-mono`} placeholder="Bag number, e.g. BG3120" value={lost} onChange={(e) => setLost(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && report()} /><Button onClick={report}>Open case</Button></div>
        </Card>
      )}
      {CASES.length ? CASES.slice().reverse().map((c) => {
        const m = MFS.find((x) => x.id === c.bag)
        return (
          <Card key={c.id} title={`${c.id} · ${c.type} · ${bagOf(m)}`} action={<Badge tone={c.st === 'Closed' ? 'g' : c.st === 'Open' ? 'r' : 'y'}>{c.st}</Badge>}>
            <p className="mb-2 text-sm">{c.note}{c.own && <small className="text-muted"> · owner {c.own}</small>}</p>
            <details className="mb-2"><summary className="cursor-pointer font-semibold">Custody trail</summary><div className="mt-2"><Timeline events={custody(m)} /></div></details>
            <ul className="mb-2 text-[13px] text-muted">{c.log.map(([t, l], i) => <li key={i}>{fT(t)} · {l}</li>)}</ul>
            {c.st === 'Closed' ? <p className="font-semibold text-ok">{c.res}</p> : !readOnly && (
              <div className="flex flex-wrap items-center gap-2">
                {!c.own && (
                  <>
                    <select className="min-h-9 rounded-md border border-line px-2" value={own[c.id] ?? OWNERS[0]} onChange={(e) => setOwn({ ...own, [c.id]: e.target.value })}>{OWNERS.map((o) => <option key={o}>{o}</option>)}</select>
                    <Button small onClick={() => { c.own = own[c.id] ?? OWNERS[0]; c.st = 'Investigating'; c.log.push([Date.now(), `Assigned to ${c.own}`]); bump() }}>Assign</Button>
                  </>
                )}
                {RES.map((r) => <Button key={r} small variant={r.startsWith('Found') ? 'primary' : 'default'} onClick={() => { Object.assign(c, { st: 'Closed', res: r }); c.log.push([Date.now(), `Closed · ${r}`]); bump(); toast(`${c.id} closed`) }}>{r}</Button>)}
              </div>
            )}
          </Card>
        )
      }) : <Empty>No discrepancies</Empty>}
    </>
  )
}
