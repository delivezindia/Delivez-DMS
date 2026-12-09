import { useState } from 'react'
import { HUBS } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Chip, Field, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { DOW, LH_VT, SCHED, day0, hubLabel, lh, nextDep, schGen, schNew } from './services/transport.js'
import { useTM } from './components/parts.jsx'

export default function TransportScheduling({ readOnly }) {
  const { cityOK } = useTM()
  const toast = useToast()
  const H = Object.keys(HUBS)
  const [f, setF] = useState({ from: H[0], to: H[1], dep: '22:00', vt: LH_VT[0] })
  const S = SCHED.filter((s) => cityOK(s.from) || cityOK(s.to))
  const gen = () => {
    const r = schGen(cityOK)
    toast(`${plural(r.n, 'scheduled trip')} created · ${r.skip} skipped with no freight`)
  }
  const add = () => {
    const r = schNew(f.from, f.to, f.dep, f.vt)
    toast(r.err || 'Schedule added', !!r.err)
  }

  return (
    <>
      <PageHead title="Transport scheduling" sub="Recurring line-haul routes with fixed departure days and times. Generate today's trips from waiting freight." actions={!readOnly && <Button variant="primary" onClick={gen}>Generate today&apos;s trips</Button>} />
      <Grid cols="g21">
        <Card title={plural(S.length, 'schedule')}>
          <Table cols={['Route', 'Days', 'Departs', 'Vehicle', 'Transit', 'Next departure', 'Active', '']}>
            {S.map((s) => {
              const nd = nextDep(s)
              return (
                <tr key={s.id} className={s.on ? '' : '[&>td]:bg-panel-2'}>
                  <Td>{hubLabel(s.from)} → {hubLabel(s.to)}<br /><small className="font-mono text-muted">{s.id}</small></Td>
                  <Td>{s.days.length === 7 ? 'Daily' : s.days.map((d) => DOW[d]).join(', ')}</Td>
                  <Td className="font-mono">{s.dep}</Td><Td>{s.vt}</Td><Td>{lh(s.from, s.to)} h</Td>
                  <Td className="whitespace-nowrap">{s.on && nd ? <>{fT(nd)} {nd < day0() + 864e5 && <Chip dark>Today</Chip>}</> : '—'}</Td>
                  <Td><Badge tone={s.on ? 'g' : 'n'}>{s.on ? 'On' : 'Paused'}</Badge></Td>
                  <Td>{!readOnly && <Button small onClick={() => { s.on = s.on ? 0 : 1; bump() }}>{s.on ? 'Pause' : 'Resume'}</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
        {!readOnly && (
          <Card title="Add a schedule">
            <Field label="From"><select className={inputCls} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })}>{H.map((k) => <option key={k} value={k}>{HUBS[k].name}</option>)}</select></Field>
            <Field label="To"><select className={inputCls} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })}>{H.map((k) => <option key={k} value={k}>{HUBS[k].name}</option>)}</select></Field>
            <Field label="Departs"><input type="time" className={inputCls} value={f.dep} onChange={(e) => setF({ ...f, dep: e.target.value })} /></Field>
            <Field label="Vehicle"><select className={inputCls} value={f.vt} onChange={(e) => setF({ ...f, vt: e.target.value })}>{LH_VT.map((v) => <option key={v}>{v}</option>)}</select></Field>
            <p className="mb-2 text-[13.5px] text-muted">Runs daily. Edit days after creating.</p>
            <Button variant="primary" onClick={add}>Add schedule</Button>
          </Card>
        )}
      </Grid>
    </>
  )
}
