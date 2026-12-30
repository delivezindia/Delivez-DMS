import { useState } from 'react'
import { HUBS } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Chip, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { DOW, LH_VT, SCHED, lh, nextDep, schGen, schNew } from './services/transport.js'
import { Frm, HT, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveTransportScheduling } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function TransportScheduling(props) {
  return USE_API ? <LiveTransportScheduling {...props} /> : <SampleTransportScheduling {...props} />
}

const Fld = ({ label, children }) => <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>{label}</span>{children}</label>

function SampleTransportScheduling({ readOnly }) {
  const { cityOK, bags } = useTM()
  const toast = useToast()
  const HK = Object.keys(HUBS)
  const [f, setF] = useState({ from: HK[0], to: HK[1], dep: '22:00', vt: LH_VT[0] })
  const L = SCHED.filter((s) => cityOK(s.from) || cityOK(s.to))
  const today = new Date().getDay()
  const gen = () => {
    const r = schGen(bags)
    toast(`${plural(r.n, 'scheduled trip')} created · ${r.skip} skipped with no freight`)
  }
  const add = () => {
    const r = schNew(f.from, f.to, f.dep, f.vt)
    if (r.err) return toast(r.err, true)
    toast('Schedule added')
  }
  const tog = (s) => {
    s.on = s.on ? 0 : 1
    bump()
  }

  return (
    <>
      <PageHead title="Transport scheduling" sub="Recurring line-haul routes with fixed departure days and times. Generate today's trips from waiting freight." actions={!readOnly && <Button variant="yellow" onClick={gen}>Generate today&apos;s trips</Button>} />
      <Card title={`${L.length} schedules`}>
        <HT cols={['Route', 'Days', 'Departs', 'Vehicle', 'Transit', 'Next departure', 'Active', '']}>
          {L.map((s) => (
            <tr key={s.id} className={s.on ? '' : '[&>td]:bg-[#fde8ea]'}>
              <Td><b>{HUBS[s.from].name} → {HUBS[s.to].name}</b><br /><small className="font-mono text-muted">{s.id}</small></Td>
              <Td>{s.days.length === 7 ? 'Daily' : s.days.map((d) => DOW[d]).join(', ')}</Td>
              <Td>{s.dep}</Td><Td>{s.vt}</Td><Td>{lh(s.from, s.to)} h</Td>
              <Td>{s.on ? fT(nextDep(s)) : '—'}{!!s.on && s.days.includes(today) && <> <Chip>Today</Chip></>}</Td>
              <Td>{s.on ? <Badge tone="g">On</Badge> : <Badge>Paused</Badge>}</Td>
              <Td>{!readOnly && <Button small onClick={() => tog(s)}>{s.on ? 'Pause' : 'Resume'}</Button>}</Td>
            </tr>
          ))}
        </HT>
      </Card>
      <Card title="Add a schedule">
        <Frm>
          <Fld label="From"><select className={inputCls} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} disabled={readOnly}>{HK.map((h) => <option key={h} value={h}>{HUBS[h].name}</option>)}</select></Fld>
          <Fld label="To"><select className={inputCls} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} disabled={readOnly}>{HK.map((h) => <option key={h} value={h}>{HUBS[h].name}</option>)}</select></Fld>
          <Fld label="Departs"><input type="time" className={inputCls} value={f.dep} onChange={(e) => setF({ ...f, dep: e.target.value })} disabled={readOnly} /></Fld>
          <Fld label="Vehicle"><select className={inputCls} value={f.vt} onChange={(e) => setF({ ...f, vt: e.target.value })} disabled={readOnly}>{LH_VT.map((v) => <option key={v}>{v}</option>)}</select></Fld>
        </Frm>
        <p className="mb-2.5 text-[13.5px] text-muted">Runs daily. Edit days after creating.</p>
        {!readOnly && <Button variant="primary" onClick={add}>Add schedule</Button>}
      </Card>
    </>
  )
}
