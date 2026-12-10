import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { MFS, hubKind } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { BINV, siteInv } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { HINVT, hubInv } from './services/hubOps.js'
import { HubSelect, useHub } from './components/parts.jsx'

export default function HubInventory({ readOnly }) {
  const { hub: k, cityOK } = useHub()
  const { user } = useAuth()
  const toast = useToast()
  const [dlg, setDlg] = useState(null) // { c, n, dmg }
  const inv = hubInv(k)
  // Reusable bags come from Courier bags › Bag inventory so both screens show the same numbers.
  const bi = siteInv(k)
  const bagsInUse = MFS.filter((m) => m.ids.length && !m.deb && !m.xd && !m.rec && (m.fc === k || m.to === k || (hubKind(k) === 'gw' && m.fc.startsWith(k)))).length
  const row = (c) => {
    if (c !== 'bag') return inv[c]
    const x = inv.bag
    return { ...x, tot: bi.av + bagsInUse + bi.dmg, use: bagsInUse, dmg: bi.dmg, min: Math.round(bi.par * 0.5) }
  }
  const avail = (x) => x.tot - x.use - x.dmg
  const low = (x) => avail(x) < x.min
  const nLow = HINVT.filter(([c]) => low(row(c))).length
  const replenish = (c) => {
    const x = row(c)
    if (c === 'bag') {
      BINV[k] = (BINV[k] || 0) + 40
      toast('40 empty bags dispatched from the regional pool')
    } else {
      inv[c].req = Math.max(1, x.min * 2 - avail(x))
      toast(`${inv[c].req} requested from the regional asset pool`)
    }
    bump()
  }
  const receive = (c) => {
    inv[c].tot += inv[c].req
    inv[c].log.unshift({ t: Date.now(), by: user?.roleLabel ?? 'Hub user', note: `Received ${inv[c].req} from the regional pool` })
    inv[c].req = 0
    bump()
    toast('Replenishment received')
  }
  const saveCount = () => {
    const x = row(dlg.c)
    const n = Number(dlg.n)
    const d = Number(dlg.dmg)
    if (!Number.isInteger(n) || n < 0 || !Number.isInteger(d) || d < 0) return toast('Enter whole numbers of 0 or more', true)
    if (d > n) return toast('Damaged cannot be more than the count', true)
    const expect = avail(x) + x.dmg
    const varN = n - expect
    const target = inv[dlg.c]
    if (dlg.c !== 'bag') {
      target.tot = x.use + n
      target.dmg = d
    }
    target.cnt = Date.now()
    target.log.unshift({ t: Date.now(), by: user?.roleLabel ?? 'Hub user', note: `Counted ${n} on hand (${d} damaged) · expected ${expect} · variance ${varN > 0 ? '+' : ''}${varN}` })
    bump()
    setDlg(null)
    toast(varN ? `Count recorded · variance ${varN > 0 ? '+' : ''}${varN}` : 'Count matches the record', !!varN)
  }

  return (
    <>
      <PageHead title="Hub inventory" sub="Reusable bags, pallets, cages, seals and scanning equipment held at the hub, with minimum stock and replenishment." actions={<HubSelect cityOK={cityOK} value={k} />} />
      <Kpis items={[{ v: nLow, l: 'Below minimum', tone: nLow ? 'r' : '' }, { v: HINVT.reduce((a, [c]) => a + row(c).dmg, 0), l: 'Damaged items' }, { v: bagsInUse, l: 'Courier bags in use here', to: '/courier-bags/bag-inventory' }]} />
      <Card title="Assets">
        <Table cols={['Asset', 'Total#', 'In use#', 'Available#', 'Damaged#', 'Minimum available#', 'Status', '']}>
          {HINVT.map(([c, n, , unit]) => {
            const x = row(c)
            const last = inv[c].log[0]
            return (
              <tr key={c}>
                <Td><b>{n}</b>{inv[c].cnt > 0 && <><br /><small className="text-muted">Counted {fT(inv[c].cnt)}</small></>}{last && <><br /><small className="text-muted">{last.note}</small></>}</Td>
                <Td num>{x.tot} {unit}</Td>
                <Td num>{x.use}</Td>
                <Td num className={low(x) ? 'font-semibold text-accent' : ''}>{avail(x)}</Td>
                <Td num>{x.dmg}</Td>
                <Td num>{x.min}</Td>
                <Td>{inv[c].req ? <Badge tone="b">{inv[c].req} on the way</Badge> : low(x) ? <Badge tone="r">Low</Badge> : <Badge tone="g">OK</Badge>}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex gap-1.5">
                      {low(x) && !inv[c].req && <Button small variant="primary" onClick={() => replenish(c)}>Replenish</Button>}
                      {inv[c].req > 0 && <Button small variant="primary" onClick={() => receive(c)}>Receive {inv[c].req}</Button>}
                      <Button small onClick={() => setDlg({ c, n: String(avail(x) + x.dmg), dmg: String(x.dmg) })}>Count</Button>
                    </div>
                  )}
                </Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Available = total − in use − damaged. Reusable bags follow <Link to="/courier-bags/bag-inventory" className="font-semibold text-info">Courier bags › Bag inventory</Link>; other replenishment requests go to the regional asset pool.</p>
      </Card>
      {dlg && (
        <Modal title={`Count ${HINVT.find(([c]) => c === dlg.c)[1].toLowerCase()}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={saveCount}>Record count</Button></>}>
          <p className="mb-3 text-sm text-muted">Count everything on the shelf (not in use). The record says {avail(row(dlg.c)) + row(dlg.c).dmg}.</p>
          <div className="grid grid-cols-2 gap-x-3">
            <Field label="On hand (counted)"><input type="number" min={0} step={1} className={inputCls} value={dlg.n} onChange={(e) => setDlg({ ...dlg, n: e.target.value })} autoFocus /></Field>
            <Field label="Of which damaged"><input type="number" min={0} step={1} className={inputCls} value={dlg.dmg} onChange={(e) => setDlg({ ...dlg, dmg: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  )
}
