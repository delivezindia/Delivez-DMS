import { NavLink } from 'react-router-dom'

// Tab row linking to routes: items = [[to, label], ...]
export default function Tabs({ items }) {
  return (
    <div className="scroll-thin mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b-[1.5px] border-line">
      {items.map(([to, label]) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `-mb-[1.5px] shrink-0 border-b-[3px] px-3.5 py-2.5 font-semibold ${isActive ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`
          }
        >
          {label}
        </NavLink>
      ))}
    </div>
  )
}
