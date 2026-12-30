import { VCAP, VCOST } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Grid, PageHead, Td, useToast } from '@/components/ui'
import { fmtN, inr } from '@/utils/format.js'
import { FD_VT, LH_VT, VVOL, bagOf, gm, loadSeq, mVol, tType, tripKm, tripWt } from './services/transport.js'
import { HT, UBar, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveLoadPlanning } from './components/LiveTransport.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function LoadPlanning(props) {
  return USE_API ? <LiveLoadPlanning {...props} /> : <SampleLoadPlanning {...props} />
}

function SampleLoadPlanning({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const P = trips.filter((t) => t.st === 'Planned')
  const ldDown = (t, vt) => {
    t.vt = vt
    bump()
    toast(`${t.id} now on a ${t.vt}`)
  }

  return (
    <>
      <PageHead title="Load planning" sub="Weight and volume against each vehicle, chargeable weight, loading order, and a smaller vehicle when the load allows." />
      {P.length ? P.map((t) => {
        const w = tripWt(t)
        const cw = VCAP[t.vt] || 5000
        const v = (t.mfs || []).map(gm).filter(Boolean).reduce((a, m) => a + mVol(m), 0)
        const cv = VVOL[t.vt] || 20
        const vw = (v * 1e6) / 5000
        const ch = Math.max(w, vw)
        const fit = Object.keys(VVOL).filter((x) => (t.kind === 'Feeder' ? FD_VT : LH_VT).includes(x) && VCAP[x] >= w * 1.1 && VVOL[x] >= v * 1.1).sort((a, b) => VCAP[a] - VCAP[b])[0]
        return (
          <Card key={t.id} title={`${t.id} · ${t.vt} · ${tType(t)}`}>
            <Grid>
              <div><p className="mb-1">Weight</p><UBar u={Math.round((w / cw) * 100)} /><small className="text-muted">{w} of {fmtN(cw)} kg</small></div>
              <div><p className="mb-1">Volume</p><UBar u={Math.round((v / cv) * 100)} /><small className="text-muted">{v.toFixed(2)} of {cv} m³ · volumetric {fmtN(vw)} kg · chargeable {fmtN(ch)} kg</small></div>
            </Grid>
            {fit && fit !== t.vt && VCAP[fit] < cw && (
              <p className="my-2.5 font-semibold text-ok">Fits a {fit} · saves {inr((VCOST[t.vt] - VCOST[fit]) * tripKm(t))} {!readOnly && <Button small onClick={() => ldDown(t, fit)}>Switch to {fit}</Button>}</p>
            )}
            <HT cols={['Load order#', 'Bag', 'Destination', 'Weight#', 'Volume#', 'Position']}>
              {loadSeq(t).map(([m, pos], i) => (
                <tr key={m.id}><Td num>{i + 1}</Td><Td className="font-mono">{bagOf(m)}</Td><Td>{dest(m.to)}</Td><Td num>{m.wt} kg</Td><Td num>{mVol(m).toFixed(2)} m³</Td><Td>{pos}</Td></tr>
              ))}
            </HT>
          </Card>
        )
      }) : <Empty>No trips waiting to load</Empty>}
    </>
  )
}
