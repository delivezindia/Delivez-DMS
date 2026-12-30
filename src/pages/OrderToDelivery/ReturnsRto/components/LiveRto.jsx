// WMS handover of returns to origin on live data (api mode). Same screen and wording as the reference; the WMS side
// is WMS's own RTO return (opened by the server when the RTO is raised), so receipts show its return number and status.
import { useCallback, useEffect, useRef, useState } from 'react'
import { exceptionsApi } from '@/services/dmsApi.js'
import { Button, Card, Field, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { HubSel, once, useHubs } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveLastMile.jsx'
import { Sub } from './parts.jsx'

export function LiveWmsHandover({ readOnly }) {
  const toast = useToast()
  const { hubs, err: hubErr, load: loadHubs, k, pick, hub } = useHubs()
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [dlg, setDlg] = useState(null) // { vehicle, err }
  const run = useRef(once()).current
  const seq = useRef(0)
  const load = useCallback(async () => {
    if (!k) return
    const my = ++seq.current
    setErr('')
    try {
      // waiting items and receipts apart, so a busy station's older raised RTOs are never cut off by the row cap
      const [a, b] = await Promise.all([exceptionsApi.rto({ hubId: k, status: 'raised' }), exceptionsApi.rto({ hubId: k, status: 'handed_over' })])
      if (my === seq.current) setData({ ...b, rows: [...a.rows, ...b.rows] })
    } catch (e) { if (my === seq.current) setErr(e.message || 'Could not load returns to origin') }
  }, [k])
  useEffect(() => { setData(null); load() }, [load])

  const T = (data?.rows || []).filter((r) => r.status === 'raised')
  const rec = (data?.rows || []).filter((r) => r.status === 'handed_over' && !r.toSender) // a Delivez Biz RTO goes to the sender: no WMS receipt
  const go = () => run(async () => {
    try {
      const r = await exceptionsApi.rtoHandover({ hubId: Number(k), vehicleRef: dlg.vehicle.trim(), orderIds: T.slice(0, 200).map((r) => r.orderId) })
      toast(`${r.ref}: ${r.n} items handed over`)
      setDlg(null)
      await load()
    } catch (e) {
      setDlg((x) => x && { ...x, err: e.message })
      await load() // someone else may have handed some over: the next try sends the current list
    }
  })
  const retry = (r) => run(async () => {
    try {
      const x = await exceptionsApi.rtoRetry(r.orderId)
      toast(x.wmsReturnNo ? `WMS return ${x.wmsReturnNo}` : x.wmsNote, !x.wmsReturnNo)
      await load()
    } catch (e) { toast(e.message, true) }
  })

  return (
    <>
      <PageHead
        title={`${T.length} items for WMS handover`}
        sub="Hand returned items to the fulfilment centre with a handover note; the WMS gets a GRN for each."
        actions={<div className="flex flex-wrap gap-2">{hubs && hubs.length > 1 && <HubSel hubs={hubs} k={k} onPick={pick} />}{!readOnly && <Button variant="yellow" disabled={!T.length} onClick={() => setDlg({ vehicle: '', err: '' })}>Hand over all to FC</Button>}</div>}
      />
      {hubErr && <Card><p className="text-[14.5px] text-muted">{hubErr} <LinkBtn onClick={loadHubs}>Try again</LinkBtn></p></Card>}
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <Card title="WMS receipts">
        <Sub>Receipt and QC references come back from the WMS.</Sub>
        <Table empty cols={['Item', 'Warehouse receipt (GRN)', 'Return QC reference']}>
          {rec.map((r) => (
            <tr key={r.orderId}>
              <Td><span className="font-mono">{r.awb || r.orderId}</span>{r.awb && <small className="ml-1 font-mono text-muted">{r.orderId}</small>}</Td>
              <Td className="font-mono">{r.wmsReturnNo ? `${r.wmsReturnNo} · ${r.wmsReceivedAt ? `received ${fT(r.wmsReceivedAt)}` : r.wmsStatus || 'Awaiting Scan'}` : 'Pending'}</Td>
              <Td className="font-mono">{r.wmsStatus && /QC|Closed|Complet|Restock/i.test(r.wmsStatus) ? r.wmsStatus : 'Pending'}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Ready">
        <Table empty cols={['Item', 'Type', 'Return to', 'Condition']}>
          {T.map((r) => (
            <tr key={r.orderId}>
              <Td><span className="font-mono">{r.awb || r.orderId}</span>{r.awb && <small className="ml-1 font-mono text-muted">{r.orderId}</small>}<br /><small className="text-muted">{r.reason}</small>
                {!r.wmsReturnNo && !r.toSender && <><br /><small className="font-semibold text-accent">WMS return not opened{r.wmsNote ? `: ${r.wmsNote}` : ''}</small> {!readOnly && <LinkBtn onClick={() => retry(r)}>Try again</LinkBtn>}</>}
              </Td>
              <Td>RTO</Td><Td>{r.returnTo || '—'}</Td><Td>Sealed, undelivered</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Handover notes">
        <Table empty cols={['Note', 'When', 'Items#', 'To']}>
          {(data?.notes || []).map((x) => <tr key={x.ref}><Td className="font-mono">{x.ref}</Td><Td className="whitespace-nowrap">{fT(x.at)}</Td><Td num>{x.n}</Td><Td>{x.to}</Td></tr>)}
        </Table>
      </Card>
      {dlg && (
        <Modal title={`Hand over ${T.length} items · ${hub?.name || ''}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={go}>Hand over all to FC</Button></>}>
          <Field label="Vehicle or docket (optional)"><input className={inputCls} maxLength={40} value={dlg.vehicle} onChange={(e) => setDlg({ ...dlg, vehicle: e.target.value, err: '' })} autoFocus /></Field>
          {dlg.err && <p className="mt-2 text-[14px] font-semibold text-accent">{dlg.err}</p>}
        </Modal>
      )}
    </>
  )
}
