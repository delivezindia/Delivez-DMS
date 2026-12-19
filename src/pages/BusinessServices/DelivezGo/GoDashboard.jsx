import { Link, useNavigate } from 'react-router-dom'
import { Badge, Button, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { GOB, GO_UI, goVc, onTrip, pending, stTone } from './services/go.js'
import { useGo } from './components/parts.jsx'

const yellow = 'inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold'

/* ---------- Booking dashboard ---------- */
export default function GoDashboard({ readOnly }) {
  useGo()
  const navigate = useNavigate()
  const open = (b) => { GO_UI.b = b.id; navigate('/delivez-go/booking-details') }
  const list = (L) => (
    <Table empty cols={['Booking', 'When', 'Vehicle', 'Route', 'Customer', 'Status', '']}>
      {L.map((b) => (
        <tr key={b.id}>
          <Td className="font-mono">{b.id}</Td><Td className="whitespace-nowrap">{b.mode === 'Scheduled' ? fT(b.at) : 'Now'}</Td><Td>{goVc(b.vc)[1]}</Td>
          <Td><small>{b.pu} → {b.drops.join(' → ')}</small></Td><Td>{b.cust}</Td><Td><Badge tone={stTone(b.st)}>{b.st}</Badge></Td>
          <Td><Button small onClick={() => open(b)}>Open</Button></Td>
        </tr>
      ))}
    </Table>
  )
  return (
    <>
      <PageHead title="Delivez Go bookings" sub="On-demand and scheduled goods transport with employee drivers, from two-wheelers to 20 ft trucks." actions={!readOnly && <Link to="/delivez-go/booking-details" className={yellow}>New booking</Link>} />
      <Kpis items={[
        { v: GOB.filter((b) => b.mode === 'Instant' && b.st !== 'Closed').length, l: 'Instant, active' },
        { v: GOB.filter((b) => b.mode === 'Scheduled' && b.st !== 'Closed').length, l: 'Scheduled' },
        { v: GOB.filter((b) => b.st === 'Requested').length, l: 'Need a driver', to: '/delivez-go/driver-allocation' },
        { v: GOB.filter(onTrip).length, l: 'On trip' },
        { v: GOB.filter((b) => pending(b).length).length, l: 'Charges to approve', to: '/delivez-go/additional-charges' },
      ]} />
      <Card title="Instant bookings">{list(GOB.filter((b) => b.mode === 'Instant'))}</Card>
      <Card title="Scheduled bookings">{list(GOB.filter((b) => b.mode === 'Scheduled'))}</Card>
    </>
  )
}
