import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { RET, retCounts, setRet } from './services/admin.js'
import { EditVal, SA_NOTE, saver, useMe } from './components/shared.jsx'

/* ---------- Data retention ---------- */
export default function DataRetention({ readOnly }) {
  const { orders } = useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const C = retCounts(orders)
  const ro = readOnly || role !== 'super_admin'
  return (
    <>
      <PageHead title="Data retention" sub="How long each kind of record is kept and when it is archived or deleted. Periods cannot go below the legal minimum, and legal holds override deletion." />
      <Card title="Policies">
        <Table cols={['Record', 'Keep for', 'Legal minimum', 'Then', 'Held now#']}>
          {RET.map((r) => (
            <tr key={r[0]}>
              <Td><b>{r[0]}</b></Td>
              <Td><div className="flex items-center gap-2"><EditVal type="number" min={r[3]} width="w-24" value={r[1]} disabled={ro} onSave={saver(toast, (v) => setRet(r, v, by, role))} /><span className="text-[13.5px]">{r[2]}</span></div></Td>
              <Td>{r[3]} {r[2]}</Td>
              <Td>{r[4]}</Td>
              <Td num>{C[r[0]] ?? '—'}</Td>
            </tr>
          ))}
        </Table>
        {ro && <p className="mt-2 text-[13.5px] text-muted">{SA_NOTE}</p>}
      </Card>
    </>
  )
}
