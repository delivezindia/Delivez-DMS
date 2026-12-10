import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Grid, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { CHANNELS, CMEV, TPL, fill, messages, setTpl } from '../services/cx.js'

export const hm = (t) => new Date(t).toTimeString().slice(0, 5)

export const say = (toast, r) => (typeof r === 'string' ? toast(r) : r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

/* ---------- Channel pages ---------- */
export function ChannelPage({ ch, readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [title, label] = CHANNELS[ch]
  const M = messages(orders, ch)
  const [ed, setEd] = useState(null)
  return (
    <>
      <PageHead title={title} sub={`Messages sent to customers by ${label}, and the templates they use. Switch events on or off in the Communication centre.`} />
      <Kpis items={[{ v: M.length, l: 'Messages' }, { v: M.filter((m) => m.st === 'Failed').length, l: 'Failed', tone: 'r' }, { v: M.length ? `${Math.round((M.filter((m) => m.st !== 'Failed').length / M.length) * 1000) / 10}%` : '—', l: 'Delivered' }]} />
      <Grid>
        <Card title="Message log" scroll>
          {M.length ? (
            <Table cols={['Time', 'Shipment', 'Event', 'Status']}>
              {M.slice(0, 40).map((m, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(m.e.t)}</Td><Td><AwbLink o={m.o} /></Td><Td>{CMEV.find((c) => c[0] === m.e.s)[1]}</Td><Td><Badge tone={m.st === 'Failed' ? 'r' : m.st === 'Read' ? 'b' : 'g'}>{m.st}</Badge></Td></tr>)}
            </Table>
          ) : <Empty>No messages: every event is switched off for this channel</Empty>}
        </Card>
        <Card title="Templates">
          <div className="flex flex-col gap-3">
            {CMEV.map(([k, n]) => {
              const sample = orders.find((o) => o.st === k) ?? orders[0]
              return (
                <div key={k} className="rounded-lg border border-line p-2.5">
                  <div className="mb-1 flex items-center justify-between"><b>{n}</b>{!readOnly && (ed?.k === k ? <Button small variant="primary" onClick={() => { setTpl(ch, k, ed.v); setEd(null); toast('Template saved') }}>Save</Button> : <Button small onClick={() => setEd({ k, v: TPL[ch][k] })}>Edit</Button>)}</div>
                  {ed?.k === k ? <textarea className={`${inputCls} min-h-[80px] w-full font-mono text-[13px]`} value={ed.v} onChange={(e) => setEd({ k, v: e.target.value })} /> : <pre className="whitespace-pre-wrap font-mono text-[13px] text-muted">{TPL[ch][k]}</pre>}
                  {sample && <p className="mt-1.5 whitespace-pre-wrap text-[13.5px]"><small className="text-muted">Preview: </small>{fill(ed?.k === k ? ed.v : TPL[ch][k], sample, { s: k })}</p>}
                </div>
              )
            })}
          </div>
        </Card>
      </Grid>
    </>
  )
}
