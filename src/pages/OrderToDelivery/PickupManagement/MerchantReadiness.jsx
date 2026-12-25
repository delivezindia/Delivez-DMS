import { useNetwork } from '@/hooks/useNetwork.js'
import { MERCHANT, PICKUPS, merOf } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Kpis, Meter, PageHead, Table, Td, useToast } from '@/components/ui'
import { ago } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { USE_API } from '@/config/env.js'
import { LiveMerchantReadiness } from './components/LivePickups.jsx'

function SampleMerchantReadiness({ readOnly }) {
  const { orders, stations } = useNetwork()
  const toast = useToast()
  const os = orders.filter((o) => o.st === 'NEW' && o.rdm === 'Merchant')
  const pks = PICKUPS.filter((p) => stations.includes(p.stn))
  const names = [...new Set([...pks.map((p) => p.mer), ...os.map(merOf)])].sort()
  const rows = names.map((m) => {
    const mo = os.filter((o) => merOf(o) === m)
    const ready = mo.filter((o) => (o.rd ?? 0) >= 1).length
    return { m, n: mo.length, ready, open: pks.filter((p) => p.mer === m && ['Requested', 'Assigned'].includes(p.st)).length, pct: mo.length ? Math.round((ready / mo.length) * 100) : 100 }
  })
  const held = Object.keys(MERCHANT.hold).filter((m) => MERCHANT.hold[m]).length
  const hold = (m) => {
    MERCHANT.hold[m] = 1
    bump()
    toast(`Pickups held for ${m}`)
  }
  const release = (m) => {
    delete MERCHANT.hold[m]
    bump()
    toast(`Pickups released for ${m}`)
  }
  const notify = (m) => {
    MERCHANT.notified[m] = Date.now()
    bump()
    toast(`Reminder sent to ${m}: prepare and pack orders before pickup`)
  }

  return (
    <>
      <PageHead
        title="Merchant readiness"
        sub="Whether merchants have prepared and packed orders before the pickup crew arrives. Hold pickups for merchants who are not ready, release them when they are, and send reminders."
      />
      <Kpis
        items={[
          { v: rows.filter((r) => r.pct >= 80).length, l: 'Merchants ready' },
          { v: rows.filter((r) => r.pct < 80).length, l: 'Not ready' },
          { v: held, l: 'On hold', tone: 'r' },
          { v: os.length, l: 'Orders waiting on merchants' },
        ]}
      />
      <Card title="Merchants">
        <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">Readiness counts merchant-shipped orders marked “ready to ship” in OMS. A held merchant’s pickups cannot be assigned.</p>
        <Table cols={['Merchant', 'Orders preparing#', 'Packed and ready#', 'Package readiness', 'Open pickups#', 'Status', '']}>
          {rows.map((r) => (
            <tr key={r.m}>
              <Td><b>{r.m}</b>{MERCHANT.notified[r.m] && <><br /><small className="text-muted">Reminded {ago(MERCHANT.notified[r.m])} ago</small></>}</Td>
              <Td num>{r.n - r.ready}</Td>
              <Td num>{r.ready}</Td>
              <Td className="min-w-[140px]"><Meter value={r.pct} /></Td>
              <Td num>{r.open}</Td>
              <Td>{MERCHANT.hold[r.m] ? <Badge tone="r">On hold</Badge> : r.pct >= 80 ? <Badge tone="g">Ready</Badge> : <Badge tone="y">Preparing</Badge>}</Td>
              <Td>
                {!readOnly && (
                  <div className="flex gap-1.5">
                    {MERCHANT.hold[r.m] ? <Button small variant="primary" onClick={() => release(r.m)}>Release</Button> : <Button small onClick={() => hold(r.m)}>Hold</Button>}
                    <Button small onClick={() => notify(r.m)}>Notify</Button>
                  </div>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}

// api mode: the same screen on the server's pickups
export default function MerchantReadiness(props) {
  return USE_API ? <LiveMerchantReadiness {...props} /> : <SampleMerchantReadiness {...props} />
}
