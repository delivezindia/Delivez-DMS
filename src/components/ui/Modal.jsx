import { useEffect } from 'react'
import { X } from 'lucide-react'

// side: opens as a right-hand drawer (the reference design's drawer), otherwise a centred dialog.
export default function Modal({ title, onClose, footer, children, side }) {
  useEffect(() => {
    const key = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])

  return (
    <div className={`fixed inset-0 z-[90] flex bg-black/45 ${side ? 'justify-end' : 'items-center justify-center p-3.5'}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={side ? 'flex h-full w-[min(560px,100%)] flex-col overflow-hidden bg-white shadow-[-10px_0_30px_rgba(0,0,0,.2)]' : 'flex max-h-[92vh] w-[min(640px,100%)] flex-col overflow-hidden rounded-[10px] bg-white'}>
        <header className="flex items-center justify-between gap-2.5 border-b border-line px-[18px] py-3.5">
          <h3 className="font-display text-lg font-bold">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="grid size-11 place-items-center">
            <X className="size-5" />
          </button>
        </header>
        <div className="overflow-auto px-[18px] py-4">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-[18px] py-3">{footer}</footer>}
      </div>
    </div>
  )
}

export const Field = ({ label, children }) => (
  <label className="mb-2.5 flex flex-col gap-1 text-[13.5px] text-muted">
    <span>{label}</span>
    {children}
  </label>
)

export const inputCls = 'min-h-[42px] w-full rounded-lg border-[1.5px] border-line bg-white px-2.5 text-base text-ink'
