import { useState } from 'react'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { BUS6, HMASTER, hubCity, hubName } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, Card, Chip, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { h01, hubList } from './services/hubOps.js'
import { useHub } from './components/parts.jsx'

const GEO = { BLR: [12.97, 77.59], BOM: [19.08, 72.88], DEL: [28.61, 77.21], HYD: [17.44, 78.39], MAA: [13.08, 80.27], CCU: [22.57, 88.36], NAG: [21.15, 79.09] }
// City centre plus a stable per-facility offset (sample until the hub master holds real coordinates).
const geoOf = (k) => {
  const g = GEO[hubCity(k)] ?? [0, 0]
  return [g[0] + (h01(k + 'lat') - 0.5) * 0.3, g[1] + (h01(k + 'lng') - 0.5) * 0.3]
}
const addrOf = (k) => (FCS[k] ? FCS[k].name.split(' · ')[1] : HUBS[k] ? 'Gateway logistics park' : STATIONS[k]?.area ?? '')
const CODE_RX = /^DLZ-[A-Z0-9]+(-[A-Z0-9]+)*$/
const HOURS_RX = /^(24 × 7|([01]\d|2[0-3]):[0-5]\d–([01]\d|2[0-3]):[0-5]\d)$/
const who = (u) => u?.name ?? u?.roleLabel ?? 'Ops user'

