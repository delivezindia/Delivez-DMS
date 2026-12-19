import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Button, Card, Field, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { MASTERS, MD_AP, MD_UI, mOf, rowsOf, save } from './services/masterData.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Master records ---------- */
export default function MasterRecords({ readOnly }) {
  const { orders } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const [form, setForm] = useState(null) // { i, row } · i < 0 adds a record
  const [k, n, own, cols] = mOf(MD_UI.k)
  const R = rowsOf(k, orders)
  const q = MD_UI.q.toLowerCase()
  const ed = own === 'DMS' && !readOnly
  return (
    <>
      <PageHead
        title={n}
        sub={own === 'DMS' ? 'DMS is the authoritative owner of this master. Codes must be unique.' : `Owned by ${own}. DMS keeps a read-only copy; change it in ${own}.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <select className={`${inputCls} w-auto`} aria-label="Master" value={k} onChange={(e) => { MD_UI.k = e.target.value; MD_UI.q = ''; bump() }}>{MASTERS.map((m) => <option key={m[0]} value={m[0]}>{m[1]}</option>)}</select>
            {ed && <Button variant="yellow" onClick={() => setForm({ i: -1, row: cols.map(() => '') })}>Add record</Button>}
          </div>
        }
      />
      <div className="mb-3 max-w-[320px]">
        <Field label="Search"><input className={inputCls} placeholder="Code or name" value={MD_UI.q} onChange={(e) => { MD_UI.q = e.target.value; bump() }} /></Field>
      </div>
      <Card title={`${R.length} records`}>
        <Table empty cols={[...cols, '']}>
          {R.map((r, i) => [r, i]).filter(([r]) => !q || r.join(' ').toLowerCase().includes(q)).map(([r, i]) => (
            <tr key={i}>
              {r.map((v, j) => <Td key={j} className={j === 0 ? 'font-mono text-[13px]' : ''}>{v}</Td>)}
              <Td>{ed && <LinkBtn onClick={() => setForm({ i, row: r.slice() })}>Edit</LinkBtn>}</Td>
            </tr>
          ))}
        </Table>
        {own !== 'DMS' && <p className="mt-2 text-[13.5px] text-muted">Read-only copy synchronised from {own}.</p>}
      </Card>
      {form && (
        <Modal
          title={`${form.i >= 0 ? 'Edit' : 'Add'} · ${n}`}
          onClose={() => setForm(null)}
          footer={<><Button variant="primary" onClick={() => { const r = save(k, form.i, form.row, by); say(toast, r); if (!r.err) setForm(null) }}>Save</Button><Button onClick={() => setForm(null)}>Cancel</Button></>}
        >
          <div className="grid gap-2.5">
            {cols.map((c, j) => (
              <Field key={c} label={c}>
                <input className={inputCls} readOnly={form.i >= 0 && !j} value={form.row[j]} onChange={(e) => { const v = e.target.value; setForm((f) => ({ ...f, row: f.row.map((x, i) => (i === j ? v : x)) })) }} />
              </Field>
            ))}
            {MD_AP.on ? <p className="text-[13.5px] text-muted">Maker-checker is on: another user must approve this change.</p> : null}
          </div>
        </Modal>
      )}
    </>
  )
}
