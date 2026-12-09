import { STATIONS } from '@/config/scope.js'
import { fo } from '@/data/hub.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { APPROVERS, DAP, dapDecide, rVeh } from './services/dispatch.js'
import { ago, useDsp } from './components/parts.jsx'

export default function DispatchApproval({ readOnly }) {
  const { stations } = useDsp()
  const { user } = useAuth()
  const toast = useToast()
  const A = DAP.filter((a) => stations.includes(a.stn))
  const P = A.filter((a) => a.st === 'Pending')
  const D = A.filter((a) => a.st !== 'Pending').slice(0, 15)
  const can = !readOnly && APPROVERS.includes(user?.role)
  const decide = (a, ok) => {
    const r = dapDecide(a, ok, user ?? {})
    toast(r.err || r.msg, !!r.err)
  }

  return (
    <>
      <PageHead title={`${plural(P.length, 'dispatch request')} awaiting approval`} sub="Large loads, high-value cargo and critical shipments need approval from city operations or the network admin before they go out." />
      {!can && <p className="mb-3 text-[14px] text-muted">You can see requests but only city operations or the network admin can approve them.</p>}
      <Card title="Pending">
        {P.length ? (
          <Table cols={['Request', 'Station', 'Shipments', 'Rider', 'Why approval is needed', 'Requested', '']}>
            {P.map((a) => (
              <tr key={a.id}>
                <Td className="font-mono">{a.id}</Td>
                <Td>{STATIONS[a.stn].name}</Td>
                <Td><div className="flex flex-col">{a.ids.map(fo).filter(Boolean).map((o) => <AwbLink key={o.id} o={o} />)}</div></Td>
                <Td>{a.r}<br /><small className="text-muted">{a.v || rVeh(a.r, a.stn)?.id || '—'}</small></Td>
                <Td className="text-[13.5px]">{a.why.map((x) => <div key={x}>{x}</div>)}</Td>
                <Td>{a.by}<br /><small className="text-muted">{ago(a.t)} ago · {a.src}</small></Td>
                <Td className="whitespace-nowrap">
                  {!readOnly && (
                    <div className="flex flex-wrap gap-1.5">
                      <Button small variant="primary" onClick={() => decide(a, true)}>Approve and dispatch</Button>
                      <Button small onClick={() => decide(a, false)}>Reject</Button>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Nothing waiting for approval</Empty>}
      </Card>
      <Card title="Decided">
        {D.length ? (
          <Table cols={['Request', 'Shipments#', 'Rider', 'Decision', 'By']}>
            {D.map((a) => (
              <tr key={a.id}>
                <Td className="font-mono">{a.id}</Td><Td num>{a.ids.length}</Td><Td>{a.r}</Td>
                <Td><Badge tone={a.st === 'Approved' ? 'g' : 'r'}>{a.st}</Badge><br /><small className="text-muted">{a.note}</small></Td>
                <Td>{a.ap}<br /><small className="text-muted">{fT(a.at)}</small></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No decisions yet</Empty>}
      </Card>
    </>
  )
}
