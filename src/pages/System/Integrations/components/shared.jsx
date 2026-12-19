import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, Card, Chip, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { ST } from '@/data/network.js'
import { fT } from '@/utils/format.js'
import { API_EPS, INTS, intOn, intSt, intTest, payloads, syncLog } from '../services/integrations.js'

export const say = (toast, r) => (r?.err ? toast(typeof r.err === 'string' ? r.err : r.msg, true) : r?.msg && toast(r.msg))

export const IP = '/integrations/'

// by: the signed-in role, as the artifact's audit columns show it (RLN()).
export const useMe = () => {
  const u = useAuth()?.user
  return { by: u?.roleLabel ?? u?.name ?? 'Unknown', role: u?.role }
}
export const isAdmin = (role) => role === 'super_admin'

export const Mono = ({ children, className = '' }) => <span className={`font-mono text-[13px] ${className}`}>{children}</span>
export const Cap = ({ children }) => <p className="mt-2 text-[13.5px] text-muted">{children}</p>
export const od = (bad) => (bad ? 'bg-accent/5' : '')

/* ---------- adapter tabs and page parts ---------- */
const TABS = [['wms', 'WMS'], ['oms', 'OMS'], ['crew', 'Crew'], ['finance', 'Finance'], ['merchant-systems', 'Merchant systems']]
export function AdapterTabs() {
  const { pathname } = useLocation()
  return (
    <div className="mb-3 flex flex-wrap gap-1.5">
      {TABS.map(([s, l]) => (
        <Link key={s} to={`${IP}${s}`} className={`rounded-full border px-3 py-1 text-[13.5px] font-semibold ${pathname.startsWith(`${IP}${s}`) ? 'border-ink bg-ink text-white' : 'border-line'}`}>{l}</Link>
      ))}
    </div>
  )
}

// Endpoints, field mapping and sync log of one adapter (artifact intView).
export function AdapterBody({ k }) {
  const [, , E, M] = INTS[k]
  return (
    <>
      <Grid cols="g2">
        <Card title="Endpoints">
          <Table cols={['Method', 'Path', 'Purpose']}>
            {E.map(([m, p, u]) => <tr key={p}><Td><Chip>{m}</Chip></Td><Td><Mono>{p}</Mono></Td><Td>{u}</Td></tr>)}
          </Table>
        </Card>
        <Card title="Field mapping">
          <Table cols={['Field', 'Meaning']}>
            {M.map(([f, m]) => <tr key={f}><Td><Mono>{f}</Mono></Td><Td>{m}</Td></tr>)}
          </Table>
        </Card>
      </Grid>
      <Card title="Sync log">
        <Table cols={['Time', 'Call', 'Result', 'Latency#']}>
          {syncLog(k).map((l, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(l[0])}</Td><Td><Mono>{l[1]}</Mono></Td><Td className={l[2] === 'OK' ? 'font-semibold text-ok' : 'font-semibold text-accent'}>{l[2]}</Td><Td num>{l[3]} ms</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}

// Crew, finance and merchant adapters: header with connection state, test and connect / disconnect.
export function Adapter({ k, readOnly }) {
  const toast = useToast()
  const [n, d] = INTS[k]
  const st = intSt(k)
  return (
    <>
      <AdapterTabs />
      <PageHead
        title={n}
        sub={d}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={st.on ? 'g' : 'r'}>{st.on ? 'Connected' : 'Disconnected'}</Badge>
            {!readOnly && <Button small onClick={() => say(toast, intTest(k))}>Test connection</Button>}
            {!readOnly && <Button small onClick={() => intOn(k)}>{st.on ? 'Disconnect' : 'Connect'}</Button>}
          </div>
        }
      />
      <AdapterBody k={k} />
    </>
  )
}

// Sample payloads shown under the WMS and OMS adapters (artifact V.api).
export function Payloads() {
  const toast = useToast()
  const { inb, cb } = payloads()
  const copy = async (v) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(v, null, 2))
      toast('Copied')
    } catch {
      toast('Copy blocked; select the text instead', true)
    }
  }
  const Pre = ({ v }) => <pre className="mt-2 max-h-[520px] overflow-auto whitespace-pre rounded-lg bg-[#f6f6f4] p-3 font-mono text-[12.5px]">{JSON.stringify(v, null, 2)}</pre>
  return (
    <>
      <h2 className="mb-3 mt-2 font-display text-[22px] font-extrabold">Payloads</h2>
      <Card title="Endpoints">
        <Table cols={['Method', 'Path', 'Purpose']}>
          {API_EPS.map(([m, p, u]) => <tr key={p}><Td><Chip>{m}</Chip></Td><Td><Mono>{p}</Mono></Td><Td>{u}</Td></tr>)}
        </Table>
      </Card>
      <Grid cols="g2">
        <Card title="Inbound order payload" action={<Button small onClick={() => copy(inb)}>Copy</Button>}>
          <Pre v={inb} />
        </Card>
        <Card title="Status callback" action={<Button small onClick={() => copy(cb)}>Copy</Button>}>
          <Pre v={cb} />
          <h3 className="mb-1.5 mt-3.5 font-display text-[16px] font-bold">Status codes</h3>
          <table className="w-full border-collapse text-[14.5px]">
            <tbody>{Object.entries(ST).map(([c, v]) => <tr key={c}><td className="border-b border-line px-2 py-1.5 font-mono text-[13px]">{c}</td><td className="border-b border-line px-2 py-1.5">{v[0]}</td></tr>)}</tbody>
          </table>
        </Card>
      </Grid>
    </>
  )
}
