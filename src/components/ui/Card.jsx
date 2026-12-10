export default function Card({ title, action, children, className = '' }) {
  return (
    <section className={`mb-4 rounded-lg border border-line bg-panel p-[18px] ${className}`}>
      {(title || action) && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="min-w-0 truncate font-display text-[19px] font-bold leading-tight" title={typeof title === 'string' ? title : undefined}>{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

// Responsive card grids. `g2`: two wide columns, `g3`: three, `g21`: wide + narrow.
const GRID = {
  g2: 'grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))]',
  g3: 'grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))]',
  g21: 'grid-cols-1 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]',
}
export const Grid = ({ cols = 'g2', children }) => <div className={`mb-4 grid items-start gap-4 [&>section]:mb-0 ${GRID[cols]}`}>{children}</div>

export const Empty = ({ children }) => (
  <div className="rounded-lg border-[1.5px] border-dashed border-line p-[22px] text-center text-muted">{children}</div>
)

export const Note = ({ children }) => <p className="mt-6 text-[13px] text-muted">{children}</p>
export const Cap = ({ children, className = '' }) => <p className={`mt-2 text-[13.5px] text-muted ${className}`}>{children}</p>
