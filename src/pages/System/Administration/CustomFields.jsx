import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { CF, CF_TYPES, bizName, bizUnits, cfCheck, cfNew, cfRule } from './services/admin.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Custom fields ---------- */
export default function CustomFields({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const [f, setF] = useState(null)
  const [test, setTest] = useState({})
  const B = bizUnits()
  return (
    <>
      <PageHead title="Custom fields" sub="Extra fields captured on shipments, with type, validation and the businesses they apply to. Try a value to see the check shipment capture will run." actions={!readOnly && <Button variant="yellow" onClick={() => setF({ n: '', t: 'Text', req: false, min: '', max: '', pat: '', opts: '', s: [] })}>Add field</Button>} />
      <Card title="Fields">
        <Table cols={['Field', 'Type', 'Validation', 'Applies to', 'Try a value']}>
          {CF.map((x) => {
            const v = test[x.n] ?? ''
            const e = v === '' ? '' : cfCheck(x, v)
            return (
              <tr key={x.n}>
                <Td><b>{x.n}</b></Td>
                <Td>{x.t}</Td>
                <Td className="text-[13.5px]">{cfRule(x)}</Td>
                <Td className="text-[13.5px]">{x.s.map(bizName).join(', ')}</Td>
                <Td>
                  <input className={`${inputCls} w-44`} aria-label={`Try a value for ${x.n}`} value={v} onChange={(ev) => setTest({ ...test, [x.n]: ev.target.value })} />
                  {v !== '' && <div className={`text-[13px] ${e ? 'text-accent' : 'text-ok'}`}>{e || '✓ Accepted'}</div>}
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      {f && (
        <Modal title="Add custom field" onClose={() => setF(null)} footer={<><Button onClick={() => setF(null)}>Cancel</Button><Button variant="primary" onClick={() => { const r = cfNew(f, by); say(toast, r); if (!r.err) setF(null) }}>Save</Button></>}>
          <div className="grid gap-2.5">
            <Field label="Field name"><input className={inputCls} value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} /></Field>
            <Field label="Type"><select className={inputCls} value={f.t} onChange={(e) => setF({ ...f, t: e.target.value })}>{CF_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
            {f.t === 'Number' && (
              <div className="grid grid-cols-2 gap-2">
                <Field label="Minimum (optional)"><input className={inputCls} inputMode="decimal" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} /></Field>
                <Field label="Maximum (optional)"><input className={inputCls} inputMode="decimal" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} /></Field>
              </div>
            )}
            {f.t === 'Text' && <Field label="Pattern (optional, # = digit)"><input className={`${inputCls} font-mono`} placeholder="e.g. TL-#####" value={f.pat} onChange={(e) => setF({ ...f, pat: e.target.value })} /></Field>}
            {f.t === 'List' && <Field label="Options, separated by commas"><input className={inputCls} value={f.opts} onChange={(e) => setF({ ...f, opts: e.target.value })} /></Field>}
            <label className="flex items-center gap-2"><input type="checkbox" checked={f.req} onChange={(e) => setF({ ...f, req: e.target.checked })} /> Required</label>
            <Field label="Applies to">
              <div className="flex flex-wrap gap-3">{B.map((b) => <label key={b.k} className="flex items-center gap-1.5"><input type="checkbox" checked={f.s.includes(b.k)} onChange={(e) => setF({ ...f, s: e.target.checked ? [...f.s, b.k] : f.s.filter((x) => x !== b.k) })} /> {b.n}</label>)}</div>
            </Field>
          </div>
        </Modal>
      )}
    </>
  )
}
