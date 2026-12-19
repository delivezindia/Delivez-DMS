import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { CF, CF_TYPES, cfNew } from './services/admin.js'
import { AdTabs, say, useMe } from './components/shared.jsx'

/* ---------- Custom fields (artifact ad-cf) ---------- */
export default function CustomFields({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const [f, setF] = useState(null)
  const save = () => { const r = cfNew(f, by); say(toast, r); if (!r.err) setF(null) }
  return (
    <>
      <AdTabs />
      <PageHead title="Custom fields" sub="Extra fields captured on shipments, with type, validation and the services they apply to." actions={!readOnly && <Button variant="yellow" onClick={() => setF({ n: '', t: 'Text', v: '', s: '' })}>Add field</Button>} />
      <Card title="Fields">
        <Table cols={['Field', 'Type', 'Validation', 'Applies to']}>
          {CF.map((x) => <tr key={x.n}><Td><b>{x.n}</b></Td><Td>{x.t}</Td><Td>{x.v}</Td><Td>{x.s}</Td></tr>)}
        </Table>
      </Card>
      {f && (
        <Modal title="Add custom field" onClose={() => setF(null)} footer={<><Button variant="primary" onClick={save}>Save</Button><Button onClick={() => setF(null)}>Cancel</Button></>}>
          <Field label="Field name"><input className={inputCls} value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} /></Field>
          <Field label="Type"><select className={inputCls} value={f.t} onChange={(e) => setF({ ...f, t: e.target.value })}>{CF_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Validation"><input className={inputCls} placeholder="e.g. required, 0–100" value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })} /></Field>
          <Field label="Applies to"><input className={inputCls} placeholder="e.g. Biz, Cold chain" value={f.s} onChange={(e) => setF({ ...f, s: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  )
}
