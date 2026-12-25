import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { BULK_RUNS, MERCHANT, PICKUPS, pkVehicles, vNeed } from '@/data/pickups.js'
import { vehicleOk } from '@/data/fleet.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { VehicleOptions, usePickups } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBulkPickup } from './components/LivePickups.jsx'

const runPickups = (b) => b.ids.map((id) => PICKUPS.find((p) => p.id === id)).filter(Boolean)
const sumWt = (L) => L.reduce((a, p) => a + p.wt, 0)

function SampleBulkPickup({ readOnly }) {
  const { pickups, stations } = usePickups()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')

  const cand = pickups.filter((p) => p.st === 'Requested' && p.ap && !p.bulk && !MERCHANT.hold[p.mer])
  const groups = stations.map((k) => [k, cand.filter((p) => p.stn === k)]).filter(([, L]) => L.length >= 2)
  const runs = BULK_RUNS.filter((b) => stations.includes(b.stn))

  const consolidate = (k, L) => {
    if (L.length < 2) return toast('Need at least two pickups', true)
    const b = { id: `BP${101 + BULK_RUNS.length}`, stn: k, ids: L.map((p) => p.id), st: 'Consolidated', t: Date.now() }
    BULK_RUNS.push(b)
    L.forEach((p) => (p.bulk = b.id))
    bump()
    toast(`${L.length} pickups consolidated into ${b.id}`)
  }
  const assign = () => {
    // The list disables vehicles that are too small or inactive; this guards the save as well.
    if (!f.v || !vehicleOk(pkVehicles(dlg.stn).find((x) => x.id === f.v), sumWt(runPickups(dlg)))) return setErr('Choose a vehicle that can carry the combined load')
    Object.assign(dlg, { st: 'Assigned', r: f.r, v: f.v })
    runPickups(dlg).forEach((p) => Object.assign(p, { r: f.r, v: f.v, st: 'Assigned' }))
    bump()
    setDlg(null)
    toast(`${dlg.id} assigned to ${f.r}`)
  }

  return (
    <>
      <PageHead title="Bulk pickup" sub="Consolidate several pickups from the same origin into one collection run, then assign one crew member and a vehicle sized for the combined load." />
      <Kpis
        items={[
          { v: groups.length, l: 'Origins with 2+ pickups' },
          { v: groups.reduce((a, [, L]) => a + L.length, 0), l: 'Pickups that can be combined' },
          { v: runs.filter((b) => b.st === 'Consolidated').length, l: 'Consolidated, to assign' },
          { v: runs.filter((b) => b.st === 'Assigned').length, l: 'Bulk runs assigned' },
        ]}
      />
      <Card title="Ready to consolidate">
        {groups.length ? (
          <Table cols={['Origin', 'Pickups', 'Shipments#', 'Consolidated weight#', 'Vehicle needed', '']}>
            {groups.map(([k, L]) => (
              <tr key={k}>
                <Td><b>{STATIONS[k].name}</b><br /><small className="text-muted">{STATIONS[k].area}</small></Td>
                <Td>{L.map((p) => <div key={p.id}><span className="font-mono">{p.id}</span> {p.mer}</div>)}</Td>
                <Td num>{L.reduce((a, p) => a + p.pk, 0)}</Td>
                <Td num>{sumWt(L).toFixed(1)} kg</Td>
                <Td>{vNeed(sumWt(L))}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => consolidate(k, L)}>Consolidate</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No origin has more than one approved, unassigned pickup</Empty>
        )}
      </Card>
      <Card title="Bulk runs">
        {runs.length ? (
          <Table cols={['Bulk ID', 'Origin', 'Pickups#', 'Shipments#', 'Weight#', 'Crew and vehicle', 'Status', '']}>
            {runs.map((b) => {
              const L = runPickups(b)
              return (
                <tr key={b.id}>
                  <Td className="font-mono">{b.id}</Td>
                  <Td>{STATIONS[b.stn].name}</Td>
                  <Td num>{L.length}</Td>
                  <Td num>{L.reduce((a, p) => a + p.pk, 0)}</Td>
                  <Td num>{sumWt(L).toFixed(1)} kg</Td>
                  <Td>{b.r ? <>{b.r}<br /><small className="font-mono text-muted">{b.v}</small></> : '—'}</Td>
                  <Td><Badge tone={b.st === 'Assigned' ? 'g' : 'y'}>{b.st}</Badge></Td>
                  <Td>{!readOnly && b.st === 'Consolidated' && <Button small variant="primary" onClick={() => { setF({ r: RIDERS[b.stn][0], v: '' }); setErr(''); setDlg(b) }}>Assign</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No bulk runs yet</Empty>
        )}
      </Card>
      {dlg && (
        <Modal title={`Assign ${dlg.id}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={assign}>Assign</Button></>}>
          <p className="mb-3 text-sm text-muted">{plural(dlg.ids.length, 'pickup')} · {sumWt(runPickups(dlg)).toFixed(1)} kg · needs a {vNeed(sumWt(runPickups(dlg))).toLowerCase()} or bigger</p>
          <Field label="Crew"><select className={inputCls} value={f.r} onChange={(e) => setF({ ...f, r: e.target.value })}>{RIDERS[dlg.stn].map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Vehicle">
            <select className={inputCls} value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })}>
              <option value="">Select</option>
              <VehicleOptions stn={dlg.stn} wt={sumWt(runPickups(dlg))} />
            </select>
          </Field>
          {err && <p className="font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}

// api mode: the same screen on the server's pickups
export default function BulkPickup(props) {
  return USE_API ? <LiveBulkPickup {...props} /> : <SampleBulkPickup {...props} />
}
