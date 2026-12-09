// Delivez mark + wordmark. `dark` for dark backgrounds, `compact` for the mark only.
export default function BrandLogo({ compact = false, dark = false }) {
  return (
    <span className="flex items-center gap-2">
      <svg viewBox="0 0 24 24" className="size-8 shrink-0" aria-hidden="true">
        <rect width="24" height="24" rx="5" fill="#FFCC00" />
        <path d="M5 8l7-3.5L19 8v8l-7 3.5L5 16z" stroke="#D40511" strokeWidth="1.8" fill="none" strokeLinejoin="round" />
        <path d="M5 8l7 3.5L19 8M12 11.5v8" stroke="#D40511" strokeWidth="1.8" fill="none" strokeLinejoin="round" />
      </svg>
      {!compact && (
        <>
          <b className={`font-display text-[22px] font-extrabold italic leading-none tracking-wide md:text-[25px] ${dark ? 'text-brand' : 'text-ink'}`}>
            DELIVEZ
          </b>
          <b className={`hidden border-l-[3px] border-accent pl-2 font-display text-[18px] font-extrabold italic leading-none tracking-wider sm:block md:text-[20px] ${dark ? 'text-brand' : 'text-accent'}`}>
            DMS
          </b>
        </>
      )}
    </span>
  )
}
