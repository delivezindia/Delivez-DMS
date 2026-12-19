export const Ok = ({ v }) => (v ? <span className="font-bold text-ok">✓</span> : <span className="font-bold text-accent">✕</span>)

// Artifact uBar: yellow bar, orange above 85%, red above 100%.
export const Bar = ({ v }) => (
  <div className="grid min-w-[110px] grid-cols-[minmax(40px,1fr)_46px] items-center gap-1.5">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.min(100, v)}%`, background: v > 100 ? '#D40511' : v > 85 ? '#e06a00' : '#FFCC00' }} /></div>
    <b className="text-right text-[13px]">{v}%</b>
  </div>
)

// Artifact cardH sub-line: a caption under the card title.
export const Sub = ({ children }) => <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">{children}</p>

export const P = '/quality-compliance/'
