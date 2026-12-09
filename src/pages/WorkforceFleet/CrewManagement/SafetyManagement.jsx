import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { INC_TYPES, astOf, cOf, incNew, incidents, sosList, trOf } from './services/crew.js'
import { useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'

/* ---------- Safety management ---------- */
export default function SafetyManagement({ readOnly }) {
  const { C, stations } = useCrew()
  const toast = useToast()
  const [f, setF] = useState({ c: '', ty: INC_TYPES[0], sev: 'Low' })
  const ids = new Set(C.map((c) => c.id))
  const S = sosList().filter((s) => ids.has(s.c))
  const I = incidents().filter((x) => ids.has(x.c))
  const serious = incidents().filter((x) => x.sev === 'High').map((x) => x.t)
  const R = C.filter((c) => c.r === 'Rider')
  return (
    <>
      <PageHead title="Safety management" sub="Emergency SOS from the crew app, incident reporting and safety compliance." />
      <Kpis items={[
        { v: S.filter((s) => s.st === 'Active').length, l: 'Active SOS', tone: 'r' },
        { v: I.filter((x) => x.st !== 'Closed').length, l: 'Incidents open' },
        { v: `${serious.length ? Math.floor((Date.now() - Math.max(...serious)) / DAY) : 0} days`, l: 'Since last serious incident' },
        { v: `${R.length ? Math.round((R.filter((c) => trOf(c, 'ride').st === 'Certified').length / R.length) * 100) : 0}%`, l: 'Safety trained' },
        { v: `${R.length ? Math.round((R.filter((c) => astOf(c, 'hel').st === 'Issued').length / R.length) * 100) : 0}%`, l: 'Helmet issued' },
      ]} />
      <Card title="SOS alerts">
        {S.length ? (
          <Table cols={['Alert', 'Employee', 'Location', 'Raised', 'Reason', 'Status', '']}>
            {S.map((s) => (
              <tr key={s.id} className={s.st === 'Active' ? '[&>td]:bg-[#fdeff0]' : ''}>
                <Td className="font-mono">{s.id}</Td><Td>{cOf(s.c).n}<br /><small className="text-muted">Support 1800-200-3311</small></Td><Td>{s.loc}</Td><Td>{fT(s.t)}</Td><Td>{s.why}</Td>
                <Td><Badge tone={s.st === 'Resolved' ? 'g' : s.st === 'Active' ? 'r' : 'y'}>{s.st}</Badge></Td>
                <Td>{!readOnly && s.st !== 'Resolved' && (s.st === 'Active' ? <Button small variant="red" onClick={() => { s.st = 'Help on the way'; s.r = Date.now(); bump(); toast('Supervisor and roadside assistance dispatched · rider called') }}>Dispatch help</Button> : <Button small onClick={() => { s.st = 'Resolved'; bump() }}>Resolve</Button>)}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No SOS alerts</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">SOS from the crew app shares live location with the station supervisor and the 24×7 safety desk.</p>
      </Card>
      <Card title="Incidents">
        <Table cols={['Ref', 'Employee', 'Type', 'Severity', 'Where', 'When', 'Action taken', 'Status', '']}>
          {I.slice().reverse().map((x) => (
            <tr key={x.id}>
              <Td className="font-mono">{x.id}</Td><Td>{cOf(x.c).n}</Td><Td>{x.ty}</Td><Td><Badge tone={x.sev === 'High' ? 'r' : x.sev === 'Medium' ? 'y' : 'n'}>{x.sev}</Badge></Td>
              <Td>{x.loc}</Td><Td>{fT(x.t)}</Td><Td className="text-[13px]">{x.act}</Td><Td>{x.st}</Td>
              <Td>{x.st !== 'Closed' && !readOnly && <Button small onClick={() => { x.st = 'Closed'; bump() }}>Close</Button>}</Td>
            </tr>
          ))}
        </Table>
        {!readOnly && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Employee<select className={inputCls} value={f.c} onChange={(e) => setF({ ...f, c: e.target.value })}><option value="">Select</option>{C.filter((c) => stations.includes(c.stn)).map((c) => <option key={c.id} value={c.id}>{c.n} · {STATIONS[c.stn].name}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Type<select className={inputCls} value={f.ty} onChange={(e) => setF({ ...f, ty: e.target.value })}>{INC_TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Severity<select className={inputCls} value={f.sev} onChange={(e) => setF({ ...f, sev: e.target.value })}>{['Low', 'Medium', 'High'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <Button variant="primary" onClick={() => { if (!f.c) return toast('Choose the employee', true); incNew(cOf(f.c), f.ty, f.sev); toast('Incident reported') }}>Report incident</Button>
          </div>
        )}
      </Card>
    </>
  )
}
