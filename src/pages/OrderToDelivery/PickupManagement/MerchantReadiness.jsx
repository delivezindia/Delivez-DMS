import { STATIONS } from '@/config/scope.js'
import { NETWORK, fcCity } from '@/data/network.js'
import { MERCHANT, dayLabel, merOf } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, Meter, PageHead, Table, Td, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { RDS, ago } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { CargoCell, usePickups } from './components/parts.jsx'
import { markReady } from './components/flow.js'

export default function MerchantReadiness({ readOnly }) {
  const { pickups: pks, stations } = usePickups()
  const toast = useToast()
  // Pickups are not split by business or date range, so readiness uses every open merchant-shipped
  // order in the cities of the stations in scope.
  const cities = new Set(stations.map((k) => STATIONS[k].city))
  const os = NETWORK.orders.filter(
    (o) => o.st === 'NEW' && o.rdm === 'Merchant' && o.vld && (o.rd ?? 0) < RDS.Merchant.length && (cities.has(o.city) || cities.has(fcCity(o.fc))),
  )
  const names = [...new Set([...pks.map((p) => p.mer), ...os.map(merOf)])].sort()
  const rows = names.map((m) => {
    const mo = os.filter((o) => merOf(o) === m)
    const ready = mo.filter((o) => (o.rd ?? 0) >= 1).length
    return { m, n: mo.length, ready, open: pks.filter((p) => p.mer === m && ['Requested', 'Assigned'].includes(p.st)).length, pct: mo.length ? Math.round((ready / mo.length) * 100) : null }
  })
  const held = (r) => !!MERCHANT.hold[r.m]
  const isReady = (r) => !held(r) && (r.pct == null || r.pct >= 80)
  const waiting = pks.filter((p) => p.st === 'Requested' && p.ap && !p.ready)

  const hold = (m) => {
    MERCHANT.hold[m] = MERCHANT.hold[m] ? 0 : 1
    bump()
    toast(MERCHANT.hold[m] ? `Pickups held for ${m}` : `Pickups released for ${m}`)
  }
  const notify = (m) => {
    MERCHANT.notified[m] = Date.now()
    bump()
    toast(`Reminder sent to ${m}: pack and label orders before pickup`)
  }
  const ready = (p) => {
    const auto = markReady(p)
    bump()
    toast(auto ? `${p.id} packed and labelled · reserved crew ${p.r} assigned` : `${p.id} marked packed and labelled. It can now be scheduled.`)
  }

  return (
    <>
      <PageHead
        title="Merchant readiness"
        sub="Merchants confirm their packages are packed and labelled before a pickup crew is sent. Hold pickups for merchants who are not ready, release them when they are, and send reminders."
      />
      <Kpis
        items={[
          { v: rows.filter(isReady).length, l: 'Merchants ready' },
          { v: rows.filter((r) => !held(r) && !isReady(r)).length, l: 'Not ready' },
          { v: rows.filter(held).length, l: 'On hold', tone: rows.some(held) ? 'r' : '' },
          { v: os.filter((o) => (o.rd ?? 0) === 0).length, l: 'Orders waiting on merchants' },
          { v: waiting.length, l: 'Pickups not packed yet', tone: waiting.length ? 'r' : '' },
        ]}
      />
      <Card title="Pickups waiting for the merchant">
        <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">A crew cannot be assigned until the merchant confirms the packages are packed and labelled.</p>
        {waiting.length ? (
          <Table cols={['Pickup', 'Merchant', 'Cargo', 'Window', '']}>
            {waiting.map((p) => (
              <tr key={p.id}>
                <Td className="font-mono">{p.id}</Td>
                <Td><b>{p.mer}</b><br /><small className="text-muted">{STATIONS[p.stn].name}</small></Td>
                <Td><CargoCell p={p} /></Td>
                <Td className="whitespace-nowrap">{dayLabel(p.date)}<br /><small className="text-muted">{p.win}</small></Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => ready(p)}>Packed and labelled</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Every approved pickup in scope is packed and labelled</Empty>
        )}
      </Card>
      <Card title="Merchants">
        <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">Readiness counts open merchant-shipped orders marked “ready to ship” in OMS. A held merchant’s pickups cannot be assigned or verified.</p>
        {rows.length ? (
          <Table cols={['Merchant', 'Merchant orders#', 'Packed and ready#', 'Package readiness', 'Open pickups#', 'Status', '']}>
            {rows.map((r) => (
              <tr key={r.m}>
                <Td><b>{r.m}</b>{MERCHANT.notified[r.m] && <><br /><small className="text-muted">Reminded {ago(MERCHANT.notified[r.m])} ago</small></>}</Td>
                <Td num>{r.n}</Td>
                <Td num>{r.ready}</Td>
                <Td className="min-w-[140px]">{r.pct == null ? <span className="text-muted">No open orders</span> : <Meter value={r.pct} warn={r.pct < 80} />}</Td>
                <Td num>{r.open}</Td>
                <Td>{held(r) ? <Badge tone="r">On hold</Badge> : isReady(r) ? <Badge tone="g">Ready</Badge> : <Badge tone="y">Preparing</Badge>}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex gap-1.5">
                      <Button small variant={held(r) ? 'primary' : 'default'} onClick={() => hold(r.m)}>{held(r) ? 'Release' : 'Hold'}</Button>
                      <Button small onClick={() => notify(r.m)}>Notify</Button>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>{stations.length ? 'No merchants with pickups or open orders in this scope' : 'No delivery stations in this scope. Choose a city or a station in the header.'}</Empty>
        )}
        <p className="mt-2 text-[13.5px] text-muted">{plural(os.length, 'open merchant order')} in scope.</p>
      </Card>
    </>
  )
}
