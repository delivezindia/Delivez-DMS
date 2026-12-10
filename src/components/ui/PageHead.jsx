// Page title block: menu icon (dark tile, brand icon) + one-line title + one-line subtitle, actions on the right.
// The icon comes from the menu the page belongs to, so every screen gets it without passing anything;
// pass `icon` to override. Long titles / subtitles never wrap: they end in "…" and show in full on hover.
import { useLocation } from 'react-router-dom'
import { findLocation } from '@/config/modules.js'

const text = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : undefined)

export default function PageHead({ title, sub, actions, icon }) {
  const { pathname } = useLocation()
  const Icon = icon ?? findLocation(pathname).mod?.icon

  return (
    <div className="mb-[18px] flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-[1_1_420px] items-center gap-3">
        {Icon && (
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-shell text-brand shadow-sm" aria-hidden="true">
            <Icon className="size-[21px]" strokeWidth={1.9} />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="truncate font-display text-[clamp(22px,2.1vw,28px)] font-extrabold leading-[1.15]" title={text(title)}>
            {title}
          </h1>
          {sub && (
            <p className="mt-0.5 line-clamp-2 text-[14px] text-muted xl:line-clamp-1" title={text(sub)}>
              {sub}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
