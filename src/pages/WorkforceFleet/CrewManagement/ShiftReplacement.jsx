import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Chip, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import { RPLQ, attOf, cOf, day0, gapsToday, replCands, rpDecide, rpRequest, shiftOf } from './services/crew.js'
import { say, useCrew } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveShiftReplacement } from './components/LiveCrewTime.jsx'

/* ---------- Shift replacement ---------- */
function SampleShiftReplacement({ readOnly }) {
  const { stations, user } = useCrew()
  const toast = useToast()
  const G = gapsToday(stations)
  const R = RPLQ.slice().reverse()
  return (
    <>
      <PageHead title="Shift replacement" sub="Fill today’s gaps from absence or leave with eligible employees or relievers, with supervisor approval." />
      <Kpis items={[{ v: G.length, l: 'Gaps to fill', tone: G.length ? 'r' : '' }, { v: R.filter((r) => r.st === 'Pending').length, l: 'Waiting for approval', tone: 'y' }, { v: R.filter((r) => r.st === 'Approved' && r.d === day0()).length, l: 'Filled today', tone: 'g' }]} />
      {!G.length && <Card><Empty>No gaps today</Empty></Card>}
      {G.map((g) => (
        <Card key={g.id} title={`${g.n} · ${g.r} · ${STATIONS[g.stn].name} · ${attOf(g)}`}>
          <Table cols={['Available employee', 'Hours this week#', 'Eligibility', '']} empty>
            {replCands(g).map((x) => (
              <tr key={x.n}>
                <Td><b>{x.n}</b>{x.rel && <> <Chip>Reliever</Chip></>}</Td><Td num>{+x.wk.toFixed(1)} h</Td>
                <Td>{x.why ? <span className="text-accent">{x.why}</span> : <span className="text-ok">Eligible</span>}</Td>
                <Td>{!x.why && !readOnly && <Button small variant="primary" onClick={() => { rpRequest(g, x.n, user.name); toast('Replacement requested; waiting for supervisor approval') }}>Request</Button>}</Td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Shift {shiftOf(g)}</p>
        </Card>
      ))}
      <Card title="Requests">
        {R.length ? (
          <Table cols={['Gap', 'Replacement', 'Requested', 'Status', '']}>
            {R.map((r) => (
              <tr key={r.id}>
                <Td>{cOf(r.gap)?.n ?? r.gap}<br /><small className="text-muted">{fD(r.d)}</small></Td><Td>{r.n}</Td><Td>{r.by}<br /><small className="text-muted">{fT(r.t)}</small></Td>
                <Td><Badge tone={r.st === 'Approved' ? 'g' : r.st === 'Pending' ? 'y' : 'r'}>{r.st}</Badge></Td>
                <Td className="whitespace-nowrap">{r.st === 'Pending' && !readOnly && <><Button small variant="primary" onClick={() => say(toast, rpDecide(r, true, user))}>Approve</Button> <Button small onClick={() => say(toast, rpDecide(r, false, user))}>Reject</Button></>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No requests yet</Empty>}
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveCrewTime.jsx); otherwise the reference sample
export default function ShiftReplacement(props) {
  return USE_API ? <LiveShiftReplacement {...props} /> : <SampleShiftReplacement {...props} />
}
