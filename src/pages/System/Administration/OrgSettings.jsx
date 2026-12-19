import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { CITIES, REGIONS } from '@/config/scope.js'
import { rowsOf } from '@/pages/System/MasterData/services/masterData.js'
import { Button, Card, Field, Grid, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ENT, entNew } from './services/admin.js'
import { AdTabs, say, useMe } from './components/shared.jsx'

/* ---------- Organisation settings (artifact ad-org) ---------- */
export default function OrgSettings({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const [f, setF] = useState(null)
  const set = (i) => (e) => setF(f.map((x, j) => (j === i ? e.target.value : x)))
  const save = () => { const r = entNew(f, by); say(toast, r); if (!r.err) setF(null) }
  return (
    <>
      <AdTabs />
      <PageHead title="Organisation settings" sub="Legal entities, business units and operating regions." actions={!readOnly && <Button onClick={() => setF(['', '', '', ''])}>Add legal entity</Button>} />
      <Card title="Legal entities">
        <Table cols={['Entity', 'GSTIN', 'Registered office', 'Business units']}>
          {ENT.map((e, i) => <tr key={i}><Td><b>{e[0]}</b></Td><Td className="font-mono">{e[1]}</Td><Td>{e[2]}</Td><Td>{e[3]}</Td></tr>)}
        </Table>
      </Card>
      <Grid>
        <Card title="Business units">
          <Table cols={['Code', 'Business']}>
            {rowsOf('biz').map((b) => <tr key={b[0]}><Td className="font-mono">{b[0]}</Td><Td>{b[1]}</Td></tr>)}
          </Table>
        </Card>
        <Card title="Operating regions">
          <Table cols={['Region', 'Cities']}>
            {Object.values(REGIONS).map((r) => <tr key={r.name}><Td>{r.name}</Td><Td>{r.cities.map((c) => CITIES[c]).join(', ')}</Td></tr>)}
          </Table>
        </Card>
      </Grid>
      {f && (
        <Modal title="Add legal entity" onClose={() => setF(null)} footer={<><Button variant="primary" onClick={save}>Save</Button><Button onClick={() => setF(null)}>Cancel</Button></>}>
          <Field label="Name"><input className={inputCls} value={f[0]} onChange={set(0)} /></Field>
          <Field label="GSTIN"><input className={inputCls} placeholder="15 characters" value={f[1]} onChange={set(1)} /></Field>
          <Field label="Registered office"><input className={inputCls} value={f[2]} onChange={set(2)} /></Field>
          <Field label="Business units"><input className={inputCls} value={f[3]} onChange={set(3)} /></Field>
        </Modal>
      )}
    </>
  )
}
