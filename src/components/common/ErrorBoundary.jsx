// Catches a crash inside one screen so the header, sidebar and other screens keep working.
// Without it a single render error blanks the whole app. Keyed by path in MenuGate, so it resets on navigation.
import { Component } from 'react'
import { TriangleAlert } from 'lucide-react'

export default class ErrorBoundary extends Component {
  state = { err: null }

  static getDerivedStateFromError(err) {
    return { err }
  }

  componentDidCatch(err, info) {
    console.error('Screen crashed:', err, info?.componentStack)
  }

  render() {
    if (!this.state.err) return this.props.children
    return (
      <div role="alert" className="flex flex-col items-center py-28 text-center">
        <TriangleAlert className="size-10 text-[#c9c8bf]" />
        <p className="mt-3 font-semibold">This screen could not be shown</p>
        <p className="mt-1 text-sm text-muted">Something went wrong. Reload the page or open another screen.</p>
        <button type="button" onClick={() => location.reload()} className="mt-4 rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white">
          Reload
        </button>
      </div>
    )
  }
}
