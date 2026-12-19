import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Kpis, Modal, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { CREDS, rotate } from './services/integrations.js'
import { Cap, Mono, isAdmin, say, useMe } from './components/shared.jsx'

/* ---------- Integration credentials ---------- */
const D30 = 30 * 864e5
export default function Credentials({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const [rot, setRot] = useState(null)
  const now = Date.now()
  const ad = isAdmin(role)
  return (
    <>
      <PageHead title="Integration credentials" sub="Secrets are stored in the key vault and never shown in full. Rotation issues a new secret and keeps the old one valid for 24 hours." />
      <Kpis items={[{ v: CREDS.filter((c) => c.exp - now < D30).length, l: 'Expiring within 30 days', tone: 'y' }, { v: CREDS.filter((c) => now - c.rot > 90 * 864e5).length, l: 'Older than 90 days', tone: 'r' }]} />
      <Card title="Credentials">
        <Table cols={['System', 'Type', 'Key ID', 'Secret', 'Environment', 'Last rotated', 'Expires', '']}>
          {CREDS.map((c) => (
            <tr key={c.k}>
              <Td>{c.n}</Td><Td>{c.ty}</Td><Td><Mono>{c.id}</Mono></Td><Td><Mono>••••••••{c.id.slice(-4)}</Mono></Td><Td>{c.env}</Td>
              <Td className="whitespace-nowrap">{fD(c.rot)}<br /><small className="text-muted">{c.by}</small></Td>
              <Td className={`whitespace-nowrap ${c.exp - now < D30 ? 'font-semibold text-accent' : ''}`}>{fD(c.exp)}</Td>
              <Td>{ad ? !readOnly && <Button small onClick={() => setRot(c)}>Rotate</Button> : <small className="text-muted">Admin only</small>}</Td>
            </tr>
          ))}
        </Table>
        <Cap>Only network admins can rotate keys. Every rotation is in the audit trail.</Cap>
      </Card>
      {rot && (
        <Modal title={`Rotate ${rot.n} credential?`} onClose={() => setRot(null)} footer={<><Button variant="primary" onClick={() => { say(toast, rotate(rot, by)); setRot(null) }}>Rotate</Button><Button onClick={() => setRot(null)}>Cancel</Button></>}>
          <p className="text-[14.5px]">A new secret is issued now. The current one stays valid for 24 hours so {rot.n} can switch over.</p>
        </Modal>
      )}
    </>
  )
}
