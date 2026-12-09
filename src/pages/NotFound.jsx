import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-32 text-center">
      <div className="font-display text-6xl font-bold text-gray-300">404</div>
      <p className="mt-2 text-gray-600">This page does not exist.</p>
      <Link to="/control-tower" className="mt-4 text-sm font-medium text-accent hover:underline">
        Go to Control Tower
      </Link>
    </div>
  )
}
