import { useEffect, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { USE_API } from '@/config/env.js'
import { CITIES, REGIONS } from '@/config/scope.js'
import { rowsOf } from '@/pages/System/MasterData/services/masterData.js'
import { Button, Card, Field, Grid, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ENT, entNew } from './services/admin.js'
import { AdTabs, say, useMe } from './components/shared.jsx'
import { entNewRemote, entRemoveRemote, entResetRemote, loadEntities } from './services/adminRemote.js'

/* ---------- Organisation settings (artifact ad-org) ---------- */
export default function OrgSettings({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const [f, setF] = useState(null)
  // api mode: legal entities are saved on the server (setting org.legal_entities); demo mode: the local list
  const [ents, setEnts] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!USE_API) return
    let live = true
    loadEntities().then((l) => live && setEnts(l), (e) => live && toast(e.message, true))
    return () => {
      live = false
    }
  }, [toast])
  const list = USE_API ? (ents ?? ENT) : ENT
  const set = (i) => (e) => setF(f.map((x, j) => (j === i ? e.target.value : x)))
  // api mode: remove one entity, or go back to the built-in list — each after a confirmation
  const [ask, setAsk] = useState(null) // { row } | { reset: true }
  const manage = USE_API && !readOnly
  const confirm = async () => {
    if (busy) return
    setBusy(true)
    try {
      const r = ask.reset ? await entResetRemote() : await entRemoveRemote(ask.row)
      say(toast, r)
      if (r.list) setEnts(r.list)
      if (!r.err) setAsk(null)
    } finally {
      setBusy(false)
    }
  }
  const save = async () => {
    if (!USE_API) {
      const r = entNew(f, by)
      say(toast, r)
      if (!r.err) setF(null)
      return
    }
    if (busy) return
    setBusy(true)
    try {
      const r = await entNewRemote(f)
      say(toast, r)
      if (r.list) setEnts(r.list)
      if (!r.err) setF(null)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <AdTabs />
      <PageHead title="Organisation settings" sub="Legal entities, business units and operating regions." actions={!readOnly && <Button disabled={USE_API && !ents} onClick={() => setF(['', '', '', ''])}>Add legal entity</Button>} />
      <Card title="Legal entities" action={USE_API && !readOnly && <Button small disabled={busy || !ents} onClick={() => setAsk({ reset: true })}>Restore defaults</Button>}>
        <Table cols={manage ? ['Entity', 'GSTIN', 'Registered office', 'Business units', ''] : ['Entity', 'GSTIN', 'Registered office', 'Business units']}>
          {list.map((e, i) => (
            <tr key={i}>
              <Td><b>{e[0]}</b></Td><Td className="font-mono">{e[1]}</Td><Td>{e[2]}</Td><Td>{e[3]}</Td>
              {manage && <Td><Button small aria-label={`Remove ${e[0]}`} disabled={busy || !ents} onClick={() => setAsk({ row: e })}>Remove</Button></Td>}
            </tr>
          ))}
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
      {ask && (
        <Modal
          title={ask.reset ? 'Restore defaults' : 'Remove legal entity'}
          onClose={() => setAsk(null)}
          footer={<><Button variant="red" disabled={busy} onClick={confirm}>{ask.reset ? 'Restore defaults' : 'Remove'}</Button><Button onClick={() => setAsk(null)}>Cancel</Button></>}
        >
          <p className="text-sm">{ask.reset ? 'Replace the saved legal entities with the three built-in Delivez entities? Entities added here will be removed.' : <>Remove <b>{ask.row[0]}</b> from the legal entities?</>}</p>
        </Modal>
      )}
      {f && (
        <Modal title="Add legal entity" onClose={() => setF(null)} footer={<><Button variant="primary" disabled={busy} onClick={save}>Save</Button><Button onClick={() => setF(null)}>Cancel</Button></>}>
          <Field label="Name"><input className={inputCls} value={f[0]} onChange={set(0)} /></Field>
          <Field label="GSTIN"><input className={inputCls} placeholder="15 characters" value={f[1]} onChange={set(1)} /></Field>
          <Field label="Registered office"><input className={inputCls} value={f[2]} onChange={set(2)} /></Field>
          <Field label="Business units"><input className={inputCls} value={f[3]} onChange={set(3)} /></Field>
        </Modal>
      )}
    </>
  )
}
