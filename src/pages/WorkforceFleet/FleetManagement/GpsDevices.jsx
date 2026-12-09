import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fwOf, gpsFix, gpsFw, gpsOf } from './services/fleet.js'
import { ClassTabs, useFleet } from './components/parts.jsx'

/* ---------- GPS devices ---------- */
export default function GpsDevices({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const D = V.map((f) => ({ f, g: gpsOf(f), fw: fwOf(f) })).sort((a, b) => (a.g.st === 'Online') - (b.g.st === 'Online'))
  return (
    <>
      <PageHead title="GPS device management" sub="The tracker in every vehicle: assignment, SIM, firmware and connectivity." />
      <ClassTabs />
      <Kpis items={[{ v: D.filter((x) => x.g.st === 'Online').length, l: 'Online' }, { v: D.filter((x) => x.g.st === 'Offline').length, l: 'Offline', tone: 'r' }, { v: D.filter((x) => x.g.st === 'Tampered').length, l: 'Tamper alerts', tone: 'r' }, { v: D.filter((x) => x.fw !== '2.4.0').length, l: 'Firmware updates' }, { v: 14, l: 'Spare devices in stock' }]} />
      <Card title="Devices">
        <Table cols={['Vehicle', 'Device', 'SIM', 'Signal', 'Last ping', 'Firmware', 'Status', '']}>
          {D.map(({ f, g, fw }) => (
            <tr key={f.id} className={g.st !== 'Online' ? '[&>td]:bg-[#fdeff0]' : ''}>
              <Td className="font-mono text-[13px]">{f.id}<br /><small className="font-sans text-muted">{f.t}</small></Td><Td className="font-mono text-[13px]">{g.imei}</Td><Td>{g.sim}</Td>
              <Td className="tracking-tighter">{'▮'.repeat(g.sig)}{'▯'.repeat(5 - g.sig)}</Td>
              <Td>{g.ping < 60 ? `${g.ping} min` : `${Math.round(g.ping / 60)} h`}</Td><Td>{fw}</Td>
              <Td><Badge tone={g.st === 'Online' ? 'g' : 'r'}>{g.st}</Badge></Td>
              <Td className="whitespace-nowrap">{!readOnly && <>{g.st !== 'Online' && <Button small variant="red" onClick={() => toast(gpsFix(f))}>Replace device</Button>}{' '}{fw !== '2.4.0' && <Button small onClick={() => toast(gpsFw(f))}>Update</Button>}</>}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Offline or tampered devices show grey on the live map and raise an alert in live tracking.</p>
      </Card>
    </>
  )
}
