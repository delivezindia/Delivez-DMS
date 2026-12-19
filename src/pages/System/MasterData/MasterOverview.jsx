import { useNavigate } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { MASTERS, MDQ, MD_AP, MD_UI, approve, mOf, reject, rowsOf } from './services/masterData.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Master data overview ---------- */
export default function MasterOverview({ readOnly }) {
  const { orders } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const nav = useNavigate()
  const P = MDQ.filter((q) => q.st === 'Pending')
  return (
    <>
      <PageHead title="Master data" sub="Master data provides the foundation for dynamic operations across the Delivez ecosystem. Each shared entity has one authoritative owner so hubs, employees, vehicles and merchants are never duplicated." />
      <Kpis items={[{ v: MASTERS.length, l: 'Masters' }, { v: MASTERS.reduce((a, m) => a + rowsOf(m[0], orders).length, 0), l: 'Records' }, { v: P.length, l: 'Changes awaiting approval', tone: 'y' }, { v: MD_AP.on ? 'On' : 'Off', l: 'Maker-checker', to: '/administration/approval-policies' }]} />
      {P.length > 0 && (
        <Card title="Changes awaiting approval">
          <Table cols={['Master', 'Change', 'Requested by', '']}>
            {P.map((p) => (
              <tr key={MDQ.indexOf(p)}>
                <Td>{mOf(p.k)[1]}</Td>
                <Td><small>{p.op === 'add' ? 'Add' : 'Edit'} {p.row[0]}: {p.row.join(' · ')}</small></Td>
                <Td>{p.by}<br /><small className="text-muted">{fT(p.t)}</small></Td>
                <Td>{!readOnly && <div className="flex gap-1.5"><Button small variant="primary" onClick={() => say(toast, approve(p, by))}>Approve</Button><Button small onClick={() => reject(p)}>Reject</Button></div>}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      <Card title="Masters">
        <Table cols={['Master', 'Configurable information', 'Authoritative owner', 'Records#', '']}>
          {MASTERS.map(([k, n, own, cols]) => (
            <tr key={k}>
              <Td className="font-semibold">{n}</Td>
              <Td><small>{cols.slice(1).join(', ')}</small></Td>
              <Td><Badge tone={own === 'DMS' ? 'g' : 'n'}>{own}</Badge></Td>
              <Td num>{rowsOf(k, orders).length}</Td>
              <Td><Button small onClick={() => { MD_UI.k = k; bump(); nav('/master-data/master-records') }}>Open</Button></Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
