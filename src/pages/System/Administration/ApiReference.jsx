import { useNetwork } from '@/hooks/useNetwork.js'
import { ST } from '@/data/network.js'
import { Button, Card, Chip, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { API, samplePayloads } from './services/admin.js'

/* ---------- WMS / OMS integration (artifact V.api) ---------- */
const pre = 'scroll-dark mt-2 max-h-[460px] overflow-auto whitespace-pre rounded-lg bg-shell p-3 font-mono text-[12.5px] leading-relaxed text-[#e8e8e0]'

function Payload({ title, body, children }) {
  const toast = useToast()
  const txt = JSON.stringify(body, null, 2)
  const copy = async () => {
    try { await navigator.clipboard.writeText(txt); toast('Copied') } catch { toast('Copy blocked; select the text instead', true) }
  }
  return (
    <Card title={title}>
      <Button small onClick={copy}>Copy</Button>
      <pre className={pre}>{txt}</pre>
      {children}
    </Card>
  )
}

export default function ApiReference() {
  useNetwork()
  const P = samplePayloads()
  return (
    <>
      <PageHead title="WMS / OMS integration" sub="How orders flow in from the Delivez WMS and OMS and how status flows back. Payloads below are built from a live sample shipment." />
      <Card title="Endpoints">
        <Table cols={['Method', 'Path', 'Purpose']}>
          {API.map(([m, p, d]) => <tr key={p}><Td><Chip dark>{m}</Chip></Td><Td className="font-mono text-[13px]">{p}</Td><Td>{d}</Td></tr>)}
        </Table>
      </Card>
      {P && (
        <Grid>
          <Payload title="Inbound order payload" body={P.req} />
          <Payload title="Status callback" body={P.cb}>
            <h3 className="mb-1.5 mt-3.5 font-display text-[16px] font-bold">Status codes</h3>
            <table className="w-full border-collapse text-[14px]">
              <tbody>{Object.entries(ST).map(([k, v]) => <tr key={k} className="border-b border-line"><td className="px-2 py-1.5 font-mono">{k}</td><td className="px-2 py-1.5">{v[0]}</td></tr>)}</tbody>
            </table>
          </Payload>
        </Grid>
      )}
    </>
  )
}
