import { useEffect, useRef } from 'react'

// Fixed panel under the header's right side; closes on outside click or Escape.
export default function Popover({ label, onClose, children }) {
  const ref = useRef(null)

  useEffect(() => {
    const down = (e) => {
      if (ref.current?.contains(e.target) || e.target.closest('[data-pop-trigger]')) return
      onClose()
    }
    const key = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    ref.current?.querySelector('button, a, input, select')?.focus()
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [onClose])

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      className="fixed right-3 top-[62px] z-60 max-h-[calc(100vh-80px)] w-[min(400px,calc(100vw-24px))] overflow-auto rounded-[10px] border border-line bg-white p-3.5 text-ink shadow-[0_18px_50px_rgba(0,0,0,.35)] lg:right-[1.6vw]"
    >
      {children}
    </div>
  )
}

export function PopTitle({ children, count, action }) {
  return (
    <h3 className="mb-2.5 flex items-center justify-between font-display text-lg font-bold">
      <span className="flex items-center gap-2">
        {children}
        {count != null && <small className="rounded-full bg-panel-2 px-2 py-0.5 font-mono text-xs font-bold">{count}</small>}
      </span>
      {action}
    </h3>
  )
}