export default function HubMaster({ readOnly }) {
  const { cityOK } = useHub()
  const { user } = useAuth()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  const L = hubList(cityOK)
  const pending = L.filter((k) => HMASTER[k].pend)
  const open = (k) => {
    setF({ ...HMASTER[k], biz: [...HMASTER[k].biz], hours: HMASTER[k].hours.replace('-', '–') })
    setErr('')
    setDlg(k)
  }
  // Maker: validate and park the change for a second user to approve.
  const save = () => {
    const code = (f.code ?? '').trim().toUpperCase()
    const hours = (f.hours ?? '').trim().replace(/\s*[-–]\s*/, '–').replace(/\s*x\s*/i, ' × ')
    const docks = Number(f.docks)
    if (!code) return setErr('Hub code is required')
    if (!CODE_RX.test(code)) return setErr('Hub code must look like DLZ-BLRKRM (letters and digits after DLZ-)')
    const dup = Object.keys(HMASTER).find((k) => k !== dlg && (HMASTER[k].code === code || HMASTER[k].pend?.patch.code === code))
    if (dup) return setErr(`Hub code ${code} is already used by ${hubName(dup)}`)
    if (!HOURS_RX.test(hours)) return setErr('Operating hours must be 24 × 7 or HH:MM–HH:MM, e.g. 06:00–23:00')
    if (!Number.isInteger(docks) || docks < 1 || docks > 20) return setErr('Docks must be a whole number from 1 to 20')
    if (!f.biz.length) return setErr('A hub must serve at least one business')
    const patch = { code, hours, docks, biz: f.biz, secure: !!f.secure, cold: !!f.cold }
    HMASTER[dlg].pend = { patch, by: who(user), uid: user?.id ?? '', t: Date.now() }
    bump()
    setDlg(null)
    toast('Change submitted · a second user must approve it')
  }
  const approve = (k) => {
    const p = HMASTER[k].pend
    if (p.uid && p.uid === user?.id) return toast('Maker-checker: the person who made the change cannot approve it', true)
    Object.assign(HMASTER[k], p.patch, { pend: null, upd: { by: p.by, ap: who(user), t: Date.now() } })
    bump()
    toast(`${hubName(k)} updated`)
  }
  const reject = (k) => {
    HMASTER[k].pend = null
    bump()
    toast('Change rejected')
  }

  return (
    <>
      <PageHead title="Hub master" sub="Every Delivez facility with its code, location, category, operating hours and the businesses it serves. Changes need a second user to approve." />
      {pending.length > 0 && (
        <Card title={`${pending.length} change${pending.length === 1 ? '' : 's'} waiting for approval`}>
          <Table cols={['Hub', 'Change', 'Made by', '']}>
            {pending.map((k) => {
              const { patch: p, by, t, uid } = HMASTER[k].pend
              const hm = HMASTER[k]
              const diff = [['Code', hm.code, p.code], ['Hours', hm.hours, p.hours], ['Docks', hm.docks, p.docks], ['Businesses', hm.biz.join(', '), p.biz.join(', ')], ['Secure', hm.secure ? 'Yes' : 'No', p.secure ? 'Yes' : 'No'], ['Cold', hm.cold ? 'Yes' : 'No', p.cold ? 'Yes' : 'No']].filter(([, a, b]) => String(a) !== String(b))
              return (
                <tr key={k}>
                  <Td><b>{hubName(k)}</b></Td>
                  <Td><small>{diff.length ? diff.map(([l, a, b]) => <div key={l}>{l}: {String(a)} → <b>{String(b)}</b></div>) : 'No change'}</small></Td>
                  <Td><small>{by} · {fT(t)}</small></Td>
                  <Td>
                    {!readOnly && (
                      <div className="flex gap-1.5">
                        <Button small variant="primary" disabled={!!uid && uid === user?.id} title={uid && uid === user?.id ? 'Another user must approve' : ''} onClick={() => approve(k)}>Approve</Button>
                        <Button small onClick={() => reject(k)}>Reject</Button>
                      </div>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      )}
      <Card title={`${L.length} facilities`}>
        <Table cols={['Hub code', 'Name and location', 'Category', 'Operating hours', 'Area#', 'Docks#', 'Supported businesses', ...(readOnly ? [] : [''])]}>
          {L.map((k) => {
            const hm = HMASTER[k]
            const g = geoOf(k)
            return (
              <tr key={k}>
                <Td className="font-mono">{hm.code}{hm.pend && <><br /><Badge tone="y">Change pending</Badge></>}</Td>
                <Td><b>{hubName(k)}</b><br /><small className="text-muted">{addrOf(k)}, {hubCity(k)} · {g[0].toFixed(3)}, {g[1].toFixed(3)}</small></Td>
                <Td>{hm.cat}<br />{hm.secure && <Chip>Secure</Chip>}{hm.cold && <Chip>Cold</Chip>}</Td>
                <Td>{hm.hours}</Td>
                <Td num>{hm.area.toLocaleString('en-IN')} sq ft</Td>
                <Td num>{hm.docks}</Td>
                <Td><small>{hm.biz.map((b) => BUS6.find((x) => x[0] === b)?.[1].replace('Delivez ', '') ?? b).join(', ')}</small></Td>
                {!readOnly && <Td><Button small disabled={!!hm.pend} title={hm.pend ? 'Approve or reject the pending change first' : ''} onClick={() => open(k)}>Edit</Button></Td>}
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Category comes from the network design (fulfilment centre, gateway or delivery station) and cannot be changed here.</p>
      </Card>
      {dlg && (
        <Modal title={`Edit ${hubName(dlg)}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={save}>Submit for approval</Button></>}>
          <div className="grid grid-cols-2 gap-x-3">
            <Field label="Hub code"><input className={`${inputCls} font-mono`} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
            <Field label="Category"><input className={inputCls} value={f.cat} disabled /></Field>
            <Field label="Operating hours"><input className={inputCls} value={f.hours} placeholder="24 × 7 or 06:00–23:00" onChange={(e) => setF({ ...f, hours: e.target.value })} /></Field>
            <Field label="Docks"><input type="number" min={1} max={20} step={1} className={inputCls} value={f.docks} onChange={(e) => setF({ ...f, docks: e.target.value })} /></Field>
          </div>
          <p className="mb-1 text-[13.5px] text-muted">Supported businesses</p>
          <div className="mb-3 grid grid-cols-2 gap-1">
            {BUS6.map(([b, n]) => (
              <label key={b} className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-ink" checked={f.biz.includes(b)} onChange={(e) => setF({ ...f, biz: e.target.checked ? [...f.biz, b] : f.biz.filter((x) => x !== b) })} />{n}</label>
            ))}
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-ink" checked={!!f.secure} onChange={(e) => setF({ ...f, secure: e.target.checked })} />Secure zone</label>
          <label className="mt-1 flex items-center gap-2"><input type="checkbox" className="size-4 accent-ink" checked={!!f.cold} onChange={(e) => setF({ ...f, cold: e.target.checked })} />Cold chain room</label>
          {err && <p className="mt-2 font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
