import { useNetwork } from '@/hooks/useNetwork.js'
import { rowsOf } from '@/pages/System/MasterData/services/masterData.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { NCH, NT, escTxt, setNt } from './services/admin.js'
import { AdTabs, Sw } from './components/shared.jsx'

/* ---------- Notification settings (artifact ad-notif) ---------- */
export default function NotificationSettings({ readOnly }) {
  useNetwork()
  return (
    <>
      <AdTabs />
      <PageHead title="Notification settings" sub="Channels used for each notification category. Escalation sends to the next level if nobody acknowledges." />
      <Card title="Channels">
        <Table cols={['Category', 'In app', 'SMS', 'Email', 'Escalate if unacknowledged']}>
          {Object.keys(NT).map((c) => (
            <tr key={c}>
              <Td><b>{c}</b></Td>
              {NCH.map((ch) => <Td key={ch}><Sw label={`${c} by ${ch}`} on={NT[c].includes(ch)} disabled={readOnly || ch === 'App'} onChange={(on) => setNt(c, ch, on)} /></Td>)}
              <Td>{escTxt(c)}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">In-app notifications cannot be switched off.</p>
      </Card>
      <Card title="Templates">
        <Table cols={['Code', 'Trigger', 'Channel', 'Languages']}>{rowsOf('ntf').map((r) => <tr key={r[0]}>{r.map((x, i) => <Td key={i}>{x}</Td>)}</tr>)}</Table>
      </Card>
    </>
  )
}
