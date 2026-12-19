import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { RET } from './services/admin.js'
import { AdTabs } from './components/shared.jsx'

/* ---------- Data retention (artifact ad-ret) ---------- */
export default function DataRetention() {
  useNetwork()
  return (
    <>
      <AdTabs />
      <PageHead title="Data retention" sub="How long each kind of record is kept and when it is archived or deleted." />
      <Card title="Policies">
        <Table cols={['Record', 'Retention', 'Then']}>
          {RET.map((r) => <tr key={r[0]}><Td><b>{r[0]}</b></Td><Td>{r[1]}</Td><Td>{r[2]}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Legal holds override deletion.</p>
      </Card>
    </>
  )
}
