import { USE_API } from '@/config/env.js'
import { useRef } from 'react'
import { STATIONS } from '@/config/scope.js'
import { MFS, bagOf, fo, gt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Field, LinkBtn, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { HT } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { BAG_UI, bagAge, bdest, caseSync, debag } from './services/bags.js'
import { lcAgo, useBags } from './components/parts.jsx'
import { LiveDebagging } from './components/LiveBagsHub.jsx'

export default function Debagging(props) {
  return USE_API ? <LiveDebagging {...props} /> : <SampleDebagging {...props} />
}

function SampleDebagging({ readOnly }) {
  const { MF } = useBags()
  const toast = useToast()
  const ref = useRef(null)
  caseSync()
  const R = MF.filter((m) => m.st === 'Received' && !m.deb && !m.xd)
  const m = !readOnly && BAG_UI.dbg && MFS.find((x) => x.id === BAG_UI.dbg)
  const open = (id) => {
    Object.assign(BAG_UI, { dbg: id, dbs: new Set(), dbx: [], dbseal: '' })
    bump()
  }

  if (m) {
    const exp = m.ids.map(fo).filter(Boolean)
    const S = BAG_UI.dbseal
    const scan = (raw) => {
      const v = raw.trim().toUpperCase()
      const o = fo(v)
      if (o && m.ids.includes(o.id)) BAG_UI.dbs.add(o.id)
      else if (v && !BAG_UI.dbx.includes(v)) BAG_UI.dbx.push(v)
      bump()
      setTimeout(() => ref.current?.focus(), 0)
    }
    const done = () => {
      const ok = debag(m)
      toast(ok ? `${bagOf(m)} de-bagged · all ${m.ids.length} shipments found` : `${bagOf(m)}: discrepancy · case opened`, !ok)
    }
    return (
      <>
        <PageHead title={`De-bag ${bagOf(m)}`} sub="Check the seal, scan every shipment inside, then complete. Anything missing, extra or tampered opens an investigation." actions={<Button onClick={() => { BAG_UI.dbg = ''; bump() }}>Back</Button>} />
        <Card title="1. Seal check">
          <Field label={`Read seal on ${bagOf(m)}`}><input className={inputCls} placeholder="Seal number" defaultValue={S} key={S} onBlur={(e) => { BAG_UI.dbseal = e.target.value.trim().toUpperCase(); bump() }} onKeyDown={(e) => { if (e.key === 'Enter') { BAG_UI.dbseal = e.currentTarget.value.trim().toUpperCase(); bump() } }} /></Field>
          {S ? (S === m.seal ? <p className="font-semibold text-ok">Seal matches manifest</p> : <p className="font-semibold text-accent">Tamper alert: expected {m.seal}</p>)
            : <p className="text-[13.5px] text-muted">Manifest seal: {m.seal} · <LinkBtn onClick={() => { BAG_UI.dbseal = m.seal; bump() }}>Use manifest seal (demo)</LinkBtn></p>}
        </Card>
        <Card title={`2. Scan shipments · ${BAG_UI.dbs.size} of ${m.ids.length}`}>
          <Field label="Scan AWB"><input ref={ref} className={inputCls} autoComplete="off" placeholder="Scan, then Enter" onKeyDown={(e) => { if (e.key === 'Enter') { scan(e.currentTarget.value); e.currentTarget.value = '' } }} /></Field>
          <p className="mb-2 text-[13.5px] text-muted">
            <LinkBtn onClick={() => { BAG_UI.dbs = new Set(m.ids.slice(0, Math.max(0, m.ids.length - 1))); bump() }}>Scan all but one (demo)</LinkBtn> · <LinkBtn onClick={() => { BAG_UI.dbs = new Set(m.ids); bump() }}>Scan all (demo)</LinkBtn>
          </p>
          <HT cols={['Shipment', 'Destination', 'Scan']}>
            {exp.map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{STATIONS[o.stn].name}</Td><Td>{BAG_UI.dbs.has(o.id) ? <Badge tone="g">Found</Badge> : <Badge>Not yet</Badge>}</Td></tr>)}
            {BAG_UI.dbx.map((x) => <tr key={x} className="[&>td]:bg-[#fde8ea]"><Td className="font-mono">{x}</Td><Td colSpan={2} className="font-semibold text-accent">Not on this bag&apos;s manifest · misroute</Td></tr>)}
          </HT>
        </Card>
        {!readOnly && <Button variant="yellow" onClick={done}>Complete de-bag</Button>}
      </>
    )
  }

  return (
    <>
      <PageHead title={`${R.length} bags to de-bag`} sub="Bags received at a hub or station: verify the seal, open, and reconcile expected against actual shipments." />
      <Card title="Waiting">
        <HT cols={['Bag', 'Arrived on', 'At', 'Seal', 'Shipments#', 'Age', '']}>
          {R.map((x) => {
            const t = gt(x.trip)
            const bad = t?.sealOk === false
            return (
              <tr key={x.id} className={bad ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{bagOf(x)}</Td><Td className="font-mono">{x.trip}</Td><Td>{bdest(x.to)}</Td>
                <Td>{bad ? <span className="font-semibold text-accent">Trip seal exception</span> : x.seal}</Td>
                <Td num>{x.ids.length}</Td>
                <Td className={bagAge(x) ? 'font-semibold text-accent' : ''}>{t?.arr ? lcAgo(t.arr) : '—'}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => open(x.id)}>De-bag</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}
