import { useState } from 'react'
import { USE_API } from '@/config/env.js'
import { LiveHubMaster } from './components/LiveYard.jsx'
import { CITIES, STATIONS } from '@/config/scope.js'
import { BUS6, HCAT, HMASTER, hubCity, hubName } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Chip, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { hubList } from './services/hubOps.js'
import { useHub } from './components/parts.jsx'

const GEO = { BLR: [12.97, 77.59], BOM: [19.08, 72.88], DEL: [28.61, 77.21], HYD: [17.44, 78.39], MAA: [13.08, 80.27], CCU: [22.57, 88.36], NAG: [21.15, 79.09] }
const addrOf = (k) => `${STATIONS[k] ? `${STATIONS[k].area}, ` : ''}${CITIES[hubCity(k)]}`

export default function HubMaster(props) {
  return USE_API ? <LiveHubMaster {...props} /> : <SampleHubMaster {...props} />
}

function SampleHubMaster({ readOnly }) {
  const { cityOK } = useHub()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  const L = hubList(cityOK)
  const open = (k) => {
    setF({ ...HMASTER[k], biz: [...HMASTER[k].biz] })
    setErr('')
    setDlg(k)
  }
  const save = () => {
    if (!f.biz.length) return setErr('A hub must serve at least one business')
    if (!f.code.trim()) return setErr('Hub code is required')
    Object.assign(HMASTER[dlg], { code: f.code.trim().toUpperCase(), cat: f.cat, hours: f.hours.trim(), docks: Math.max(1, +f.docks || 1), biz: BUS6.map(([b]) => b).filter((b) => f.biz.includes(b)), secure: !!f.secure, cold: !!f.cold })
    bump()
    setDlg(null)
    toast('Hub master updated')
  }

  return (
    <>
      <PageHead title="Hub master" sub="Every Delivez facility with its code, location, category, operating hours and the businesses it serves." />
      <Card title={L.length === 1 ? '1 facility' : `${L.length} facilities`}>
        <Table cols={['Hub code', 'Name and location', 'Category', 'Operating hours', 'Area#', 'Docks#', 'Supported businesses', '']}>
          {L.map((k) => {
            const hm = HMASTER[k]
            const g = GEO[hubCity(k)] ?? [0, 0]
            return (
              <tr key={k}>
                <Td className="font-mono">{hm.code}</Td>
                <Td><b>{hubName(k)}</b><br /><small className="text-muted">{addrOf(k)} · {g[0].toFixed(2)}, {g[1].toFixed(2)}</small></Td>
                <Td>{hm.cat}{hm.secure && <> <Chip>Secure</Chip></>}{hm.cold && <> <Chip>Cold</Chip></>}</Td>
                <Td>{hm.hours}</Td>
                <Td num>{hm.area.toLocaleString('en-IN')} sq ft</Td>
                <Td num>{hm.docks}</Td>
                <Td><small>{BUS6.filter((b) => hm.biz.includes(b[0])).map((b) => b[1].replace('Delivez ', '')).join(', ')}</small></Td>
                <Td>{!readOnly && <Button small onClick={() => open(k)}>Edit</Button>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      {dlg && (
        <Modal title={`Edit ${hubName(dlg)}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
          <div className="grid grid-cols-2 gap-x-3">
            <Field label="Hub code"><input className={inputCls} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
            <Field label="Category"><select className={inputCls} value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })}>{Object.values(HCAT).map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Operating hours"><input className={inputCls} value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} /></Field>
            <Field label="Docks"><input type="number" min={1} max={20} className={inputCls} value={f.docks} onChange={(e) => setF({ ...f, docks: e.target.value })} /></Field>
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
