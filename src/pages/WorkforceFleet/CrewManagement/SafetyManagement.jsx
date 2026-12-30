import { useState } from 'react'
import { CFG } from '@/data/admin.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { lcAgo } from '@/pages/OrderToDelivery/CourierBags/components/parts.jsx'
import { INC_TYPES, astOf, cOf, incNew, incidents, now, sosList, trOf } from './services/crew.js'
import { useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveSafetyManagement } from './components/LiveCrewCare.jsx'

/* ---------- Safety management ---------- */
function SampleSafetyManagement({ readOnly }) {
  const { C } = useCrew()
  const toast = useToast()
  const [f, setF] = useState({ c: '', ty: INC_TYPES[0], sev: 'Low' })
  const SO = sosList()
  const I = incidents()
  const R = C.filter((c) => c.r === 'Rider')
  const last = I.filter((i) => i.sev !== 'Low').sort((a, b) => b.t - a.t)[0]
  const open = SO.filter((s) => s.st !== 'Resolved').length
  const cid = C.some((c) => c.id === f.c) ? f.c : C[0]?.id ?? ''
  return (
    <>
      <PageHead title="Safety management" sub="Emergency SOS from the crew app, incident reporting and safety compliance." />
      <Kpis items={[
        { v: open, l: 'Active SOS', tone: open ? 'r' : '' },
        { v: I.filter((x) => x.st !== 'Closed').length, l: 'Incidents open' },
        { v: last ? `${Math.floor((now() - last.t) / DAY)} days` : '—', l: 'Since last serious incident' },
        { v: `${Math.round((R.filter((c) => trOf(c, 'ride').st === 'Certified').length / Math.max(1, R.length)) * 100)}%`, l: 'Safety trained' },
        { v: `${Math.round((R.filter((c) => astOf(c, 'hel').st === 'Issued').length / Math.max(1, R.length)) * 100)}%`, l: 'Helmet issued' },
      ]} />
      <Card title="SOS alerts">
        <Table empty cols={['Alert', 'Employee', 'Location', 'Raised', 'Reason', 'Status', '']}>
          {SO.slice().reverse().map((s) => (
            <tr key={s.id} className={s.st === 'Active' ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td className="font-mono">{s.id}</Td><Td><b>{cOf(s.c).n}</b><br /><small className="text-muted">{CFG.support}</small></Td><Td>{s.loc}</Td><Td>{lcAgo(s.t)} ago</Td><Td>{s.why}</Td>
              <Td><Badge tone={s.st === 'Resolved' ? 'g' : s.st === 'Help on the way' ? 'y' : 'r'}>{s.st}</Badge></Td>
              <Td>{!readOnly && (s.st === 'Active' ? <Button small variant="red" onClick={() => { s.st = 'Help on the way'; s.r = now(); bump(); toast('Supervisor and roadside assistance dispatched · rider called') }}>Dispatch help</Button> : s.st !== 'Resolved' ? <Button small onClick={() => { s.st = 'Resolved'; bump() }}>Resolve</Button> : null)}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">SOS from the crew app shares live location with the station supervisor and the 24×7 safety desk.</p>
      </Card>
      <Card title="Incidents">
        <Table empty cols={['Ref', 'Employee', 'Type', 'Severity', 'Where', 'When', 'Action taken', 'Status', '']}>
          {I.slice().reverse().map((x) => (
            <tr key={x.id}>
              <Td className="font-mono">{x.id}</Td><Td>{cOf(x.c)?.n ?? '—'}</Td><Td>{x.ty}</Td><Td><Badge tone={x.sev === 'High' ? 'r' : x.sev === 'Medium' ? 'y' : 'n'}>{x.sev}</Badge></Td>
              <Td>{x.loc}</Td><Td>{fD(x.t)}</Td><Td><small>{x.act}</small></Td><Td>{x.st}</Td>
              <Td>{x.st !== 'Closed' && !readOnly && <Button small onClick={() => { x.st = 'Closed'; bump() }}>Close</Button>}</Td>
            </tr>
          ))}
        </Table>
        {!readOnly && (
          <>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-[13px] text-muted">Employee<select className={inputCls} value={cid} onChange={(e) => setF({ ...f, c: e.target.value })}>{C.map((c) => <option key={c.id} value={c.id}>{c.n}</option>)}</select></label>
              <label className="flex flex-col gap-1 text-[13px] text-muted">Type<select className={inputCls} value={f.ty} onChange={(e) => setF({ ...f, ty: e.target.value })}>{INC_TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label className="flex flex-col gap-1 text-[13px] text-muted">Severity<select className={inputCls} value={f.sev} onChange={(e) => setF({ ...f, sev: e.target.value })}>{['Low', 'Medium', 'High'].map((x) => <option key={x}>{x}</option>)}</select></label>
            </div>
            <Button variant="primary" className="mt-2" disabled={!cid} onClick={() => { incNew(cOf(cid), f.ty, f.sev); toast('Incident reported') }}>Report incident</Button>
          </>
        )}
      </Card>
    </>
  )
}

export default function SafetyManagement(props) {
  return USE_API ? <LiveSafetyManagement {...props} /> : <SampleSafetyManagement {...props} />
}
