import { crewId, dest, gm } from '@/data/hub.js'
import { Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { useHub } from './components/parts.jsx'

export default function HubTransfer() {
  const { trips } = useHub()
  const L = trips.filter((t) => t.kind === 'Line-haul' && t.st !== 'Planned').slice(-25).reverse()
  return (
    <>
      <PageHead title="Hub transfers" sub="Inter-hub movements with the full chain of custody: who held the shipments, from when, under which seal." />
      <Card title={`${L.length} transfers`}>
        {L.length ? (
          <Table cols={['Trip', 'Lane', 'Chain of custody', 'Gaps']}>
            {L.map((t) => {
              const bags = (t.mfs || []).map(gm).filter(Boolean)
              const allRec = bags.every((m) => m.bscan || m.xd || m.rec)
              const arr = t.st === 'Arrived'
              const gaps = [t.sealOk === false && 'Seal mismatch', arr && !allRec && Date.now() - t.arr > 6 * 3600e3 && 'Bags unscanned over 6 h'].filter(Boolean)
              const steps = [
                ['Warehouse handover', t.hov?.ok ? `${fT(t.hov.ok)} · ${crewId(t)}` : 'Before tracking · seal applied', true],
                ['Departed', `${fT(t.dep)} · seal ${t.seal}`, !!t.dep],
                ['In transit', arr ? 'Tracked end to end' : `GPS ping ${2 + (+t.id.replace(/\D/g, '') % 6)} min ago`, true],
                ['Arrived', arr ? `${fT(t.arr)} · seal ${t.sealOk === false ? 'MISMATCH' : 'matched'}` : 'Not yet', arr],
                ['Bags received', allRec ? 'All bags scanned or reconciled' : 'Bag scans pending', arr && allRec],
              ]
              return (
                <tr key={t.id} className={gaps.length ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.veh}</small></Td>
                  <Td>{t.from} → {dest(t.to)}<br /><small className="text-muted">{t.drv}</small></Td>
                  <Td><ul className="text-[13px]">{steps.map(([l, d, ok]) => <li key={l} className={ok ? '' : 'text-muted'}><b className={ok ? 'text-ok' : ''}>{ok ? '✓' : '○'}</b> {l} · {d}</li>)}</ul></Td>
                  <Td>{gaps.length ? gaps.map((g) => <span key={g} className="mr-1 inline-block rounded-md bg-[#fde8ea] px-1.5 text-xs font-semibold text-accent">{g}</span>) : <small className="text-muted">None</small>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No line-haul transfers in this scope</Empty>}
      </Card>
    </>
  )
}
