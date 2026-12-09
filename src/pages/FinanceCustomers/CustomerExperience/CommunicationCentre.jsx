import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Grid, Kpis, PageHead, Table, Td } from '@/components/ui'
import { CHANNELS, NT_CH, NT_EV, OUTBOX, ntOn, ntSet } from './services/cx.js'

const P = '/customer-experience/'

/* ---------- Communication centre ---------- */
export default function CommunicationCentre({ readOnly }) {
  useNetwork()
  return (
    <>
      <PageHead title="Communication centre" sub="Which customer updates go out on which channel. Switching an event off stops those messages straight away." />
      <Kpis items={[{ v: OUTBOX.length, l: 'Updates sent back to OMS' }, { v: '98.2%', l: 'SMS delivered' }, { v: '96.7%', l: 'WhatsApp delivered' }, { v: '41%', l: 'Email opened' }]} />
      <Grid cols="g21">
        <Card title="Notification rules">
          <Table cols={['Event', ...NT_CH]}>
            {NT_EV.map((e) => <tr key={e}><Td>{e}</Td>{NT_CH.map((c) => <Td key={c}><input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" disabled={readOnly} checked={ntOn(e, c)} onChange={(x) => ntSet(e, c, x.target.checked)} aria-label={`${e} by ${c}`} /></Td>)}</tr>)}
          </Table>
        </Card>
        <Card title="Channels">
          <div className="flex flex-col gap-2">
            {Object.entries(CHANNELS).map(([k, [n]]) => <Link key={k} to={`${P}${k === 'wa' ? 'whatsapp' : k === 'push' ? 'push-notifications' : k}`} className="rounded-lg border-[1.5px] border-line px-3 py-2 font-semibold hover:border-ink">{n} · log and templates →</Link>)}
          </div>
        </Card>
      </Grid>
    </>
  )
}
