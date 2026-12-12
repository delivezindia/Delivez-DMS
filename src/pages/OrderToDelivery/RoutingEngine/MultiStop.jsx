import { useNavigate } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { ST } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { nnSeq } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, PageHead } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { RE_UI } from './services/routing.js'
import { useRE } from './components/parts.jsx'

const STC = { DEL: 'border-ok bg-[#e1f4ea]', OFD: 'border-ink bg-brand', NDR: 'border-accent bg-[#fde8ea]', RTO: 'border-accent bg-[#fde8ea]' }

export default function MultiStop() {
  const { drs } = useRE()
  const navigate = useNavigate()
  const openO = useShipmentDrawer()
  const D = drs.filter((d) => d.st === 'Open')

  return (
    <>
      <PageHead title={`${D.length} multi-stop runs in progress`} sub="Each rider run with its stops, progress and the next stop." />
      {!D.length && <Empty>No open runs in this scope</Empty>}
      {D.map((d) => {
        const seq = nnSeq(d.ids.map(fo).filter(Boolean))
        const done = seq.filter((o) => o.drs === d.id && o.st !== 'OFD').length
        const nx = seq.find((o) => o.st === 'OFD')
        return (
          <Card key={d.id}>
            <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-[19px] font-bold leading-tight">{d.rider} · <span className="font-mono">{d.id}</span></h2>
                <p className="mt-0.5 text-[13.5px] text-muted">{STATIONS[d.stn].name} · started {fT(d.t)} · {done}/{seq.length} done{nx ? ` · next: ${nx.cust}, ${nx.pin}` : ''}</p>
              </div>
              <Button small onClick={() => { RE_UI.rtd = d.id; navigate('/routing-engine/run-sheet-routes') }}>Route</Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {seq.map((o, i) => (
                <button key={o.id} title={`${o.awb} · ${ST[o.st][0]}`} onClick={() => openO(o.id)} className={`flex min-w-[64px] flex-col items-center rounded-lg border px-2 py-1 text-[12.5px] ${STC[o.st] ?? 'border-line bg-panel-2'}`}>
                  <b>{i + 1}</b><span className="max-w-[80px] truncate">{String(o.cust).split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </Card>
        )
      })}
    </>
  )
}
