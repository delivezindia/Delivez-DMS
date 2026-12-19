import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { Card, Chip, PageHead, Table, Td, inputCls } from '@/components/ui'
import { FLAGS, setFlag } from './services/admin.js'
import { AdTabs, useMe } from './components/shared.jsx'

/* ---------- Feature flags (artifact ad-ff) ---------- */
export default function FeatureFlags({ readOnly }) {
  useNetwork()
  const { role } = useMe()
  const ro = readOnly || role !== 'super_admin'
  return (
    <>
      <AdTabs />
      <PageHead title="Feature flags" sub="Pilot features and business-specific activation. Pilots run only in the listed hubs." />
      <Card title="Flags">
        <Table cols={['Feature', 'State', 'Pilot hubs', 'Businesses']}>
          {FLAGS.map((f) => (
            <tr key={f.n}>
              <Td><b>{f.n}</b></Td>
              <Td><select className={`${inputCls} w-28`} aria-label={`${f.n} state`} disabled={ro} value={f.s} onChange={(e) => setFlag(f, e.target.value)}>{['Off', 'Pilot', 'On'].map((s) => <option key={s}>{s}</option>)}</select></Td>
              <Td><small>{f.s === 'Pilot' ? f.h.map((h) => STATIONS[h]?.name ?? h).join(', ') : '—'}</small></Td>
              <Td>{f.b.map((b, i) => <span key={b}>{i > 0 && ' '}<Chip>{b}</Chip></span>)}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
