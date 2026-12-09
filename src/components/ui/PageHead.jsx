export default function PageHead({ title, sub, actions }) {
  return (
    <div className="mb-[18px] flex flex-wrap items-end justify-between gap-3.5">
      <div>
        <h1 className="font-display text-[clamp(28px,3.4vw,40px)] font-extrabold leading-[1.05] [text-wrap:balance]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-[70ch] text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}
