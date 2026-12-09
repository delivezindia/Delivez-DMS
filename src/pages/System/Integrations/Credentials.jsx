import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Kpis, Modal, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import { CREDS, rotate } from './services/integrations.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Integration credentials ---------- */
export default function Credentials({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const [rot, setRot] = useState(null)
  const now = Date.now()
  const admin = role === 'super_admin'
  return (
    <>
      <PageHead title="Integration credentials" sub="Secrets are stored in the key vault and never shown in full. Rotation issues a new secret and keeps the old one valid for 24 hours." />
      <Kpis items={[{ v: CREDS.filter((c) => c.exp - now < 30 * 864e5).length, l: 'Expiring within 30 days', tone: 'y' }, { v: CREDS.filter((c) => now - c.rot > 90 * 864e5).length, l: 'Older than 90 days', tone: 'r' }, { v: CREDS.filter((c) => c.prev && c.prev.until > now).length, l: 'Old keys in 24 h grace' }]} />
      <Card title="Credentials">
        <Table cols={['System', 'Type', 'Key ID', 'Secret', 'Environment', 'Last rotated', 'Expires', '']}>
          {CREDS.map((c) => (
            <tr key={c.k}>
              <Td>{c.n}</Td><Td>{c.ty}</Td>
              <Td className="font-mono text-[13px]">{c.id}{c.prev && c.prev.until > now && <><br /><small className="text-muted">old {c.prev.id} until {fT(c.prev.until)}</small></>}</Td>
              <Td className="font-mono">••••••••{c.sec}</Td><Td>{c.env}</Td>
              <Td>{fD(c.rot)}<br /><small className="text-muted">{c.by}</small></Td>
              <Td className={c.exp - now < 30 * 864e5 ? 'font-semibold text-accent' : ''}>{fD(c.exp)}</Td>
              <Td>{admin && !readOnly ? <Button small onClick={() => setRot(c)}>Rotate</Button> : <small className="text-muted">Admin only</small>}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Only a super administrator can rotate keys. Every rotation is in the integration audit log.</p>
      </Card>
      {rot && (
        <Modal title={`Rotate ${rot.n} credential?`} onClose={() => setRot(null)} footer={<><Button onClick={() => setRot(null)}>Cancel</Button><Button variant="primary" onClick={() => { say(toast, rotate(rot, by, role)); setRot(null) }}>Rotate</Button></>}>
          <p className="text-[14.5px]">A new secret is issued now. The current one stays valid for 24 hours so {rot.n} can switch over.</p>
        </Modal>
      )}
    </>
  )
}
