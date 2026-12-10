import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { HANDOVERS } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { usePickups } from './components/parts.jsx'
import { collectOrders } from './components/flow.js'

const GAP = ['Package missing at hub', 'Extra package found', 'Package damaged in transit', 'Miscount at pickup']
const sumGot = (L) => L.reduce((a, p) => a + (p.got || 0), 0)

export default function FirstMileCollection({ readOnly }) {
  const { pickups } = usePickups()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({ rcv: '', why: '' })
  const [err, setErr] = useState('')
  const runs = {}
  pickups.filter((p) => p.r).forEach((p) => (runs[`${p.stn}|${p.r}`] ??= []).push(p))

  const open = (key, L) => {
    const due = L.filter((p) => p.st === 'Picked' && !p.ho)
    setF({ rcv: String(sumGot(due)), why: '' })
    setErr('')
    setDlg({ key, due })
  }
  const handOver = () => {
    const exp = sumGot(dlg.due)
    const rcv = Number(f.rcv)
    if (!Number.isInteger(rcv) || rcv < 0) return setErr('Enter the number of packages received at the hub')
    if (rcv !== exp && !f.why) return setErr(`${exp} expected, ${rcv} received. Choose a reason for the difference.`)
    const t = Date.now()
    let orders = 0
    dlg.due.forEach((p) => {
      p.ho = t
      orders += collectOrders(p)
    })
    HANDOVERS.push({ key: dlg.key, t, exp, rcv, why: rcv !== exp ? f.why : '', ids: dlg.due.map((p) => p.id) })
    bump()
    const k = dlg.key.split('|')[0]
    setDlg(null)
    toast(`${plural(rcv, 'package')} received at ${STATIONS[k].name}${rcv !== exp ? ` · ${Math.abs(exp - rcv)} ${rcv < exp ? 'short' : 'extra'}` : ''}${orders ? ` · ${plural(orders, 'order')} ready for AWB` : ''}`)
  }

  return (
    <>
      <PageHead title="First-mile collection" sub="Each rider’s pickup run: packages collected from merchants and handed over at the origin hub (the delivery station)." />
      <Card title="Pickup runs">
        {Object.keys(runs).length ? (
          <Table cols={['Rider', 'Origin hub', 'Pickups#', 'With rider#', 'Received at hub#', 'Handover', '']}>
            {Object.entries(runs).map(([key, L]) => {
              const [k, r] = key.split('|')
              const picked = L.filter((p) => p.st === 'Picked')
              const withRider = sumGot(picked.filter((p) => !p.ho))
              const hos = HANDOVERS.filter((h) => h.key === key)
              // Seeded handovers have no receipt record: they were received in full.
              const seeded = sumGot(picked.filter((p) => p.ho && !hos.some((h) => h.ids.includes(p.id))))
              const rcv = seeded + hos.reduce((a, h) => a + h.rcv, 0)
              const gap = hos.filter((h) => h.rcv !== h.exp)
              const last = Math.max(0, ...picked.map((p) => p.ho || 0))
              return (
                <tr key={key}>
                  <Td><b>{r}</b></Td>
                  <Td>{STATIONS[k].name}</Td>
                  <Td num>{L.length} ({picked.length} done)</Td>
                  <Td num>{withRider}</Td>
                  <Td num>{rcv}</Td>
                  <Td>
                    <span className="inline-flex flex-wrap gap-1">
                      {withRider > 0 ? <Badge tone="y">With rider</Badge> : last ? <Badge tone="g">Handed over {fT(last)}</Badge> : '—'}
                      {gap.map((h) => <Badge key={h.t} tone="r">{h.rcv - h.exp > 0 ? '+' : ''}{h.rcv - h.exp} · {h.why}</Badge>)}
                    </span>
                  </Td>
                  <Td>{!readOnly && withRider > 0 && <Button small variant="primary" onClick={() => open(key, L)}>Hand over at hub</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No pickup runs</Empty>
        )}
      </Card>
      {dlg && (
        <Modal title={`Hand over at ${STATIONS[dlg.key.split('|')[0]].name}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={handOver}>Confirm receipt</Button></>}>
          <p className="mb-3 text-sm text-muted">{dlg.key.split('|')[1]} · {plural(dlg.due.length, 'pickup')} · {plural(sumGot(dlg.due), 'package')} expected</p>
          <Field label="Packages received at the hub">
            <input type="number" min="0" step="1" className={inputCls} value={f.rcv} onChange={(e) => setF({ ...f, rcv: e.target.value })} autoFocus />
          </Field>
          {Number(f.rcv) !== sumGot(dlg.due) && (
            <Field label="Reason for the difference">
              <select className={inputCls} value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })}>
                <option value="">Select</option>
                {GAP.map((g) => <option key={g}>{g}</option>)}
              </select>
            </Field>
          )}
          <p className="text-[13.5px] text-muted">Linked merchant orders move to “Collected and received at FC” and can get an AWB.</p>
          {err && <p className="mt-2 font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
