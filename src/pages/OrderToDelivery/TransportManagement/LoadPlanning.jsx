import { VCAP, VCOST } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fmtN, inr } from '@/utils/format.js'
import { VVOL, bagOf, ldFit, loadSeq, mVol, tType, tVol, tripKm, tripWt } from './services/transport.js'
import { Bar, useTM } from './components/parts.jsx'

export default function LoadPlanning({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const P = trips.filter((t) => t.st === 'Planned')

  return (
    <>
      <PageHead title="Load planning" sub="Weight and volume against each vehicle, chargeable weight, loading order, and a smaller vehicle when the load allows." />
      {!P.length && <Empty>No trips waiting to load</Empty>}
      {P.map((t) => {
        const w = tripWt(t) || t.wt || 0
        const cap = VCAP[t.vt] || 5000
        const v = tVol(t)
        const vc = VVOL[t.vt] || 20
        const vw = Math.round((v * 1e6) / 5000)
        const fit = ldFit(t)
        const seq = loadSeq(t)
        return (
          <Card key={t.id} title={`${t.id} · ${t.vt} · ${tType(t)}`}>
            <div className="mb-3 grid gap-3 sm:grid-cols-2">
              <div><b className="text-[14px]">Weight</b><Bar p={(w / cap) * 100} label={`${fmtN(w)} of ${fmtN(cap)} kg`} /></div>
              <div><b className="text-[14px]">Volume</b><Bar p={(v / vc) * 100} label={`${v} of ${vc} m³ · volumetric ${fmtN(vw)} kg · chargeable ${fmtN(Math.max(w, vw))} kg`} /></div>
            </div>
            {fit && (
              <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-ok bg-[#e1f4ea] p-3 text-[14.5px]">
                <span>Fits a <b>{fit}</b> · saves {inr(((VCOST[t.vt] || 40) - (VCOST[fit] || 40)) * tripKm(t))}</span>
                {!readOnly && <Button small onClick={() => { t.vt = fit; bump(); toast(`${t.id} now on a ${fit}`) }}>Switch to {fit}</Button>}
              </div>
            )}
            {seq.length ? (
              <Table cols={['Load order#', 'Bag', 'Destination', 'Weight#', 'Volume#', 'Position']}>
                {seq.map(([m, pos], i) => (
                  <tr key={m.id}><Td num>{i + 1}</Td><Td className="font-mono">{bagOf(m)}</Td><Td>{dest(m.to)}</Td><Td num>{m.wt} kg</Td><Td num>{mVol(m).toFixed(2)} m³</Td><Td>{pos}</Td></tr>
                ))}
              </Table>
            ) : <p className="text-muted">No bags recorded on this trip.</p>}
          </Card>
        )
      })}
    </>
  )
}
