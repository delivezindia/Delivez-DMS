import { PageHead, Td } from '@/components/ui'
import { fmtN, toCsv, utilRows } from './services/reports.js'
import { CsvBtn, useRange } from './components/shared.jsx'
import RTable from './components/RTable.jsx'

// Artifact uBar: red above 100%, orange above 85%, brand yellow otherwise.
const UBar = ({ u }) => (
  <div className="flex min-w-[130px] items-center gap-2">
    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line"><i className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, u)}%`, ...(u > 100 ? { background: 'var(--color-accent)' } : u > 85 ? { background: '#e06a00' } : {}) }} /></div>
    <b className="w-12 text-right">{u}%</b>
  </div>
)

/* ---------- Utilisation ---------- */
export default function UtilisationReport() {
  const R = utilRows(useRange())
  const csv = () => toCsv(['Resource', 'Type', 'Used', 'Capacity', 'Utilisation'], R.map((x) => [x.k, x.ty, fmtN(x.used), fmtN(x.cap), `${x.u}%`]))
  return (
    <>
      <PageHead title="Utilisation report" sub="How much of riders, vehicles and stations is being used." actions={<CsvBtn make={csv} />} />
      <RTable cols={['Resource', 'Type', 'Used#', 'Capacity#', 'Utilisation']}>
        {R.map((x) => <tr key={x.ty + x.k}><Td>{x.k}</Td><Td>{x.ty}</Td><Td num>{fmtN(x.used)}</Td><Td num>{fmtN(x.cap)}</Td><Td><UBar u={x.u} /></Td></tr>)}
      </RTable>
    </>
  )
}
