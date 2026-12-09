import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { OWNERS, tickets, tkOwn, tkOpen } from './services/cx.js'
import { fo } from '@/data/hub.js'

const ago = (t) => { const m = Math.round((Date.now() - t) / 6e4); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }

const sel = 'min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2 text-[14px] text-ink'

/* ---------- Support inbox ---------- */
export default function SupportInbox({ readOnly }) {
  useNetwork()
  const T = tickets().filter(tkOpen).sort((a, b) => a.pri.localeCompare(b.pri) || a.t - b.t)
  return (
    <>
      <PageHead title={`${T.length} open support requests`} sub="Every open customer request with priority and the executive working on it." />
      <Kpis items={['P1', 'P2', 'P3'].map((p) => ({ v: T.filter((t) => t.pri === p).length, l: `${p} requests`, tone: p === 'P1' ? 'r' : undefined }))} />
      <Card title="Inbox">
        {T.length ? (
          <Table cols={['Request', 'Shipment', 'Category', 'Priority', 'Channel', 'Waiting', 'Executive', '']}>
            {T.map((t) => (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}</Td><Td>{fo(t.o) && <AwbLink o={fo(t.o)} />}</Td><Td>{t.cat}</Td><Td><Badge tone={t.pri === 'P1' ? 'r' : 'y'}>{t.pri}</Badge></Td><Td>{t.ch}</Td><Td>{ago(t.t)}</Td>
                <Td><select className={sel} disabled={readOnly} value={t.own} onChange={(e) => tkOwn(t, e.target.value)} aria-label={`Executive for ${t.id}`}>{t.own === 'Unassigned' && <option>Unassigned</option>}{OWNERS.map((x) => <option key={x}>{x}</option>)}</select></Td>
                <Td><Link to="/customer-experience/complaints" className="font-semibold text-info">Open</Link></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Inbox is clear</Empty>}
      </Card>
    </>
  )
}
