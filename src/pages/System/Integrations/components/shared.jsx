import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, Card, Chip, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { ADAPTERS, LASTTEST, dlq, setConn, stOf, syncLog, sysM, sysN, testConn } from '../services/integrations.js'
import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { fT } from '@/utils/format.js'

export const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

export const IP = '/integrations/'

export const useMe = () => {
  const u = useAuth()?.user
  return { by: u?.name ?? 'Unknown', role: u?.role }
}

export const ago = (t) => {
  const m = Math.max(0, Math.round((Date.now() - t) / 6e4))
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
}

export const stTone = (s) => (s === 'Connected' || s === 'Healthy' ? 'g' : s === 'Degraded' ? 'y' : 'r')

// Outage controls shared by the control centre and the monitoring centre.
export function ConnButtons({ k, by, toast }) {
  const st = stOf(k)
  return (
    <div className="flex flex-wrap gap-1">
      {st !== 'Connected' && <Button small variant="primary" onClick={() => say(toast, setConn(k, 'Connected', by))}>Reconnect</Button>}
      {st !== 'Degraded' && <Button small onClick={() => say(toast, setConn(k, 'Degraded', by))}>Simulate slowdown</Button>}
      {st !== 'Disconnected' && <Button small variant="red" onClick={() => say(toast, setConn(k, 'Disconnected', by))}>Simulate outage</Button>}
    </div>
  )
}

/* ---------- adapter frame ---------- */
export const TABS = [['wms', 'WMS', 'wms'], ['oms', 'OMS', 'oms'], ['hrms', 'Crew', 'crew'], ['erp', 'Finance', 'finance'], ['mer', 'Merchant systems', 'merchant-systems']]

export function Adapter({ k, title, sub, readOnly, actions, children }) {
  const { orders } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const a = ADAPTERS[k]
  const st = stOf(k)
  const log = syncLog(k, orders)
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-1.5">{TABS.map(([x, l, s]) => <Link key={x} to={`${IP}${s}`} className={`rounded-full border px-3 py-1 text-[13.5px] font-semibold ${x === k ? 'border-ink bg-ink text-white' : 'border-line'}`}>{l}</Link>)}</div>
      <PageHead
        title={title}
        sub={sub}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={stTone(st)}>{st}</Badge>
            {!readOnly && <Button small onClick={() => say(toast, testConn(k, by))}>Test connection</Button>}
            {!readOnly && <Button small variant={st === 'Disconnected' ? 'primary' : 'red'} onClick={() => say(toast, setConn(k, st === 'Disconnected' ? 'Connected' : 'Disconnected', by))}>{st === 'Disconnected' ? 'Connect' : 'Disconnect'}</Button>}
            {actions}
          </div>
        }
      />
      {children}
      <Grid cols="g2">
        <Card title="Endpoints">
          <Table cols={['Method', 'Path', 'Purpose']}>
            {a.ep.map(([m, p, u]) => <tr key={p}><Td><Chip>{m}</Chip></Td><Td className="font-mono text-[13px]">{p}</Td><Td>{u}</Td></tr>)}
          </Table>
        </Card>
        <Card title="Field mapping">
          <Table cols={['Field', 'DMS meaning']}>
            {a.map.map(([f, m]) => <tr key={f}><Td className="font-mono text-[13px]">{f}</Td><Td>{m}</Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Health: p95 {sysM(k).p95} ms · {sysM(k).err}% errors{LASTTEST[k] ? ` · last test ${fT(LASTTEST[k])}` : ''}.</p>
        </Card>
      </Grid>
      {log.length > 0 && (
        <Card title="Sync log">
          <Table cols={['Time', 'Direction', 'Message', 'Reference', 'Result', 'Latency#']}>
            {log.map((e) => <tr key={e.key}><Td className="whitespace-nowrap">{fT(e.t)}</Td><Td><Chip>{e.dir}</Chip></Td><Td>{e.ev}</Td><Td className="font-mono text-[13px]">{e.ref}</Td><Td><Badge tone={e.code < 300 ? 'g' : 'r'}>{e.code < 300 ? 'OK' : `Failed · ${e.code}`}</Badge></Td><Td num>{e.ms} ms</Td></tr>)}
          </Table>
        </Card>
      )}
    </>
  )
}

export const failsFor = (k) => dlq().filter((d) => d.sys === k && d.st === 'Failed')

export const FailNote = ({ k }) => (failsFor(k).length ? <Card><p className="text-[14.5px]"><b className="text-accent">{failsFor(k).length} failed message{failsFor(k).length > 1 ? 's' : ''}</b> for {sysN(k)}: {failsFor(k).map((d) => `${d.ev} (${d.err})`).join('; ')}. <Link className="font-semibold underline" to={`${IP}failed-transactions`}>Open failed transactions</Link></p></Card> : null)
