import { useNavigate } from 'react-router-dom'
import { Button, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { MOVES, MVST, MV_UI, mvPath, stageLabel } from './services/move.js'

export default function MoveBoard() {
  const navigate = useNavigate()
  return (
    <>
      <PageHead title="Delivez Move" sub="Household and office relocations from survey to closure." />
      <Kpis items={[
        { v: MOVES.filter((m) => m.cl.st !== 'Closed').length, l: 'Active moves' },
        { v: MOVES.filter((m) => m.stage >= 6 && m.stage <= 8).length, l: 'In transit or delivery' },
        { v: MOVES.filter((m) => m.cl.st === 'Under investigation').length, l: 'Under investigation', tone: 'r' },
        { v: MOVES.filter((m) => m.cl.st === 'Closed').length, l: 'Closed' },
      ]} />
      <Card title="Moves">
        <Table cols={['Move', 'Customer', 'Route', 'Date', 'Stage', '']}>
          {MOVES.map((m) => (
            <tr key={m.id}>
              <Td className="font-mono">{m.id}</Td>
              <Td>{m.cust}<br /><small className="text-muted">{m.sv.prop}</small></Td>
              <Td>{m.from} → {m.to}<br /><small className="text-muted">{m.km} km</small></Td>
              <Td className="whitespace-nowrap">{fD(m.date)}</Td>
              <Td>{stageLabel(m)}{m.cl.st !== 'Open' ? ` · ${m.cl.st}` : ''}</Td>
              <Td><Button small onClick={() => { MV_UI.mv = m.id; navigate(mvPath(MVST[Math.min(9, m.stage)][0])) }}>Open</Button></Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
