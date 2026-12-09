import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { devOf } from '@/data/security.js'
import { Badge, Button, Card, Empty, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { gpsClear, gpsEv, gpsInc, stnLabel } from './services/security.js'
import { ago, say, sevTone, useBy } from './components/shared.jsx'

/* ---------- GPS spoofing ---------- */
export default function GpsSpoofing({ readOnly }) {
  const { stations } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const [ex, setEx] = useState(null)
  const [why, setWhy] = useState('')
  const E = gpsEv(stations)
  return (
    <>
      <PageHead title="GPS spoofing detection" sub="Location events that a real phone on a real road could not produce." />
      <Kpis items={[{ v: E.length, l: 'Open flags today', tone: 'r' }, { v: E.filter((e) => e.sev === 'High').length, l: 'High severity', tone: 'r' }]} />
      <Card title="Flags">
        {E.length ? (
          <Table cols={['Rider', 'Station', 'Signal', 'Detail', 'When', 'Severity', '']}>
            {E.map((e) => (
              <tr key={e.r + e.ty} className={e.sev === 'High' ? 'bg-accent/5' : ''}>
                <Td><b>{e.r}</b><br /><small className="font-mono text-muted">{devOf(e.r).id}</small></Td>
                <Td>{stnLabel(e.k)}</Td>
                <Td>{e.ty}</Td>
                <Td className="text-[13.5px]">{e.d}</Td>
                <Td className="whitespace-nowrap">{ago(e.t)}</Td>
                <Td><Badge tone={sevTone(e.sev)}>{e.sev}</Badge></Td>
                <Td>{!readOnly && <div className="flex gap-1.5"><Button small onClick={() => { setEx(e); setWhy('') }}>Explained</Button><Button small variant="red" onClick={() => say(toast, gpsInc(e, by))}>Open incident</Button></div>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No GPS flags today</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Checks speed between pings, mock-location settings and coordinates that stop changing. An explanation closes the flag for today only.</p>
      </Card>
      {ex && (
        <Modal title={`Explain · ${ex.r}: ${ex.ty}`} onClose={() => setEx(null)} footer={<><Button onClick={() => setEx(null)}>Cancel</Button><Button variant="primary" onClick={() => { const r = gpsClear(ex, why, by); say(toast, r); if (!r.err) setEx(null) }}>Close flag</Button></>}>
          <Field label="Explanation"><input className={inputCls} autoFocus placeholder="e.g. Rider in a tunnel; pings resumed at exit" value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
        </Modal>
      )}
    </>
  )
}
