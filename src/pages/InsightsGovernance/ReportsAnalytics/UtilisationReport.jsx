import { Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fmtN, toCsv, utilRows } from './services/reports.js'
import { Bar, CsvBtn, useRange } from './components/shared.jsx'

const UBar = ({ u }) => <div className="flex min-w-[140px] items-center gap-2"><Bar v={u} max={100} tone={u > 100 ? 'bg-accent' : u > 85 ? 'bg-warn' : 'bg-ok'} /><b className="w-12 text-right">{u}%</b></div>

/* ---------- Utilisation ---------- */
export default function UtilisationReport() {
  const { orders, stations, cityOK, days, rl } = useRange()
  const R = utilRows(orders, stations, cityOK, days)
  const csv = () => toCsv(['Resource', 'Type', 'Used', 'Capacity', 'Unit', 'Utilisation %'], R.map((x) => [x.k, x.ty, x.used, x.cap, x.unit, x.u]))
  return (
    <>
      <PageHead title="Utilisation report" sub={`How much of riders, vehicles and stations is being used · ${rl}. Rider and station capacity is per day × ${days} day${days > 1 ? 's' : ''}; vehicles show the load on their current trip.`} actions={<CsvBtn make={csv} />} />
      <Kpis items={['Rider', 'Station'].map((t) => { const L = R.filter((x) => x.ty === t); return { v: `${L.length ? Math.round(L.reduce((a, x) => a + x.u, 0) / L.length) : 0}%`, l: `Average ${t.toLowerCase()} use` } }).concat([{ v: R.filter((x) => x.u > 100).length, l: 'Over capacity', tone: 'r' }])} />
      <Card title="Resources">
        {R.length ? (
          <Table cols={['Resource', 'Type', 'Used#', 'Capacity#', 'Utilisation']}>
            {R.map((x) => <tr key={x.ty + x.k}><Td>{x.k}{x.note && <><br /><small className="text-muted">{x.note}</small></>}</Td><Td>{x.ty}</Td><Td num>{fmtN(x.used)} {x.unit}</Td><Td num>{fmtN(x.cap)} {x.unit}</Td><Td><UBar u={x.u} /></Td></tr>)}
          </Table>
        ) : <Empty>Nothing to show in this scope</Empty>}
      </Card>
    </>
  )
}
