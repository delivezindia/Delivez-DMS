const V = {
  default: 'border-line bg-white text-ink hover:border-ink',
  primary: 'border-transparent bg-ink text-white',
  yellow: 'border-ink bg-brand text-ink',
  red: 'border-transparent bg-accent text-white',
}

// The second click of a physical double-click (the browser counts it: event.detail >= 2) is not a second action.
// It would otherwise fire the next-step button that re-renders under the cursor, or submit a form twice.
// Separate single clicks, keyboard presses and scripted clicks (detail 0 or 1) always go through.
function useOnce(onClick) {
  return (e) => {
    if (e.detail >= 2) return e.preventDefault()
    onClick?.(e)
  }
}

export default function Button({ variant = 'default', small, className = '', onClick, ...rest }) {
  const click = useOnce(onClick)
  return (
    <button
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-lg border-[1.5px] font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${
        small ? 'min-h-[34px] px-2.5 text-sm' : 'min-h-10 px-3.5 text-[15px]'
      } ${V[variant]} ${className}`}
      onClick={click}
      {...rest}
    />
  )
}

export function LinkBtn({ className = '', onClick, ...rest }) {
  const click = useOnce(onClick)
  return <button className={`-my-1.5 py-1.5 font-semibold text-info hover:underline ${className}`} onClick={click} {...rest} />
}
