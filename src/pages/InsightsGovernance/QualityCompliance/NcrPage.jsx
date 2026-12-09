import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Kpis, Modal, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { NCR, NCR_SRC, ncrCapa, ncrNew } from './services/quality.js'
import { P, say } from './components/shared.jsx'

/* ---------- Nonconformance reports ---------- */
export default function NcrPage({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [m, setM] = useState(null)
  const L = NCR.slice().reverse()
  return (
    <>
      <PageHead title="Nonconformance reports" sub="Deviations from SOPs found in audits, QC checks, scans or complaints. Each one leads to a corrective action and closes when that action closes." actions={!readOnly && <Button variant="primary" onClick={() => setM({ what: '', area: stations[0] ? STATIONS[stations[0]].name : '', sev: 'Minor', src: NCR_SRC[0] })}>Raise NCR</Button>} />
      <Kpis items={[{ v: L.filter((x) => x.st === 'Open').length, l: 'Open without CAPA', tone: 'r' }, { v: L.filter((x) => x.st === 'CAPA raised').length, l: 'CAPA in progress' }, { v: L.filter((x) => x.sev === 'Major' && x.st !== 'Closed').length, l: 'Major, not closed', tone: 'r' }, { v: L.filter((x) => x.st === 'Closed').length, l: 'Closed' }]} />
      <Card title="Reports">
        <Table cols={['NCR', 'Source', 'Nonconformance', 'Severity', 'Area', 'Raised', 'Status', '']}>
          {L.map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{x.src}</Td><Td className="text-[14px]">{x.what}</Td><Td><Badge tone={x.sev === 'Major' ? 'r' : 'y'}>{x.sev}</Badge></Td><Td>{x.area}</Td><Td>{fD(x.t)}</Td><Td><Badge tone={x.st === 'Closed' ? 'g' : x.st === 'Open' ? 'r' : 'y'}>{x.st}</Badge>{x.capa && <><br /><Link to={`${P}corrective-and-preventive-actions`} className="font-mono text-[13px] text-info">{x.capa}</Link></>}</Td><Td>{!x.capa && x.st === 'Open' && !readOnly && <Button small onClick={() => say(toast, ncrCapa(x))}>Raise CAPA</Button>}</Td></tr>)}
        </Table>
      </Card>
      {m && (
        <Modal title="Raise nonconformance report" onClose={() => setM(null)} footer={<><Button onClick={() => setM(null)}>Cancel</Button><Button variant="primary" onClick={() => { const r = ncrNew(m); say(toast, r); if (r.msg) setM(null) }}>Raise</Button></>}>
          <Field label="What was found"><textarea className={`${inputCls} min-h-[80px]`} value={m.what} onChange={(e) => setM({ ...m, what: e.target.value })} /></Field>
          <Field label="Area"><select className={inputCls} value={m.area} onChange={(e) => setM({ ...m, area: e.target.value })}>{[...stations.map((k) => STATIONS[k].name), 'Bengaluru FC · Hoskote', 'Mumbai Gateway'].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Severity"><select className={inputCls} value={m.sev} onChange={(e) => setM({ ...m, sev: e.target.value })}><option>Minor</option><option>Major</option></select></Field>
          <Field label="Source"><select className={inputCls} value={m.src} onChange={(e) => setM({ ...m, src: e.target.value })}>{NCR_SRC.map((x) => <option key={x}>{x}</option>)}</select></Field>
        </Modal>
      )}
    </>
  )
}
