// Shared stack of open overlays (dialogs, the shipment drawer, header panels, full-screen tables).
// Escape closes only the top-most one; a modal layer keeps Tab inside itself and gives focus back on close.
import { useEffect, useRef } from 'react'

const STACK = []
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
const shown = (el) => el.getClientRects().length > 0
const focusables = (root) => [...root.querySelectorAll(FOCUSABLE)].filter(shown)

if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    const top = STACK[STACK.length - 1]
    if (!top || e.defaultPrevented || e.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      top.close.current?.()
    } else if (e.key === 'Tab' && top.trap && top.el.current) {
      const L = focusables(top.el.current)
      const a = document.activeElement
      if (!L.length) return e.preventDefault()
      const first = L[0], last = L[L.length - 1]
      if (!top.el.current.contains(a)) { e.preventDefault(); first.focus() }
      else if (e.shiftKey && (a === first || a === top.el.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus() }
    }
  })
}

/**
 * Register an overlay while `open`. `onClose` runs on Escape when it is the top layer.
 * With `modal`: focus the first input or select inside `ref` (else the element itself), trap Tab, restore focus on close.
 */
export function useLayer(open, onClose, ref, modal = false) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const layer = { close, el: ref ?? { current: null }, trap: modal }
    STACK.push(layer)
    const prev = document.activeElement
    if (modal && ref?.current) {
      const f = ref.current.querySelector('input:not([disabled]):not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), select:not([disabled]), textarea:not([disabled])')
      ;(f && shown(f) ? f : ref.current).focus({ preventScroll: true })
    }
    return () => {
      const i = STACK.indexOf(layer)
      if (i >= 0) STACK.splice(i, 1)
      const a = document.activeElement
      const lost = !a || a === document.body || !!ref?.current?.contains(a) // do not take focus from something opened since
      if (modal && lost && prev instanceof HTMLElement && prev.isConnected) prev.focus({ preventScroll: true })
    }
  }, [open, modal, ref])
}
