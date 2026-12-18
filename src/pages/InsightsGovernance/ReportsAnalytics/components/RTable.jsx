// Plain report table on a panel, as the artifact renders these reports outside a card: no table
// toolbar, every row shown. cols: a trailing # right-aligns the column.
export default function RTable({ cols, children }) {
  return (
    <div className="mb-4 overflow-x-auto rounded-lg border border-line bg-panel p-[18px]">
      <table className="w-full border-collapse text-[14.5px]">
        <thead>
          <tr>
            {cols.map((c) => {
              const n = c.endsWith('#')
              return <th key={c} className={`whitespace-nowrap border-b-[1.5px] border-line p-2 text-[13px] font-semibold text-muted ${n ? 'text-right' : 'text-left'}`}>{n ? c.slice(0, -1) : c}</th>
            })}
          </tr>
        </thead>
        <tbody className="[&>tr:hover>td]:bg-[#fbfaf5]">{children}</tbody>
      </table>
    </div>
  )
}
