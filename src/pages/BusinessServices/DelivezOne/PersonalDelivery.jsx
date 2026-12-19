import { bump, useStoreVersion } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Badge, Button, Card, Empty, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { MAX_BAGS, NUMS, ONEB, ONEF, ONE_UI, PINS, SELECTS, SERVICES, book, form, newForm, oneRoute } from './services/one.js'

export default function PersonalDelivery({ readOnly }) {
  useStoreVersion()
  const toast = useToast()
  const sv = ONE_UI.sv
  const f = form()
  const set = (k, v) => { f[k] = v; bump() }
  const go = () => {
    const r = book()
    toast(r.err || r.msg, !!r.err)
  }

  return (
    <>
      <PageHead title="Delivez One personal delivery" sub="The form changes with the service. Courier is one service: the DMS decides whether it goes direct locally or through the pan-India hub network." />
      <Segment value={sv} onChange={(k) => { if (k !== sv) ONE_UI.f = newForm(); ONE_UI.sv = k; bump() }} items={SERVICES.map((s) => [s, s])} />
      <Grid>
        <Card title={`${sv} booking`}>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {ONEF[sv].map(([k, l]) => (
              <label key={k} className="flex flex-col gap-1 text-[13px] text-muted">{l}
                {SELECTS[k] ? (
                  <select className={inputCls} disabled={readOnly} value={f[k] ?? SELECTS[k][0]} onChange={(e) => set(k, e.target.value)}>{SELECTS[k].map((x) => <option key={x}>{x}</option>)}</select>
                ) : (
                  <input
                    className={inputCls} disabled={readOnly} value={f[k] ?? ''}
                    type={NUMS.includes(k) ? 'number' : 'text'} min={k === 'bags' ? 1 : NUMS.includes(k) ? 0 : undefined}
                    max={k === 'bags' ? MAX_BAGS : undefined} step={k === 'bags' ? 1 : undefined}
                    inputMode={PINS.includes(k) ? 'numeric' : undefined} maxLength={PINS.includes(k) ? 6 : undefined} placeholder={PINS.includes(k) ? 'e.g. 560034' : undefined}
                    onChange={(e) => set(k, e.target.value)}
                  />
                )}
              </label>
            ))}
          </div>
          {sv === 'Courier' && f.spin && f.rpin && <p className="mt-3 text-[14px]"><b>Route:</b> {oneRoute(sv, f)}</p>}
          {!readOnly && <Button variant="yellow" className="mt-3" onClick={go}>Book {sv.toLowerCase()}</Button>}
        </Card>
        <Card title="Bookings">
          {ONEB.length ? (
            <Table cols={['Booking', 'Service', 'Details', 'Route', '']}>
              {ONEB.slice().reverse().map((b) => (
                <tr key={b.id}>
                  <Td className="font-mono">{b.id}<br /><small className="font-sans text-muted">{fT(b.t)}</small></Td>
                  <Td>{b.svc}</Td>
                  <Td className="text-[13.5px]">{Object.values(b.f).slice(0, 4).join(' · ')}{b.tags && <><br /><small className="font-mono">Tags: {b.tags.join(', ')}</small></>}</Td>
                  <Td className="text-[13.5px]">{b.route}</Td>
                  <Td><Badge tone="y">{b.st}</Badge></Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>No bookings yet</Empty>}
        </Card>
      </Grid>
    </>
  )
}
