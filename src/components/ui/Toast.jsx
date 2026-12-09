import { createContext, useCallback, useContext, useRef, useState } from 'react'

const ToastContext = createContext(() => {})
export const useToast = () => useContext(ToastContext)

// toast('Saved') or toast('Failed', true) for an error.
export function ToastProvider({ children }) {
  const [t, setT] = useState(null)
  const timer = useRef()
  const toast = useCallback((msg, error = false) => {
    setT({ msg, error })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setT(null), 3200)
  }, [])
  return (
    <ToastContext.Provider value={toast}>
      {children}
      {t && (
        <div role="status" className={`fixed bottom-[18px] left-1/2 z-[95] max-w-[90vw] -translate-x-1/2 rounded-[10px] px-[18px] py-3 font-semibold text-white shadow-[0_8px_24px_rgba(0,0,0,.3)] ${t.error ? 'bg-accent' : 'bg-ink'}`}>
          {t.msg}
        </div>
      )}
    </ToastContext.Provider>
  )
}
