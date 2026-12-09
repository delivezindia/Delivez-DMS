import { useNavigate } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { DSP, TKB, TK_REJ, dmNudge, dmRe, h01, tkSt } from './services/dispatch.js'
import { useDsp } from './components/parts.jsx'

const ORDER = ['Rejected', 'Timed out', 'Offered', 'Acknowledged', 'Accepted']

export default function DispatchMonitor({ readOnly }) {
  const { stations } = useDsp()
  const toast = useToast()
  const navigate = useNavigate()
  const R = NETWORK.drs.filter((d) => d.st === 'Open' && stations.includes(d.stn)).map((d) => ({ d, s: tkSt(d) })).sort((a, b) => ORDER.indexOf(a.s[0]) - ORDER.indexOf(b.s[0]))
  const n = (s) => R.filter((x) => x.s[0] === s).length

  return (
    <>
      <PageHead title="Dispatch monitor" sub="How crews have responded to dispatched tasks in the crew app. Rejected and timed-out tasks need a re-offer or a reassignment." />
      <Kpis items={[
        { v: n('Accepted'), l: 'Accepted' }, { v: n('Acknowledged'), l: 'Acknowledged, not yet accepted' }, { v: n('Offered'), l: 'Offered, waiting' },
        { v: n('Rejected'), l: 'Rejected', tone: 'r' }, { v: n('Timed out'), l: 'Timed out', tone: 'r' },
      ]} />
      <Card title="Tasks">
        {R.length ? (
          <Table cols={['Run', 'Crew', 'Stops#', 'Offered', 'Response', 'State', '']}>
            {R.map(({ d, s: [st, x] }) => {
              const resp = x?.at ? Math.max(1, Math.round((x.at - x.t) / 6e4)) : st === 'Accepted' || st === 'Acknowledged' || st === 'Rejected' ? 2 + Math.floor(h01(d.id + 'rs') * 9) : null
              return (
                <tr key={d.id} className={['Rejected', 'Timed out'].includes(st) ? '[&>td]:bg-[#fdeff0]' : ''}>
                  <Td className="font-mono">{d.id}</Td>
                  <Td>{d.rider}<br /><small className="text-muted">{STATIONS[d.stn].name}</small></Td>
                  <Td num>{d.ids.length}</Td>
                  <Td className="whitespace-nowrap">{fT(x?.t ?? d.t)}</Td>
                  <Td>{resp ? `${resp} min` : '—'}{st === 'Rejected' && <><br /><small className="text-accent">{x?.why ?? TK_REJ[Math.floor(h01(d.id + 'rj') * 3)]}</small></>}</Td>
                  <Td><Badge tone={TKB[st]}>{st}</Badge></Td>
                  <Td className="whitespace-nowrap">
                    {!readOnly && ['Rejected', 'Timed out'].includes(st) && <>
                      <Button small onClick={() => { dmRe(d); toast('Task re-offered; the rider acknowledged it in the crew app') }}>Re-offer</Button>{' '}
                      <Button small onClick={() => { Object.assign(DSP, { rsD: d.id, rsSel: [], rsA: false, rsB: false }); navigate('/lastmile-dispatch/reassignment') }}>Reassign</Button>
                    </>}
                    {!readOnly && ['Offered', 'Acknowledged'].includes(st) && <Button small onClick={() => { dmNudge(d); toast('Reminder sent; task accepted') }}>Nudge</Button>}
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No open runs</Empty>}
      </Card>
    </>
  )
}
