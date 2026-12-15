import { useEffect, useRef } from 'react'

// Input that commits on the native `change` event (blur or Enter for text and number fields, release for a
// range slider), as the artifact's inputs do, rather than on every keystroke. Re-mounts when `v` changes.
export default function CommitInput({ v, onCommit, ...rest }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    const f = () => onCommit(el.value, el)
    el.addEventListener('change', f)
    return () => el.removeEventListener('change', f)
  }, [onCommit, v])
  return <input key={String(v)} ref={ref} defaultValue={v} {...rest} />
}
