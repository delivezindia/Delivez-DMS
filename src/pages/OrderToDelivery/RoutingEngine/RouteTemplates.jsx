import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { RPROF, profName } from './services/rules.js'
import { DAYS, RTPL, VCLS, orgName, tplNew, tplNext } from './services/routing.js'
import { useRE } from './components/parts.jsx'

export default function RouteTemplates({ readOnly }) {
  const { stations } = useRE()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [err, setErr] = useState('')
  const open = () => { setDlg({ n: '', ty: 'Daily', ev: 2, org: stations[0] ?? Object.keys(HUBS)[0], stops: '', v: VCLS[0], prof: 'hl' }); setErr('') }
  const save = () => {
    const r = tplNew(dlg)
    if (r.err) return setErr(r.err)
    setDlg(null)
    toast('Template saved')
  }
  const sched = (t) => (t.ty === 'Recurring' ? `Every ${plural(t.ev, 'day')}` : t.ty === 'Daily' ? 'Every day' : DAYS.filter((_, i) => t.days[i]).join(', '))

  return (
    <>
      <PageHead title="Route templates" sub="Daily, weekly and recurring routes that the planner starts from, each with its vehicle and routing profile." actions={!readOnly && <Button variant="primary" onClick={open}>New template</Button>} />
      <Card title="Templates">
        <Table cols={['Template', 'Type', 'Schedule', 'Origin', 'Stops', 'Vehicle', 'Profile', 'Next run', 'Status', '']}>
          {RTPL.map((t) => (
            <tr key={t.id}>
              <Td><b>{t.n}</b><br /><small className="font-mono text-muted">{t.id}</small></Td>
              <Td>{t.ty}</Td><Td>{sched(t)}</Td><Td>{orgName(t.org)}</Td><Td className="text-[13.5px]">{t.stops}</Td><Td>{t.v}</Td><Td>{profName(t.prof)}</Td>
              <Td>{t.on ? tplNext(t) : '—'}</Td>
              <Td><Badge tone={t.on ? 'g' : 'n'}>{t.on ? 'Active' : 'Paused'}</Badge></Td>
              <Td>{!readOnly && <Button small onClick={() => { t.on = t.on ? 0 : 1; bump() }}>{t.on ? 'Pause' : 'Activate'}</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {dlg && (
        <Modal title="New route template" onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={save}>Save template</Button></>}>
          <Field label="Name"><input className={inputCls} placeholder="e.g. HSR evening run" value={dlg.n} onChange={(e) => setDlg({ ...dlg, n: e.target.value })} /></Field>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Field label="Type"><select className={inputCls} value={dlg.ty} onChange={(e) => setDlg({ ...dlg, ty: e.target.value })}>{['Daily', 'Weekly', 'Recurring'].map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label="Repeat every (days, for recurring)"><input type="number" min="1" className={inputCls} value={dlg.ev} onChange={(e) => setDlg({ ...dlg, ev: e.target.value })} /></Field>
            <Field label="Origin">
              <select className={inputCls} value={dlg.org} onChange={(e) => setDlg({ ...dlg, org: e.target.value })}>
                {stations.map((k) => <option key={k} value={k}>{STATIONS[k].name}</option>)}
                {Object.keys(HUBS).map((k) => <option key={k} value={k}>{HUBS[k].name}</option>)}
              </select>
            </Field>
            <Field label="Stops"><input className={inputCls} placeholder="PIN codes, hubs or customer sites" value={dlg.stops} onChange={(e) => setDlg({ ...dlg, stops: e.target.value })} /></Field>
            <Field label="Vehicle"><select className={inputCls} value={dlg.v} onChange={(e) => setDlg({ ...dlg, v: e.target.value })}>{VCLS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          </div>
          <Field label="Routing profile"><select className={inputCls} value={dlg.prof} onChange={(e) => setDlg({ ...dlg, prof: e.target.value })}>{RPROF.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <p className="text-[13px] text-muted">Weekly templates run Monday, Wednesday and Friday by default; change the days after saving.</p>
          {err && <p className="mt-2 text-[14px] font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
