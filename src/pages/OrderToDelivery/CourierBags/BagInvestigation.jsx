import { MFS, bagOf } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Field, Kpis, PageHead, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { CASES, caseOpen, caseSync, custody } from './services/bags.js'
import { Timeline, useBags } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBagInvestigation } from './components/LiveBags.jsx'

const OWNERS = ['Ravi (hub supervisor)', 'Security desk', 'Line-haul controller', 'Station manager']
const RES = ['Found and reconciled', 'Rerouted to correct hub', 'Written off · claim raised']
const TYPES = ['Tamper', 'Missing shipment', 'Misroute', 'Lost bag']
const OWN = {}

// api mode: live cases (same screen and wording); sample mode: the reference screen as it was
export default function BagInvestigation(props) {
  return USE_API ? <LiveBagInvestigation {...props} /> : <SampleBagInvestigation {...props} />
}

function SampleBagInvestigation({ readOnly }) {
  useBags()
  caseSync()
  const toast = useToast()
  const C = CASES.slice().reverse()
  const lost = (raw) => {
    const v = raw.trim().toUpperCase().replace(/^BG/, 'MF')
    if (!v) return
    const m = MFS.find((x) => x.id === v)
    if (!m) return toast('Bag not found', true)
    if (readOnly) return toast('Not allowed for this role', true)
    caseOpen(m, 'Lost bag', 'Reported missing by operations')
    bump()
    toast('Lost bag case opened')
  }
  return (
    <>
      <PageHead title="Discrepancy investigation" sub="Tamper, missing shipment, misroute and lost bag cases with the custody trail, an owner and a resolution." />
      <Kpis items={[
        { v: C.filter((c) => c.st === 'Open').length, l: 'Open', tone: 'r' },
        { v: C.filter((c) => c.st === 'Investigating').length, l: 'Investigating' },
        { v: C.filter((c) => c.st === 'Closed').length, l: 'Closed' },
        ...TYPES.map((t) => ({ v: C.filter((c) => c.type === t).length, l: t })),
      ]} />
      {!readOnly && (
        <div className="mb-3 max-w-[260px]">
          <Field label="Report a lost bag"><input className={inputCls} placeholder="Bag number, e.g. BG3120" onBlur={(e) => { lost(e.target.value); e.target.value = '' }} onKeyDown={(e) => { if (e.key === 'Enter') { lost(e.currentTarget.value); e.currentTarget.value = '' } }} /></Field>
        </div>
      )}
      {C.length ? C.map((c) => {
        const m = MFS.find((x) => x.id === c.bag)
        return (
          <Card key={c.id} title={`${c.id} · ${c.type} · ${m ? bagOf(m) : c.bag}`}>
            <p className="mb-2"><Badge tone={c.st === 'Closed' ? 'g' : c.st === 'Open' ? 'r' : 'y'}>{c.st}</Badge> {c.note}{c.own && ` · owner ${c.own}`}</p>
            {m && <details className="mb-2"><summary className="cursor-pointer font-semibold">Custody trail</summary><div className="mt-2"><Timeline events={custody(m)} /></div></details>}
            <ul className="mb-2 text-sm">{c.log.map(([t, l], i) => <li key={i} className="border-b border-line py-1"><small className="text-muted">{fT(t)}</small> {l}</li>)}</ul>
            {c.st !== 'Closed' ? !readOnly && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {!c.own && (
                  <>
                    <select aria-label="Owner" className="min-h-9 max-w-[240px] rounded-md border border-line px-2" defaultValue={OWN[c.id] ?? OWNERS[0]} onChange={(e) => (OWN[c.id] = e.target.value)}>{OWNERS.map((o) => <option key={o}>{o}</option>)}</select>
                    <Button small onClick={() => { c.own = OWN[c.id] ?? OWNERS[0]; c.st = 'Investigating'; c.log.push([Date.now(), `Assigned to ${c.own}`]); bump() }}>Assign</Button>
                  </>
                )}
                {RES.map((r) => <Button key={r} small onClick={() => { c.st = 'Closed'; c.res = r; c.log.push([Date.now(), `Closed · ${r}`]); bump(); toast(`${c.id} closed`) }}>{r}</Button>)}
              </div>
            ) : <p className="mt-1.5 font-semibold text-ok">{c.res}</p>}
          </Card>
        )
      }) : null}
    </>
  )
}
