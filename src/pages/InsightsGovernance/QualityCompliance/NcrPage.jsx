import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { NCR, NCR_SRC, ncrCapa, ncrNew } from './services/quality.js'

/* ---------- Nonconformance reports ---------- */
export default function NcrPage({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [m, setM] = useState(null)
  const areas = stations.map((k) => STATIONS[k].name)
  const L = NCR.slice().reverse()
  const go = () => { const r = ncrNew(m); if (r.err) setM({ ...m, err: r.err }); else setM(null) }
  return (
    <>
      <PageHead title="Nonconformance reports" sub="Deviations from SOPs found in audits, scans or complaints, each linked to a corrective action." actions={!readOnly && <Button onClick={() => setM({ what: '', area: areas[0] ?? '', sev: 'Minor', src: NCR_SRC[0], err: '' })}>Raise NCR</Button>} />
      <Kpis items={[{ v: L.filter((x) => x.st === 'Open').length, l: 'Open', tone: 'r' }, { v: L.filter((x) => x.capa).length, l: 'With CAPA' }, { v: L.filter((x) => x.sev === 'Major').length, l: 'Major' }]} />
      <Card title="Reports">
        <Table cols={['NCR', 'Source', 'Nonconformance', 'Severity', 'Area', 'Raised', 'Status', '']} empty>
          {L.map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{x.src}</Td><Td>{x.what}</Td><Td><Badge tone={x.sev === 'Major' ? 'r' : 'y'}>{x.sev}</Badge></Td><Td>{x.area}</Td><Td>{fD(x.t)}</Td><Td>{x.st}{x.capa && <><br /><small className="font-mono">{x.capa}</small></>}</Td><Td>{!x.capa && !readOnly && <Button small variant="primary" onClick={() => toast(ncrCapa(x))}>Raise CAPA</Button>}</Td></tr>)}
        </Table>
      </Card>
      {m && (
        <Modal title="Raise nonconformance report" onClose={() => setM(null)} footer={<><Button onClick={() => setM(null)}>Cancel</Button><Button variant="primary" onClick={go}>Raise</Button></>}>
          <Field label="What was found"><input className={inputCls} value={m.what} onChange={(e) => setM({ ...m, what: e.target.value })} /></Field>
          <Field label="Area"><select className={inputCls} value={m.area} onChange={(e) => setM({ ...m, area: e.target.value })}>{areas.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Severity"><select className={inputCls} value={m.sev} onChange={(e) => setM({ ...m, sev: e.target.value })}><option>Minor</option><option>Major</option></select></Field>
          <Field label="Source"><select className={inputCls} value={m.src} onChange={(e) => setM({ ...m, src: e.target.value })}>{NCR_SRC.map((x) => <option key={x}>{x}</option>)}</select></Field>
          {m.err && <p role="alert" className="mt-2 font-semibold text-accent">{m.err}</p>}
        </Modal>
      )}
    </>
  )
}
