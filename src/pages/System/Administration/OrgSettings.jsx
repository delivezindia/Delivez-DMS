import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Field, Grid, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ENT, bizName, bizUnits, entNew, gMask, regions } from './services/admin.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Organisation settings ---------- */
export default function OrgSettings({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const [f, setF] = useState(null)
  const B = bizUnits()
  return (
    <>
      <PageHead title="Organisation settings" sub="Legal entities, business units and operating regions." actions={!readOnly && <Button onClick={() => setF({ n: '', g: '', o: '', b: [] })}>Add legal entity</Button>} />
      <Card title="Legal entities">
        <Table cols={['Entity', 'GSTIN', 'Registered office', 'Business units']}>
          {ENT.map((e) => <tr key={e.g}><Td><b>{e.n}</b></Td><Td className="font-mono">{gMask(e.g)}</Td><Td>{e.o}</Td><Td>{e.b.map(bizName).join(', ')}</Td></tr>)}
        </Table>
      </Card>
      <Grid>
        <Card title="Business units">
          <Table cols={['Code', 'Business', 'Legal entity']}>
            {B.map((b) => <tr key={b.k}><Td className="font-mono">{b.k}</Td><Td>{b.n}</Td><Td className="text-[13.5px]">{ENT.filter((e) => e.b.includes(b.k)).map((e) => e.n).join(', ') || <Badge tone="y">No entity</Badge>}</Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">From the <Link className="font-semibold underline" to="/master-data/master-records">Business master</Link>.</p>
        </Card>
        <Card title="Operating regions">
          <Table cols={['Region', 'Cities', 'Stations#']}>
            {regions().map((r) => <tr key={r.n}><Td>{r.n}</Td><Td>{r.c.map((c) => c.n).join(', ')}</Td><Td num>{r.c.reduce((a, c) => a + c.s, 0)}</Td></tr>)}
          </Table>
        </Card>
      </Grid>
      {f && (
        <Modal title="Add legal entity" onClose={() => setF(null)} footer={<><Button onClick={() => setF(null)}>Cancel</Button><Button variant="primary" onClick={() => { const r = entNew(f, by); say(toast, r); if (!r.err) setF(null) }}>Save</Button></>}>
          <div className="grid gap-2.5">
            <Field label="Name"><input className={inputCls} value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} /></Field>
            <Field label="GSTIN"><input className={`${inputCls} font-mono uppercase`} maxLength={15} placeholder="e.g. 29AAACD1234A1Z5" value={f.g} onChange={(e) => setF({ ...f, g: e.target.value })} /></Field>
            <Field label="Registered office"><input className={inputCls} value={f.o} onChange={(e) => setF({ ...f, o: e.target.value })} /></Field>
            <Field label="Business units">
              <div className="flex flex-wrap gap-3">{B.map((b) => <label key={b.k} className="flex items-center gap-1.5"><input type="checkbox" checked={f.b.includes(b.k)} onChange={(e) => setF({ ...f, b: e.target.checked ? [...f.b, b.k] : f.b.filter((x) => x !== b.k) })} /> {b.n}</label>)}</div>
            </Field>
          </div>
        </Modal>
      )}
    </>
  )
}
