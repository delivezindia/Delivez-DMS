// Plain data table. cols = ['Label', 'Amount#'] — a trailing # right-aligns the column.
export default function Table({ cols, children, className = '' }) {
  return (
    <div className="overflow-x-auto">
      <table className={`w-full border-collapse text-[14.5px] ${className}`}>
        <thead>
          <tr>
            {cols.map((c, i) => {
              const num = typeof c === 'string' && c.endsWith('#')
              return (
                <th key={i} className={`whitespace-nowrap border-b-[1.5px] border-line p-2 text-[13px] font-semibold text-muted ${num ? 'text-right' : 'text-left'}`}>
                  {num ? c.slice(0, -1) : c}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody className="[&>tr:hover>td]:bg-[#fbfaf5]">{children}</tbody>
      </table>
    </div>
  )
}

export const Td = ({ children, num, className = '', ...rest }) => (
  <td className={`border-b border-line px-2 py-[9px] align-top ${num ? 'whitespace-nowrap text-right' : ''} ${className}`} {...rest}>
    {children}
  </td>
)
