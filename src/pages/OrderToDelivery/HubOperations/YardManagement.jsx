import { Link } from 'react-router-dom'
import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { BAYS, DAP, GSTEPS, YARD, gStep, yardList } from './services/hubOps.js'
import { FacSelect, useHub } from './components/parts.jsx'

// Overview of the yard. Every move (gate entry with seal check, security, queue, parking, dock,
// exit clearance) is recorded in Gate and yard workflow so no step can be skipped.
export default function YardManagement({ readOnly }) {
  const { fac: f, cityOK } = useHub()
  const list = yardList(f)
  const occ = Object.values(YARD).filter((y) => y.f === f && y.bay && !y.out)
  const state = (t, dir) => {
    const y = YARD[t.id]
    const s = gStep(y)
    if (y?.dock) return `At dock ${y.dock}${s === 6 ? ' · awaiting exit clearance' : ''}`
    if (y?.bay) return `Parked ${y.bay}`
    if (y?.in) return GSTEPS[s]
    return dir === 'Inbound' && t.st === 'Departed' ? `Expected ${fT(t.eta)}` : 'Expected at gate'
  }

  return (
    <>
      <PageHead title="Yard management" sub="Vehicles at the gate, in the yard, on parking bays and at docks, with entry and exit times." actions={<FacSelect cityOK={cityOK} value={f} />} />
      <Kpis items={[{ v: list.filter(([t]) => !YARD[t.id]?.in).length, l: 'Expected' }, { v: list.filter(([t]) => YARD[t.id]?.in).length, l: 'Inside' }, { v: `${occ.length} / ${BAYS.length}`, l: 'Parking bays used' }, { v: DAP.filter((a) => a.f === f && a.st === 'Checked in' && a.trip).length, l: 'At docks' }]} />
      <Card title="Vehicles" action={!readOnly && <Link to="/hub-operations/gate-and-yard-workflow" className="font-semibold text-info">Record moves in Gate and yard workflow</Link>}>
        {list.length ? (
          <Table cols={['Vehicle', 'Trip', 'Direction', 'Gate in', 'Location', 'Seal']}>
            {list.map(([t, dir]) => {
              const y = YARD[t.id]
              return (
                <tr key={t.id}>
                  <Td className="font-mono">{t.veh}<br /><small className="font-sans text-muted">{t.vt} · {t.drv}</small></Td>
                  <Td className="font-mono">{t.id}</Td>
                  <Td>{dir}</Td>
                  <Td>{y?.in ? fT(y.in) : '—'}</Td>
                  <Td>{state(t, dir)}</Td>
                  <Td>{dir === 'Inbound' ? (t.sealOk === false ? <Badge tone="r">Mismatch</Badge> : t.st === 'Arrived' ? <Badge tone="g">Intact</Badge> : '—') : t.seal}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No vehicles expected or inside</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Outbound vehicles leave through the trip dispatch at exit clearance; inbound vehicles gate out after unloading.</p>
      </Card>
      <Card title="Parking bays">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-1.5">
          {BAYS.map((b) => {
            const y = occ.find((x) => x.bay === b)
            return <div key={b} className={`rounded-lg border-[1.5px] px-2 py-1.5 text-xs ${y ? 'border-ink bg-brand-soft' : 'border-dashed border-line'}`}><b className="block font-mono">{b}</b>{y ? y.veh : 'Free'}</div>
          })}
        </div>
      </Card>
    </>
  )
}
