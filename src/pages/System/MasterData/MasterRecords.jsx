import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { MASTERS, MDQ, MD_AP, MD_UI, canAdd, canEdit, mOf, nextCode, pendingFor, rowsOf, save, toCsv } from './services/masterData.js'
import { Queue, say, useMe } from './components/shared.jsx'

/* ---------- Master records ---------- */
export default function MasterRecords({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const [form, setForm] = useState(null) // { op, row }
  const k = MD_UI.k
  const [, n, own, cols] = mOf(k)
  const R = rowsOf(k)
  const q = MD_UI.q.trim().toLowerCase()
  const L = R.filter((r) => !q || r.join(' ').toLowerCase().includes(q))
  const ed = canEdit(k) && !readOnly
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([toCsv(k)], { type: 'text/csv' }))
    a.download = `${k}-master.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const blank = () => cols.map((c, j) => (j === 0 ? nextCode(k) : c.ty === 'sel' ? c.opts()[0] : ''))
  const P = MDQ.filter((x) => x.st === 'Pending' && x.k === k)
  return (
    <>
      <PageHead
        title={n}
        sub={own === 'DMS' ? 'DMS is the authoritative owner of this master. Codes must be unique.' : `Owned by ${own}. DMS reads it live and does not change it here.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <select className={inputCls} value={k} onChange={(e) => { MD_UI.k = e.target.value; MD_UI.q = ''; bump() }}>{MASTERS.map((m) => <option key={m[0]} value={m[0]}>{m[1]}</option>)}</select>
            <Button onClick={download}>Export CSV</Button>
            {ed && canAdd(k) && <Button variant="yellow" onClick={() => setForm({ op: 'add', row: blank() })}>Add record</Button>}
          </div>
        }
      />
      <Card>
        <Field label="Search"><input className={inputCls} placeholder="Code or name" value={MD_UI.q} onChange={(e) => { MD_UI.q = e.target.value; bump() }} /></Field>
      </Card>
      <Queue L={P} readOnly={readOnly} title="Waiting for approval" />
      <Card title={`${L.length}${q ? ` of ${R.length}` : ''} records`}>
        {L.length ? (
          <Table cols={[...cols.map((c) => c.l), '']}>
            {L.map((r) => {
              const p = pendingFor(k, r[0])
              return (
                <tr key={r[0]}>
                  {r.map((v, j) => <Td key={j} className={j === 0 ? 'font-mono text-[13px]' : ''}>{k === 'pin' && j === 2 ? <Badge tone={v === 'Yes' ? 'g' : 'r'}>{v}</Badge> : v}</Td>)}
                  <Td>{p ? <Badge tone="y">{p.id} pending</Badge> : ed && <Button small onClick={() => setForm({ op: 'edit', row: r.slice() })}>Edit</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No records match</Empty>}
        {own !== 'DMS' && <p className="mt-2 text-[13.5px] text-muted">Read live from {own}.</p>}
      </Card>
      {form && (
        <Modal
          title={`${form.op === 'add' ? 'Add' : 'Edit'} · ${n}`}
          onClose={() => setForm(null)}
          footer={<><Button onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" onClick={() => { const r = save(k, form.op, form.row, by); say(toast, r); if (!r.err) setForm(null) }}>{MD_AP.on ? 'Send for approval' : 'Save'}</Button></>}
        >
          <div className="grid gap-2.5">
            {cols.map((c, j) => {
              const lock = (form.op === 'edit' && c.ro) || (j === 0 && k === 'rc')
              const set = (v) => setForm((f) => ({ ...f, row: f.row.map((x, i) => (i === j ? v : x)) }))
              return (
                <Field key={c.l} label={`${c.l}${c.opt ? ' (optional)' : ''}`}>
                  {c.ty === 'sel' ? (
                    <select className={inputCls} disabled={lock} value={form.row[j]} onChange={(e) => set(e.target.value)}>{c.opts().map((o) => <option key={o}>{o}</option>)}</select>
                  ) : (
                    <input className={inputCls} disabled={lock} type={c.ty === 'date' ? 'date' : 'text'} inputMode={c.ty === 'num' || c.ty === 'pin' ? 'numeric' : undefined} value={form.row[j]} onChange={(e) => set(e.target.value)} />
                  )}
                </Field>
              )
            })}
            {MD_AP.on ? <p className="text-[13.5px] text-muted">Maker-checker is on: another person must approve this change before it goes live.</p> : null}
          </div>
        </Modal>
      )}
    </>
  )
}
