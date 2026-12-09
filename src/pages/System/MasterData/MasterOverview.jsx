import { useNavigate } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { MASTERS, MDQ, MD_AP, MD_UI, rowsOf, setAp } from './services/masterData.js'
import { Queue, say, useMe } from './components/shared.jsx'

const ownTone = (o) => (o === 'DMS' ? 'g' : 'n')

/* ---------- Master data overview ---------- */
export default function MasterOverview({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const nav = useNavigate()
  const P = MDQ.filter((q) => q.st === 'Pending')
  const done = MDQ.filter((q) => q.st !== 'Pending').slice().reverse().slice(0, 15)
  return (
    <>
      <PageHead title="Master data" sub="Each shared entity has one authoritative owner, so hubs, PIN codes, services and reasons are never duplicated. Approved changes go live in every module that uses them." />
      <Kpis items={[{ v: MASTERS.length, l: 'Masters' }, { v: MASTERS.reduce((a, m) => a + rowsOf(m[0]).length, 0), l: 'Records' }, { v: P.length, l: 'Changes awaiting approval', tone: 'y' }, { v: MD_AP.on ? 'On' : 'Off', l: 'Maker-checker', tone: MD_AP.on ? 'g' : 'r' }]} />
      <Queue L={P} readOnly={readOnly} title="Changes awaiting approval" />
      <Card title="Masters">
        <Table cols={['Master', 'Configurable information', 'Authoritative owner', 'Used by', 'Records#', '']}>
          {MASTERS.map(([k, n, own, cols, , use]) => (
            <tr key={k}>
              <Td className="font-semibold">{n}</Td>
              <Td className="text-[13.5px]">{cols.map((c) => c.l).join(', ')}</Td>
              <Td><Badge tone={ownTone(own)}>{own}</Badge></Td>
              <Td className="text-[13.5px]">{use}</Td>
              <Td num>{rowsOf(k).length}</Td>
              <Td><Button small onClick={() => { MD_UI.k = k; MD_UI.q = ''; bump(); nav('/master-data/master-records') }}>Open</Button></Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Approval policy">
        <label className="flex items-center gap-2 text-[14.5px]"><input type="checkbox" disabled={readOnly} checked={!!MD_AP.on} onChange={(e) => say(toast, setAp(e.target.checked, by, role))} /> Master data changes need a second person to approve</label>
        <p className="mt-2 text-[13.5px] text-muted">Only a super administrator can change this. The person who makes a change can never approve it.</p>
      </Card>
      {done.length > 0 && <Queue L={done} readOnly title="Recent decisions" />}
    </>
  )
}
