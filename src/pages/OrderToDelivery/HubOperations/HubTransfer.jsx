import { crewId, dest, gm, hubName } from '@/data/hub.js'
import { USE_API } from '@/config/env.js'
import { LiveHubTransfer } from './components/LiveHub.jsx'
import { Card, PageHead, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { h01 } from './services/hubOps.js'
import { HT, useHub } from './components/parts.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function HubTransfer(props) {
  return USE_API ? <LiveHubTransfer {...props} /> : <SampleHubTransfer {...props} />
}

function SampleHubTransfer() {
  const { TR } = useHub()
  const L = TR.filter((t) => t.kind === 'Line-haul').slice(-25).reverse()
  return (
    <>
      <PageHead title="Hub transfers" sub="Inter-hub movements with the full chain of custody: who held the shipments, from when, under which seal." />
      <Card title={`${L.length} transfers`}>
          <HT cols={['Trip', 'Lane', 'Chain of custody', 'Gaps']}>
            {L.map((t) => {
              const bags = (t.mfs || []).map(gm).filter(Boolean)
              const allRec = bags.every((m) => m.rec || m.bscan)
              const arr = !!t.arr
              const pl = t.st === 'Planned'
              const gaps = [t.sealOk === false && 'Seal mismatch', arr && !allRec && Date.now() - t.arr > 6 * 3600e3 && 'Bags unscanned over 6 h'].filter(Boolean)
              const steps = [
                ['Warehouse handover', t.hov?.ok ? `${fT(t.hov.ok)} · ${crewId(t)}` : pl ? '' : 'Before tracking · seal applied', !!t.hov?.ok || !pl],
                ['Departed', t.dep ? `${fT(t.dep)} · seal ${t.seal}` : '', !!t.dep],
                ['In transit', t.st === 'Departed' ? `GPS ping ${1 + Math.floor(h01(t.id + Math.floor(Date.now() / 6e5)) * 9)} min ago` : arr ? 'Tracked end to end' : '', !pl],
                ['Arrived', arr ? `${fT(t.arr)} · seal ${t.sealOk === false ? 'MISMATCH' : 'matched'}` : '', arr && t.sealOk !== false],
                ['Bags received', arr ? (allRec ? 'All bags scanned or reconciled' : 'Bag scans pending') : '', arr && allRec],
              ]
              return (
                <tr key={t.id} className={gaps.length ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.veh}</small></Td>
                  <Td>{hubName(t.from)} → {dest(t.to)}<br /><small className="text-muted">{t.drv}</small></Td>
                  <Td><ul className="text-[13px]">{steps.map(([l, d, ok]) => <li key={l} className={ok ? '' : 'text-muted'}><b className={ok ? 'text-ok' : 'text-[#9a6b00]'}>{ok ? '✓' : '○'}</b> <b>{l}</b>{d ? ` · ${d}` : ''}</li>)}</ul></Td>
                  <Td>{gaps.length ? gaps.map((g) => <span key={g} className="mr-1 inline-block rounded-md bg-[#fde8ea] px-1.5 text-xs font-semibold text-accent">{g}</span>) : <small className="text-muted">None</small>}</Td>
                </tr>
              )
            })}
          </HT>
      </Card>
    </>
  )
}
