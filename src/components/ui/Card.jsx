import { Children } from 'react'

// `sticky`: a side panel (list, summary, preview) that stays in view while its long neighbour scrolls.
// `scroll`: caps a long body (logs, candidate lists) at a fixed height and scrolls it inside the card.
export default function Card({ title, action, children, className = '', sticky = false, scroll = false }) {
  return (
    <section
      data-card
      className={`mb-4 min-w-0 rounded-lg border border-line bg-panel p-[18px] ${
        sticky ? 'xl:sticky xl:top-[74px] xl:max-h-[calc(100vh-92px)] xl:self-start xl:overflow-auto' : ''
      } ${className}`}
    >
      {(title || action) && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="min-w-0 truncate font-display text-[19px] font-bold leading-tight" title={typeof title === 'string' ? title : undefined}>{title}</h2>}
          {action}
        </div>
      )}
      {scroll ? <div className="-mr-2 max-h-[560px] overflow-auto pr-2">{children}</div> : children}
    </section>
  )
}

// Responsive card grids. Cards in one row share its height, so rows line up with no ragged gaps.
// `g2`: wide columns, `g3`: narrower, `g21`: wide + narrow, `masonry`: independent columns for
// mixed-height cards (settings, catalogues) so short cards fill the space under each other.
const GRID = {
  g2: 'grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))]',
  g3: 'grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))]',
  g21: 'grid-cols-1 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]',
}
// Four cards never leave one orphan on its own row.
const FOUR = {
  g2: 'grid-cols-1 lg:grid-cols-2',
  g3: 'grid-cols-1 md:grid-cols-2 2xl:grid-cols-4',
}
export const Grid = ({ cols = 'g2', className = '', children }) => {
  if (cols === 'masonry')
    return (
      <div className={`mb-4 gap-4 md:columns-2 2xl:columns-3 [&>*]:mb-4 [&>*]:break-inside-avoid ${className}`}>{children}</div>
    )
  const n = Children.toArray(children).length
  const tpl = n === 4 && FOUR[cols] ? FOUR[cols] : GRID[cols]
  return <div className={`mb-4 grid items-stretch gap-4 [&>section]:mb-0 ${tpl} ${className}`}>{children}</div>
}

export const Empty = ({ children }) => (
  <div className="rounded-lg border-[1.5px] border-dashed border-line p-[22px] text-center text-muted">{children}</div>
)

export const Note = ({ children }) => <p className="mt-6 text-[13px] text-muted">{children}</p>
export const Cap = ({ children, className = '' }) => <p className={`mt-2 text-[13.5px] text-muted ${className}`}>{children}</p>
