import { STATIONS } from '@/config/scope.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { privOf, revealed, mName } from '@/pages/InsightsGovernance/SecurityRisk/services/security.js'
import { Badge, Cap, Card, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { CHANNELS, CMEV, TPL, fill, messages, setTpl } from '../services/cx.js'

export const hm = (t) => new Date(t).toTimeString().slice(0, 5)

export const say = (toast, r) => (typeof r === 'string' ? toast(r) : r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

export const RED = '[&>td]:bg-[#fde8ea]'

// Customer name and address as the signed-in role may see them (Security › Data privacy), unless the
// user revealed this shipment's details: otherwise initials, and the station area instead of the street.
export function usePriv() {
  const { user } = useAuth()
  const role = user?.role ?? ''
  const by = user?.name ?? 'Unknown'
  const pv = privOf(role)
  const city = (o) => STATIONS[o.stn]?.cn ?? o.city
  return {
    by,
    pvN: (o) => (pv.n || revealed(o, by) ? o.cust : mName(o.cust)),
    pvA: (o) => (pv.ad || revealed(o, by) ? `${o.addr}, ${city(o)} ${o.pin}` : `${STATIONS[o.stn]?.area ?? ''}, ${city(o)} ${o.pin}`),
  }
}

/* ---------- Channel pages ---------- */
export function ChannelPage({ ch, readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const name = CHANNELS[ch][0]
  const M = messages(orders, ch)
  const f = M.filter((m) => m.st === 'Failed').length
  const save = (k, v) => {
    if (v === TPL[ch][k]) return
    setTpl(ch, k, v)
    toast('Template saved')
  }
  return (
    <>
      <PageHead title={`${name}: ${M.length} messages, ${M.length ? Math.round(((M.length - f) / M.length) * 100) : 0}% delivered`} sub={`Automatic ${name} messages to customers at each delivery milestone, with templates you can edit.`} />
      <Grid cols="g21">
        <Card title="Message log">
          <Table empty cols={['When', 'To', 'Event', 'Message', 'Status']}>
            {M.slice(0, 40).map((m, i) => (
              <tr key={i}>
                <Td className="whitespace-nowrap">{fT(m.e.t)}</Td>
                <Td>{m.o.cust}<br /><small className="text-muted">{ch === 'email' ? `${m.o.cust.split(' ')[0].toLowerCase()}@mail.example` : m.o.phone}</small></Td>
                <Td>{CMEV.find((c) => c[0] === m.e.s)[1]}</Td>
                <Td><small className="whitespace-pre-line">{fill(TPL[ch][m.e.s], m.o, m.e)}</small></Td>
                <Td><Badge tone={m.st === 'Failed' ? 'r' : m.st === 'Read' ? 'g' : 'b'}>{m.st}</Badge></Td>
              </tr>
            ))}
          </Table>
          {M.length > 40 && <Cap>Latest 40 of {M.length}</Cap>}
        </Card>
        <Card title="Templates">
          <p className="mb-2.5 text-[13.5px] text-muted">Placeholders: {'{name} {order} {awb} {otp} {rider} {receiver} {reason}'}</p>
          {CMEV.map(([k, l]) => (
            <label key={`${ch}${k}`} className="mb-2.5 flex flex-col gap-1 text-[13px] text-muted">
              {l}
              <textarea className={`${inputCls} w-full text-[14px] text-ink`} rows={ch === 'email' ? 4 : 2} defaultValue={TPL[ch][k]} readOnly={readOnly} onBlur={(e) => !readOnly && save(k, e.target.value)} />
            </label>
          ))}
        </Card>
      </Grid>
    </>
  )
}
