// Print primitives shared by Labels & documents (reference and live): the 4×6 label frame and the A4-style document parts.
import { Barcode } from '@/components/ui'

export const Lbl = ({ children }) => (
  <div className="doc-page flex h-[6in] w-[4in] shrink-0 flex-col border-[2.5px] border-black bg-white text-[12.5px] leading-tight text-black [&>div]:border-b-2 [&>div]:border-black [&>div]:px-2 [&>div]:py-1.5 [&>div:last-child]:border-0">{children}</div>
)
export const Flags = ({ L }) => (
  <div className="flex flex-wrap content-start justify-end gap-[3px]">
    {L.map((f) => <span key={f} className="border-[1.5px] border-black px-1 text-[10.5px] font-extrabold">{f}</span>)}
  </div>
)

export const Head = ({ title, code, sub }) => (
  <div className="mb-2.5 flex items-start justify-between gap-3.5 border-b-[2.5px] border-black pb-2.5">
    <div>
      <b className="font-display text-[22px] font-extrabold italic">DELIVEZ</b>
      <h3 className="font-display text-[19px] font-bold">{title}</h3>
      <div>{sub}</div>
    </div>
    <div className="w-60">
      <Barcode value={code} height={46} />
      <div className="text-center font-mono text-[13px] font-bold">{code}</div>
    </div>
  </div>
)
export const Doc = ({ children, copy }) => (
  <div className="doc-page relative w-[min(780px,100%)] min-w-[640px] border-[1.5px] border-black bg-white p-[18px] text-[12.5px] leading-snug text-black [&_td]:border-b [&_td]:border-[#bbb] [&_td]:p-[5px] [&_th]:border-b-[1.5px] [&_th]:border-black [&_th]:p-[5px] [&_th]:text-left [&_table]:my-2 [&_table]:w-full">
    {copy && <span className="absolute right-[18px] top-[18px] border-[1.5px] border-black px-2 py-0.5 text-[11px] font-extrabold">{copy}</span>}
    {children}
  </div>
)
export const Sig = ({ labels }) => (
  <div className="mt-[26px] grid grid-cols-3 gap-[18px] text-[11px]">
    {labels.map((l) => <div key={l} className="border-t-[1.5px] border-black pt-1">{l}</div>)}
  </div>
)
export const Two = ({ a, b }) => (
  <div className="grid grid-cols-2 border-[1.5px] border-black">
    <div className="border-r-[1.5px] border-black p-2">{a}</div>
    <div className="p-2">{b}</div>
  </div>
)
export const Small = ({ children }) => <small className="mb-0.5 block text-[10px] font-extrabold uppercase">{children}</small>
