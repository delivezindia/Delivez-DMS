// A barcode scanner types a code and Enter, then the next code at once. The scan screens clear the field at once
// and queue each code here: every scan runs in order, none is dropped and none runs into the next one.
// Each render sets q.scan (the latest scan function, so a scan sees what the earlier ones left on screen) and
// q.onError (for a scan that throws); then q.push(code, target) queues a code. The target (the bag or trip on screen
// when the code was scanned) goes with the code, so a scan still waiting runs on that target even if the screen moved
// on; q.idle() resolves when every queued scan has run (an action like close waits for it).
import { useRef } from 'react'

export function useScanQueue() {
  const q = useRef(null)
  if (!q.current) {
    let chain = Promise.resolve()
    const self = {
      scan: null,
      onError: null,
      push: (raw, target) => {
        chain = chain
          .then(() => new Promise((r) => setTimeout(r, 0))) // let the last load render first
          .then(() => self.scan?.(raw, target))
          .catch((e) => self.onError?.(e))
          .catch(() => {}) // the queue keeps going after anything
      },
      idle: () => chain,
    }
    q.current = self
  }
  return q.current
}
