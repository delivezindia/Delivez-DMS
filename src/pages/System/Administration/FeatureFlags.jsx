import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { Button, Card, Chip, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { FLAGS, bizName, liveAt, setFlag, setPilot } from './services/admin.js'
import { SA_NOTE, say, useMe } from './components/shared.jsx'

/* ---------- Feature flags ---------- */
export default function FeatureFlags({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const [pf, setPf] = useState(null)
  const ro = readOnly || role !== 'super_admin'
  return (
    <>
      <PageHead title="Feature flags" sub="Pilot features and business-specific activation. A pilot runs only at its listed stations and only for its businesses." />
      <Card title="Flags">
        <Table cols={['Feature', 'State', 'Pilot stations', 'Businesses', 'Live at#']}>
          {FLAGS.map((f) => (
            <tr key={f.n}>
              <Td><b>{f.n}</b></Td>
              <Td><select className={`${inputCls} w-28`} aria-label={`${f.n} state`} disabled={ro} value={f.s} onChange={(e) => say(toast, setFlag(f, e.target.value, by, role))}>{['Off', 'Pilot', 'On'].map((s) => <option key={s}>{s}</option>)}</select></Td>
              <Td className="text-[13.5px]">{f.h.map((h) => STATIONS[h]?.name ?? h).join(', ') || '—'}{!ro && <> <Button small onClick={() => setPf(f)}>Edit</Button></>}</Td>
              <Td>{f.b.map((b) => <Chip key={b}>{bizName(b)}</Chip>)}</Td>
              <Td num>{liveAt(f).length}</Td>
            </tr>
          ))}
        </Table>
        {ro && <p className="mt-2 text-[13.5px] text-muted">{SA_NOTE}</p>}
      </Card>
      {pf && (
        <Modal title={`Pilot stations · ${pf.n}`} onClose={() => setPf(null)} footer={<Button onClick={() => setPf(null)}>Done</Button>}>
          <div className="grid gap-1.5">
            {Object.entries(STATIONS).map(([k, s]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={pf.h.includes(k)} onChange={(e) => say(toast, setPilot(pf, k, e.target.checked, by, role))} /> {s.name} <small className="text-muted">{k}</small></label>)}
          </div>
        </Modal>
      )}
    </>
  )
}
