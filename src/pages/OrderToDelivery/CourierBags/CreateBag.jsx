import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { MFS, SEQ, bagOf, dest, isHL, mfDest } from '@/data/hub.js'
import { Button, Card, Field, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { BAG_UI, BT, createBag, nextHub } from './services/bags.js'
import { useBags } from './components/parts.jsx'

export default function CreateBag({ readOnly }) {
  const { orders, cityOK } = useBags()
  const toast = useToast()
  const navigate = useNavigate()
  const fcs = Object.keys(FCS).filter((k) => cityOK(FCS[k].city))
  const [f, setF] = useState({ code: '', bt: 'Small', fc: fcs[0] ?? 'BLR-FC1', to: '' })
  const waiting = (to) => orders.filter((o) => o.st === 'RTD' && !o.bagO && !o.blk && !isHL(o) && o.fc === f.fc && mfDest(o) === to).length
  const lanes = [...new Set(orders.filter((o) => o.st === 'RTD' && o.fc === f.fc && !isHL(o)).map(mfDest))]
  const city = FCS[f.fc]?.city
  const cityStns = Object.keys(STATIONS).filter((k) => STATIONS[k].city === city && !lanes.includes(k))
  const otherHubs = Object.keys(HUBS).filter((h) => h !== city && !lanes.includes(h))
  const c = BT[f.bt]
  const next = f.to && nextHub({ fc: f.fc, to: f.to })
  const create = () => {
    const code = f.code.trim().toUpperCase()
    if (code && MFS.some((m) => m.asset === code || bagOf(m) === code)) return toast(`${code} is already in use on another bag`, true)
    const m = createBag(f.fc, f.to, f.bt, code || undefined)
    BAG_UI.fill = m.id
    toast(`${bagOf(m)} created for ${dest(f.to)} · asset ${m.asset}`)
    navigate('/courier-bags/bag-filling')
  }

  return (
    <>
      <PageHead title="Create bag" sub="Register a reusable bag for a lane: bag barcode, bag type, source hub and destination hub." />
      <Grid>
        <Card title="New bag">
          <Field label="Bag barcode"><input className={inputCls} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder={`BG${SEQ.mf + 1} (scan the reusable bag tag or leave blank)`} /></Field>
          <div className="grid grid-cols-2 gap-x-3">
            <Field label="Bag type"><select className={inputCls} value={f.bt} onChange={(e) => setF({ ...f, bt: e.target.value })}>{Object.keys(BT).map((b) => <option key={b}>{b}</option>)}</select></Field>
            <Field label="Source hub"><select className={inputCls} value={f.fc} onChange={(e) => setF({ ...f, fc: e.target.value, to: '' })}>{fcs.map((k) => <option key={k} value={k}>{FCS[k].name}</option>)}</select></Field>
          </div>
          <Field label="Destination hub">
            <select className={inputCls} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })}>
              <option value="">Select</option>
              {lanes.map((k) => <option key={k} value={k}>{dest(k)} · shipments waiting</option>)}
              {cityStns.map((k) => <option key={k} value={k}>{STATIONS[k].name}</option>)}
              {otherHubs.map((k) => <option key={k} value={k}>{HUBS[k].name}</option>)}
            </select>
          </Field>
          <dl className="mb-3 grid grid-cols-[180px_1fr] gap-y-1 text-sm">
            <dt className="text-muted">Capacity</dt><dd>{c.n} shipments · {c.wt} kg · {c.vol} m³</dd>
            <dt className="text-muted">Shipments waiting for this lane</dt><dd>{f.to ? waiting(f.to) : '—'}</dd>
            <dt className="text-muted">Next hub</dt><dd>{next ? dest(next.nh) : '—'}</dd>
          </dl>
          {!readOnly && <Button variant="primary" disabled={!f.to} onClick={create}>Create bag</Button>}
        </Card>
        <Card title="Bag types">
          <Table cols={['Type', 'Shipments#', 'Weight#', 'Volume#']}>
            {Object.entries(BT).map(([k, v]) => <tr key={k}><Td><b>{k}</b></Td><Td num>{v.n}</Td><Td num>{v.wt} kg</Td><Td num>{v.vol} m³</Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">B2B pallets act as master containers that can hold other bags.</p>
        </Card>
      </Grid>
    </>
  )
}
